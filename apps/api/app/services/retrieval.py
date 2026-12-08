import re
import uuid
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.document import Document, DocumentChunk, DocumentVersion
from app.models.machine import (
    AlarmDefinition,
    Component,
    ComponentRelationship,
    IOMapping,
    Machine,
    MachineSignal,
)
from app.models.operations import Incident

STOPWORDS = {
    "the",
    "is",
    "a",
    "an",
    "of",
    "to",
    "in",
    "for",
    "on",
    "with",
    "from",
    "and",
    "or",
    "which",
    "what",
    "where",
    "when",
    "how",
    "why",
    "does",
    "do",
    "are",
    "was",
    "were",
    "be",
    "has",
    "have",
    "not",
    "but",
    "this",
    "that",
    "machine",
    "system",
}


def tokenize(text: str) -> list[str]:
    tokens = re.findall(r"[a-z0-9_.-]+", text.lower())
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


def score_text_overlap(query_tokens: list[str], query_lower: str, target_text: str) -> float:
    if not query_tokens or not target_text:
        return 0.0
    t_lower = target_text.lower()
    target_tokens = set(re.findall(r"[a-z0-9_.-]+", t_lower))
    exact_hits = [qt for qt in query_tokens if qt in target_tokens or qt in t_lower]
    hits = len(exact_hits)
    if len(query_tokens) >= 3 and hits < 2:
        # Require at least 2 matching query terms unless an explicit PLC tag/address/alarm code matches
        has_explicit_code = any(
            re.match(r"^([xydm]\d+|alm[-_]\d+|iv3|cognex)$", qt) for qt in exact_hits
        )
        if not has_explicit_code:
            return 0.0
    score = hits / max(len(query_tokens), 1)
    # Phrase / exact address boost
    for qt in query_tokens:
        if re.match(r"^[xydm]\d+$", qt) and qt in t_lower:
            score += 0.45
        elif qt in {"keyence", "iv3", "cognex", "mitsubishi", "epson", "scara", "alarm"} and qt in t_lower:
            score += 0.15
    if len(query_lower) > 8 and query_lower in t_lower:
        score += 0.5
    return round(score, 4)


@dataclass
class CitationItem:
    source_id: str
    source_type: str  # io_mapping | signal | alarm | document_chunk | confirmed_incident | relationship
    document_name: str
    document_version: str | None
    location: str
    excerpt: str
    relevance_score: float
    is_synthetic: bool = False

    def to_dict(self) -> dict:
        return {
            "source_id": self.source_id,
            "source_type": self.source_type,
            "document_name": self.document_name,
            "document_version": self.document_version,
            "location": self.location,
            "excerpt": self.excerpt,
            "relevance_score": self.relevance_score,
            "is_synthetic": self.is_synthetic,
        }


@dataclass
class EvidenceBundle:
    machine: Machine
    components: list[Component] = field(default_factory=list)
    relationships: list[ComponentRelationship] = field(default_factory=list)
    matched_io: list[tuple[IOMapping, float]] = field(default_factory=list)
    matched_signals: list[tuple[MachineSignal, float]] = field(default_factory=list)
    matched_alarms: list[tuple[AlarmDefinition, float]] = field(default_factory=list)
    matched_chunks: list[tuple[DocumentChunk, Document, DocumentVersion, float]] = field(
        default_factory=list
    )
    matched_incidents: list[tuple[Incident, float]] = field(default_factory=list)
    citations: list[CitationItem] = field(default_factory=list)


