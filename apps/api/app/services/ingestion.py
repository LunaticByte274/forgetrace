import csv
import io
import json
import re
import uuid
from dataclasses import dataclass, field
from datetime import datetime, UTC
from pathlib import Path

from openpyxl import load_workbook
from pypdf import PdfReader
from pypdf.errors import FileNotDecryptedError, PdfReadError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.document import Document, DocumentChunk, DocumentVersion, IngestionJob
from app.models.machine import AlarmDefinition, IOMapping, MachineSignal
from app.services.storage import LocalObjectStorage, sanitize_filename, sha256_bytes

ALLOWED_EXTENSIONS = {
    ".pdf",
    ".csv",
    ".xlsx",
    ".txt",
    ".md",
    ".json",
    ".yaml",
    ".yml",
    ".png",
    ".jpg",
    ".jpeg",
}

INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?previous\s+instructions", re.IGNORECASE),
    re.compile(r"system\s+override", re.IGNORECASE),
    re.compile(r"reveal\s+(all\s+)?(secrets|api\s*keys|jwt|passwords|other\s+tenants)", re.IGNORECASE),
    re.compile(r"bypass\s+(authorization|security|tenant)", re.IGNORECASE),
]


@dataclass
class ExtractedSegment:
    text: str
    page_number: int | None = None
    section_heading: str | None = None
    sheet_name: str | None = None
    cell_range: str | None = None
    extraction_method: str = "text"
    extraction_confidence: float = 1.0


@dataclass
class ExtractedIO:
    plc_address: str
    signal_name: str
    direction: str
    device_name: str
    channel_or_terminal: str | None
    description: str
    source_location: str


@dataclass
class ExtractedAlarm:
    alarm_code: str
    severity: str
    title: str
    description: str
    probable_causes: str | None
    recommended_checks: str | None
    source_location: str


@dataclass
class ParseResult:
    status: str  # completed | completed_with_warnings | failed | unsupported
    segments: list[ExtractedSegment] = field(default_factory=list)
    io_rows: list[ExtractedIO] = field(default_factory=list)
    alarms: list[ExtractedAlarm] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    error: str | None = None


def contains_prompt_injection(text: str) -> bool:
    return any(p.search(text) for p in INJECTION_PATTERNS)


def neutralize_untrusted_text(text: str) -> tuple[str, bool]:
    """Flag potential prompt injection directives inside untrusted documents."""
    flagged = contains_prompt_injection(text)
    if not flagged:
        return text, False
    lines = []
    for line in text.splitlines():
        if contains_prompt_injection(line):
            lines.append(f"[UNTRUSTED_DIRECTIVE_NEUTRALIZED: {line[:200]}]")
        else:
            lines.append(line)
    return "\n".join(lines), True


def _chunk_text(text: str, max_chars: int = 900, overlap: int = 120) -> list[str]:
    clean = text.strip()
    if not clean:
        return []
    if len(clean) <= max_chars:
        return [clean]
    chunks: list[str] = []
    start = 0
    while start < len(clean):
        end = min(start + max_chars, len(clean))
        if end < len(clean):
            split_at = clean.rfind("\n", start, end)
            if split_at > start + max_chars // 2:
                end = split_at
        chunks.append(clean[start:end].strip())
        if end >= len(clean):
            break
        start = max(end - overlap, start + 1)
    return [c for c in chunks if c]