def retrieve_machine_evidence(
    db: Session,
    *,
    organization_id: uuid.UUID,
    machine_id: uuid.UUID,
    query: str,
    max_items: int = 8,
) -> EvidenceBundle:
    """Strictly tenant- and machine-scoped hybrid retrieval across structured records & chunks."""
    machine = db.scalar(
        select(Machine).where(
            Machine.id == machine_id,
            Machine.organization_id == organization_id,
        )
    )
    if machine is None:
        raise ValueError("Machine not found in this organization.")

    q_tokens = tokenize(query)
    q_lower = query.lower().strip()

    components = list(
        db.scalars(
            select(Component).where(
                Component.organization_id == organization_id,
                Component.machine_id == machine_id,
            )
        ).all()
    )
    relationships = list(
        db.scalars(
            select(ComponentRelationship).where(
                ComponentRelationship.organization_id == organization_id,
                ComponentRelationship.machine_id == machine_id,
            )
        ).all()
    )

    bundle = EvidenceBundle(
        machine=machine,
        components=components,
        relationships=relationships,
    )

    # 1. I/O Mappings
    io_all = db.scalars(
        select(IOMapping).where(
            IOMapping.organization_id == organization_id,
            IOMapping.machine_id == machine_id,
        )
    ).all()
    scored_io: list[tuple[IOMapping, float]] = []
    for io_row in io_all:
        blob = f"{io_row.plc_address} {io_row.signal_name} {io_row.direction} {io_row.device_name} {io_row.description} {io_row.revision_tag}"
        sc = score_text_overlap(q_tokens, q_lower, blob)
        if sc >= 0.2:
            scored_io.append((io_row, sc))
    scored_io.sort(key=lambda x: x[1], reverse=True)
    bundle.matched_io = scored_io[:max_items]

    # 2. Machine Signals
    sig_all = db.scalars(
        select(MachineSignal).where(
            MachineSignal.organization_id == organization_id,
            MachineSignal.machine_id == machine_id,
        )
    ).all()
    scored_sig: list[tuple[MachineSignal, float]] = []
    for sig in sig_all:
        blob = f"{sig.tag_name} {sig.address} {sig.direction} {sig.description}"
        sc = score_text_overlap(q_tokens, q_lower, blob)
        if sc >= 0.2:
            scored_sig.append((sig, sc))
    scored_sig.sort(key=lambda x: x[1], reverse=True)
    bundle.matched_signals = scored_sig[:max_items]

    # 3. Alarm Definitions
    alm_all = db.scalars(
        select(AlarmDefinition).where(
            AlarmDefinition.organization_id == organization_id,
            AlarmDefinition.machine_id == machine_id,
        )
    ).all()
    scored_alm: list[tuple[AlarmDefinition, float]] = []
    for alm in alm_all:
        blob = f"{alm.alarm_code} {alm.title} {alm.description} {alm.probable_causes or ''} {alm.recommended_checks or ''}"
        sc = score_text_overlap(q_tokens, q_lower, blob)
        if sc >= 0.18:
            scored_alm.append((alm, sc))
    scored_alm.sort(key=lambda x: x[1], reverse=True)
    bundle.matched_alarms = scored_alm[:5]

    # 4. Document Chunks
    chunk_rows = db.execute(
        select(DocumentChunk, Document, DocumentVersion)
        .join(Document, Document.id == DocumentChunk.document_id)
        .join(DocumentVersion, DocumentVersion.id == DocumentChunk.document_version_id)
        .where(
            DocumentChunk.organization_id == organization_id,
            DocumentChunk.machine_id == machine_id,
        )
    ).all()
    scored_chunks: list[tuple[DocumentChunk, Document, DocumentVersion, float]] = []
    for chunk, doc, ver in chunk_rows:
        blob = f"{doc.title} {chunk.section_heading or ''} {chunk.sheet_name or ''} {chunk.content}"
        sc = score_text_overlap(q_tokens, q_lower, blob)
        if sc >= 0.18:
            scored_chunks.append((chunk, doc, ver, sc))
    scored_chunks.sort(key=lambda x: x[3], reverse=True)
    bundle.matched_chunks = scored_chunks[:max_items]

    # 5. Historical Incidents (prioritize confirmed resolutions)
    inc_all = db.scalars(
        select(Incident).where(
            Incident.organization_id == organization_id,
            Incident.machine_id == machine_id,
        )
    ).all()
    scored_inc: list[tuple[Incident, float]] = []
    for inc in inc_all:
        blob = f"{inc.incident_code} {inc.title} {inc.reported_symptom} {inc.confirmed_cause or ''} {inc.corrective_action or ''} {inc.related_signals or ''}"
        sc = score_text_overlap(q_tokens, q_lower, blob)
        if inc.resolution_verified:
            sc += 0.12
        if sc >= 0.22:
            scored_inc.append((inc, round(sc, 4)))
    scored_inc.sort(key=lambda x: x[1], reverse=True)
    bundle.matched_incidents = scored_inc[:5]

    # Assemble verified citations list
    citations: list[CitationItem] = []
    for io_row, sc in bundle.matched_io[:4]:
        citations.append(
            CitationItem(
                source_id=str(io_row.id),
                source_type="io_mapping",
                document_name=io_row.source_location or f"I/O Registry ({io_row.revision_tag})",
                document_version=io_row.revision_tag,
                location=f"{io_row.plc_address} ({io_row.signal_name})",
                excerpt=f"{io_row.plc_address} -> {io_row.signal_name} [{io_row.direction}] | Device: {io_row.device_name} | {io_row.description}",
                relevance_score=sc,
                is_synthetic=machine.is_synthetic_demo,
            )
        )
    for chunk, doc, ver, sc in bundle.matched_chunks[:4]:
        loc_parts = []
        if chunk.page_number:
            loc_parts.append(f"Page {chunk.page_number}")
        if chunk.section_heading:
            loc_parts.append(chunk.section_heading)
        if chunk.sheet_name:
            loc_parts.append(f"Sheet {chunk.sheet_name}")
        if chunk.cell_range:
            loc_parts.append(chunk.cell_range)
        citations.append(
            CitationItem(
                source_id=str(chunk.id),
                source_type="document_chunk",
                document_name=doc.title,
                document_version=f"v{ver.version_number} ({ver.revision_tag})",
                location=", ".join(loc_parts) or f"Chunk #{chunk.chunk_index + 1}",
                excerpt=chunk.content[:320],
                relevance_score=sc,
                is_synthetic=doc.is_synthetic_demo,
            )
        )
    for alm, sc in bundle.matched_alarms[:3]:
        citations.append(
            CitationItem(
                source_id=str(alm.id),
                source_type="alarm",
                document_name=alm.source_location or "Alarm Registry",
                document_version=None,
                location=f"{alm.alarm_code} ({alm.severity})",
                excerpt=f"{alm.title}: {alm.description}",
                relevance_score=sc,
                is_synthetic=machine.is_synthetic_demo,
            )
        )
    for inc, sc in bundle.matched_incidents[:3]:
        if inc.resolution_verified:
            citations.append(
                CitationItem(
                    source_id=str(inc.id),
                    source_type="confirmed_incident",
                    document_name=f"Permanent Machine Memory ({inc.incident_code})",
                    document_version="verified-resolution",
                    location=inc.title,
                    excerpt=f"Confirmed Cause: {inc.confirmed_cause} | Corrective Action: {inc.corrective_action}",
                    relevance_score=sc,
                    is_synthetic=inc.is_synthetic_demo,
                )
            )
    bundle.citations = citations
    return bundle