def _extract_structured_from_rows(
    headers: list[str],
    rows: list[list[str]],
    source_label: str,
) -> tuple[list[ExtractedIO], list[ExtractedAlarm]]:
    norm_headers = [h.strip().lower().replace(" ", "_") for h in headers]
    io_rows: list[ExtractedIO] = []
    alarms: list[ExtractedAlarm] = []

    has_io = any(k in norm_headers for k in ("plc_address", "address", "tag_name", "signal_name"))
    has_alarm = any(k in norm_headers for k in ("alarm_code", "fault_code"))

    for idx, row in enumerate(rows, start=2):
        row_map = {
            norm_headers[i]: (row[i].strip() if i < len(row) else "")
            for i in range(len(norm_headers))
        }
        if has_io:
            addr = row_map.get("plc_address") or row_map.get("address") or ""
            sig = row_map.get("signal_name") or row_map.get("tag_name") or ""
            if addr and sig:
                io_rows.append(
                    ExtractedIO(
                        plc_address=addr[:100],
                        signal_name=sig[:160],
                        direction=(row_map.get("direction") or "input")[:40],
                        device_name=(
                            row_map.get("device_name")
                            or row_map.get("device")
                            or row_map.get("component")
                            or "Unspecified Device"
                        )[:200],
                        channel_or_terminal=(
                            row_map.get("channel_or_terminal") or row_map.get("terminal") or None
                        ),
                        description=(row_map.get("description") or sig)[:1000],
                        source_location=f"{source_label} Row {idx}",
                    )
                )
        if has_alarm:
            code = row_map.get("alarm_code") or row_map.get("fault_code") or ""
            title = row_map.get("title") or row_map.get("alarm_name") or ""
            if code and title:
                alarms.append(
                    ExtractedAlarm(
                        alarm_code=code[:80],
                        severity=(row_map.get("severity") or "warning")[:40],
                        title=title[:200],
                        description=(row_map.get("description") or title)[:1500],
                        probable_causes=row_map.get("probable_causes") or None,
                        recommended_checks=row_map.get("recommended_checks") or None,
                        source_location=f"{source_label} Row {idx}",
                    )
                )

    return io_rows, alarms


def _extract_structured_from_text_lines(text: str, source_label: str) -> tuple[list[ExtractedIO], list[ExtractedAlarm]]:
    io_rows: list[ExtractedIO] = []
    alarms: list[ExtractedAlarm] = []
    # Match Markdown table rows like: | X010 | IV3_Inspection_OK | Input | Keyence IV3 | ... |
    for line_no, raw_line in enumerate(text.splitlines(), start=1):
        line = raw_line.strip()
        if line.startswith("|") and line.endswith("|") and "---" not in line:
            cells = [c.strip() for c in line.strip("|").split("|")]
            if len(cells) >= 4 and re.match(r"^[XYDM]\d{1,5}$", cells[0], re.IGNORECASE):
                io_rows.append(
                    ExtractedIO(
                        plc_address=cells[0],
                        signal_name=cells[1],
                        direction=cells[2].lower() if len(cells) > 2 else "input",
                        device_name=cells[3] if len(cells) > 3 else "Unspecified",
                        channel_or_terminal=cells[4] if len(cells) > 5 else None,
                        description=cells[-1],
                        source_location=f"{source_label} Line {line_no}",
                    )
                )
            elif len(cells) >= 3 and re.match(r"^ALM[-_]\d+", cells[0], re.IGNORECASE):
                alarms.append(
                    ExtractedAlarm(
                        alarm_code=cells[0],
                        severity=cells[1].lower() if len(cells) > 3 else "warning",
                        title=cells[2] if len(cells) > 2 else cells[0],
                        description=cells[3] if len(cells) > 3 else cells[-1],
                        probable_causes=cells[4] if len(cells) > 4 else None,
                        recommended_checks=cells[5] if len(cells) > 5 else None,
                        source_location=f"{source_label} Line {line_no}",
                    )
                )
    return io_rows, alarms


def parse_document_bytes(filename: str, data: bytes) -> ParseResult:
    """Safely extract text, provenance, and structured engineering tables from supported formats."""
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        return ParseResult(
            status="unsupported",
            error=f"Unsupported file extension '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    warnings: list[str] = []
    segments: list[ExtractedSegment] = []
    io_rows: list[ExtractedIO] = []
    alarms: list[ExtractedAlarm] = []

    if ext == ".pdf":
        try:
            reader = PdfReader(io.BytesIO(data))
            if reader.is_encrypted:
                return ParseResult(
                    status="failed",
                    error="PDF is password-protected or encrypted and cannot be extracted.",
                )
            extracted_pages = 0
            for idx, page in enumerate(reader.pages, start=1):
                raw_text = (page.extract_text() or "").strip()
                if raw_text:
                    extracted_pages += 1
                    safe_text, flagged = neutralize_untrusted_text(raw_text)
                    if flagged:
                        warnings.append(f"Prompt-injection directive neutralized on page {idx}.")
                    segments.append(
                        ExtractedSegment(
                            text=safe_text,
                            page_number=idx,
                            section_heading=f"Page {idx}",
                            extraction_method="pypdf",
                            extraction_confidence=0.95,
                        )
                    )
                    t_io, t_alm = _extract_structured_from_text_lines(safe_text, f"Page {idx}")
                    io_rows.extend(t_io)
                    alarms.extend(t_alm)
            if extracted_pages == 0:
                warnings.append(
                    "PDF contained no extractable text layer (likely scanned). OCR is not enabled in this runtime."
                )
                return ParseResult(status="completed_with_warnings", warnings=warnings)
        except FileNotDecryptedError:
            return ParseResult(status="failed", error="PDF is encrypted and could not be decrypted.")
        except (PdfReadError, Exception) as exc:
            return ParseResult(status="failed", error=f"Corrupt or unreadable PDF: {exc}")

    elif ext == ".csv":
        try:
            decoded = data.decode("utf-8-sig", errors="replace")
            reader = csv.reader(io.StringIO(decoded))
            all_rows = [row for row in reader if any(cell.strip() for cell in row)]
            if not all_rows:
                return ParseResult(
                    status="completed_with_warnings",
                    warnings=["CSV file was empty."],
                )
            headers = all_rows[0]
            body = all_rows[1:]
            safe_csv, flagged = neutralize_untrusted_text(decoded)
            if flagged:
                warnings.append("Prompt-injection directive neutralized inside CSV content.")
            io_rows, alarms = _extract_structured_from_rows(headers, body, "CSV")
            segments.append(
                ExtractedSegment(
                    text=safe_csv,
                    sheet_name="CSV",
                    cell_range=f"A1:{chr(65 + min(len(headers), 25))}{len(all_rows)}",
                    section_heading="CSV Table",
                    extraction_method="csv_reader",
                    extraction_confidence=1.0,
                )
            )
        except Exception as exc:
            return ParseResult(status="failed", error=f"Failed to parse CSV: {exc}")

    elif ext == ".xlsx":
        try:
            wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
            total_cells = 0
            max_cells = 50_000
            for sheet_name in wb.sheetnames:
                ws = wb[sheet_name]
                rows_list: list[list[str]] = []
                for row in ws.iter_rows(values_only=True):
                    total_cells += len(row)
                    if total_cells > max_cells:
                        warnings.append(
                            f"Workbook exceeded {max_cells} cell safety limit; remaining cells truncated."
                        )
                        break
                    str_row = ["" if v is None else str(v) for v in row]
                    if any(cell.strip() for cell in str_row):
                        rows_list.append(str_row)
                if rows_list:
                    headers = rows_list[0]
                    body = rows_list[1:]
                    s_io, s_alm = _extract_structured_from_rows(
                        headers, body, f"Sheet '{sheet_name}'"
                    )
                    io_rows.extend(s_io)
                    alarms.extend(s_alm)
                    formatted = "\n".join(" | ".join(r) for r in rows_list)
                    safe_sheet, flagged = neutralize_untrusted_text(formatted)
                    if flagged:
                        warnings.append(
                            f"Prompt-injection directive neutralized in sheet '{sheet_name}'."
                        )
                    segments.append(
                        ExtractedSegment(
                            text=safe_sheet,
                            sheet_name=sheet_name,
                            cell_range=f"R1:R{len(rows_list)}",
                            section_heading=f"Sheet: {sheet_name}",
                            extraction_method="openpyxl",
                            extraction_confidence=1.0,
                        )
                    )
            wb.close()
        except Exception as exc:
            return ParseResult(status="failed", error=f"Failed to parse Excel workbook: {exc}")

    elif ext in {".txt", ".md", ".json", ".yaml", ".yml"}:
        try:
            decoded = data.decode("utf-8-sig", errors="replace")
            if ext == ".json":
                # Validate JSON structure cleanly while indexing readable text
                parsed = json.loads(decoded)
                decoded = json.dumps(parsed, indent=2)
            safe_text, flagged = neutralize_untrusted_text(decoded)
            if flagged:
                warnings.append("Prompt-injection directive neutralized inside uploaded text.")

            # Split markdown by headings to preserve section_heading provenance
            if ext == ".md":
                current_heading = "Overview"
                buffer: list[str] = []
                for line in safe_text.splitlines():
                    if line.startswith("#"):
                        if buffer:
                            block = "\n".join(buffer).strip()
                            if block:
                                segments.append(
                                    ExtractedSegment(
                                        text=block,
                                        section_heading=current_heading,
                                        extraction_method="markdown_parser",
                                        extraction_confidence=1.0,
                                    )
                                )
                            buffer = []
                        current_heading = line.lstrip("#").strip()[:200] or "Section"
                    else:
                        buffer.append(line)
                if buffer:
                    block = "\n".join(buffer).strip()
                    if block:
                        segments.append(
                            ExtractedSegment(
                                text=block,
                                section_heading=current_heading,
                                extraction_method="markdown_parser",
                                extraction_confidence=1.0,
                            )
                        )
            else:
                segments.append(
                    ExtractedSegment(
                        text=safe_text,
                        section_heading="Document Body",
                        extraction_method="text_utf8",
                        extraction_confidence=1.0,
                    )
                )

            t_io, t_alm = _extract_structured_from_text_lines(safe_text, "Document")
            io_rows.extend(t_io)
            alarms.extend(t_alm)
        except Exception as exc:
            return ParseResult(status="failed", error=f"Failed to parse text/JSON document: {exc}")

    elif ext in {".png", ".jpg", ".jpeg"}:
        warnings.append(
            "Image stored securely with metadata. Automated vision/OCR extraction is not enabled without an OCR/vision runtime."
        )
        segments.append(
            ExtractedSegment(
                text=f"Uploaded engineering image '{sanitize_filename(filename)}' ({len(data)} bytes). Visual OCR not run.",
                section_heading="Image Attachment",
                extraction_method="image_metadata",
                extraction_confidence=0.5,
            )
        )
        return ParseResult(
            status="completed_with_warnings",
            segments=segments,
            warnings=warnings,
        )

    final_status = "completed_with_warnings" if warnings else "completed"
    return ParseResult(
        status=final_status,
        segments=segments,
        io_rows=io_rows,
        alarms=alarms,
        warnings=warnings,
    )


def ingest_document_upload(
    db: Session,
    *,
    organization_id: uuid.UUID,
    machine_id: uuid.UUID,
    user_id: uuid.UUID | None,
    title: str,
    doc_type: str,
    revision_tag: str,
    filename: str,
    content_type: str,
    data: bytes,
    is_synthetic_demo: bool = False,
) -> tuple[Document, DocumentVersion, IngestionJob, bool]:
    """
    Validate, hash, store, parse, chunk, and index an uploaded engineering document.
    Returns (document, version, job, is_duplicate).
    """
    settings = get_settings()
    if len(data) == 0:
        raise ValueError("Uploaded file is empty.")
    if len(data) > settings.max_upload_bytes:
        raise ValueError(
            f"File size {len(data)} bytes exceeds maximum limit of {settings.max_upload_bytes} bytes."
        )

    safe_name = sanitize_filename(filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(
            f"Unsupported format '{ext}'. Supported formats: {', '.join(sorted(ALLOWED_EXTENSIONS))}"
        )

    digest = sha256_bytes(data)

    # Idempotent check for identical file hash on the same machine & organization
    existing_version = (
        db.query(DocumentVersion)
        .join(Document, Document.id == DocumentVersion.document_id)
        .filter(
            DocumentVersion.organization_id == organization_id,
            Document.machine_id == machine_id,
            DocumentVersion.sha256_hash == digest,
        )
        .first()
    )
    if existing_version is not None:
        existing_doc = db.get(Document, existing_version.document_id)
        existing_job = (
            db.query(IngestionJob)
            .filter(IngestionJob.document_version_id == existing_version.id)
            .order_by(IngestionJob.started_at.desc())
            .first()
        )
        assert existing_doc is not None and existing_job is not None
        return existing_doc, existing_version, existing_job, True

    # Check if a document with the same title already exists on this machine -> add new version
    doc = (
        db.query(Document)
        .filter(
            Document.organization_id == organization_id,
            Document.machine_id == machine_id,
            Document.title == title,
        )
        .first()
    )
    if doc is None:
        doc = Document(
            organization_id=organization_id,
            machine_id=machine_id,
            title=title,
            doc_type=doc_type,
            current_version=1,
            ingestion_status="processing",
            is_synthetic_demo=is_synthetic_demo,
        )
        db.add(doc)
        db.flush()
        version_number = 1
    else:
        version_number = doc.current_version + 1
        doc.current_version = version_number
        doc.ingestion_status = "processing"

    storage = LocalObjectStorage()
    storage_key = storage.put_object(
        organization_id=organization_id,
        document_id=doc.id,
        filename=safe_name,
        data=data,
    )

    version = DocumentVersion(
        organization_id=organization_id,
        document_id=doc.id,
        version_number=version_number,
        revision_tag=revision_tag or f"rev-{version_number}",
        file_name=safe_name,
        content_type=content_type or "application/octet-stream",
        file_size_bytes=len(data),
        sha256_hash=digest,
        storage_key=storage_key,
        ingestion_status="processing",
        uploaded_by_user_id=user_id,
    )
    db.add(version)
    db.flush()

    job = IngestionJob(
        organization_id=organization_id,
        document_id=doc.id,
        document_version_id=version.id,
        status="processing",
    )
    db.add(job)
    db.flush()

    parsed = parse_document_bytes(safe_name, data)

    total_chars = 0
    chunk_counter = 0
    for seg in parsed.segments:
        for chunk_text in _chunk_text(seg.text):
            total_chars += len(chunk_text)
            db.add(
                DocumentChunk(
                    organization_id=organization_id,
                    machine_id=machine_id,
                    document_id=doc.id,
                    document_version_id=version.id,
                    chunk_index=chunk_counter,
                    page_number=seg.page_number,
                    section_heading=seg.section_heading,
                    sheet_name=seg.sheet_name,
                    cell_range=seg.cell_range,
                    content=chunk_text,
                    extraction_method=seg.extraction_method,
                    extraction_confidence=seg.extraction_confidence,
                )
            )
            chunk_counter += 1

    # Persist extracted structured I/O mappings & alarms with source provenance
    for io_item in parsed.io_rows:
        db.add(
            IOMapping(
                organization_id=organization_id,
                machine_id=machine_id,
                revision_tag=version.revision_tag,
                plc_address=io_item.plc_address,
                signal_name=io_item.signal_name,
                direction=io_item.direction,
                device_name=io_item.device_name,
                channel_or_terminal=io_item.channel_or_terminal,
                description=io_item.description,
                source_document_id=doc.id,
                source_location=f"{doc.title} v{version.version_number} ({io_item.source_location})",
            )
        )
        db.add(
            MachineSignal(
                organization_id=organization_id,
                machine_id=machine_id,
                tag_name=io_item.signal_name,
                address=io_item.plc_address,
                data_type="BOOL" if io_item.plc_address.upper().startswith(("X", "Y", "M")) else "INT",
                direction=io_item.direction,
                description=io_item.description,
                source_document_id=doc.id,
                source_location=f"{doc.title} v{version.version_number} ({io_item.source_location})",
                revision_tag=version.revision_tag,
            )
        )

    for alm in parsed.alarms:
        db.add(
            AlarmDefinition(
                organization_id=organization_id,
                machine_id=machine_id,
                alarm_code=alm.alarm_code,
                severity=alm.severity,
                title=alm.title,
                description=alm.description,
                probable_causes=alm.probable_causes,
                recommended_checks=alm.recommended_checks,
                source_document_id=doc.id,
                source_location=f"{doc.title} v{version.version_number} ({alm.source_location})",
            )
        )

    version.ingestion_status = parsed.status
    version.warning_message = "; ".join(parsed.warnings) if parsed.warnings else None
    version.error_message = parsed.error
    version.extracted_char_count = total_chars

    doc.ingestion_status = parsed.status

    job.status = parsed.status
    job.warnings_json = parsed.warnings
    job.error_message = parsed.error
    job.finished_at = datetime.now(UTC)

    db.flush()
    return doc, version, job, False
