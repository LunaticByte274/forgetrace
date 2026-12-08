import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.audit import record_audit_event
from app.core.database import get_db
from app.core.deps import OrgContext, get_org_context
from app.models.document import Document, DocumentChunk, DocumentVersion, IngestionJob
from app.models.machine import Machine
from app.schemas.operations import DocumentResponse, DocumentVersionResponse
from app.services.ingestion import ingest_document_upload
from app.services.storage import LocalObjectStorage

router = APIRouter(prefix="/documents", tags=["documents"])


def _doc_to_response(db: Session, doc: Document) -> DocumentResponse:
    machine = db.get(Machine, doc.machine_id)
    chunk_count = db.scalar(
        select(func.count(DocumentChunk.id)).where(DocumentChunk.document_id == doc.id)
    ) or 0
    latest = db.scalar(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == doc.id)
        .order_by(DocumentVersion.version_number.desc())
        .limit(1)
    )
    return DocumentResponse(
        id=str(doc.id),
        machine_id=str(doc.machine_id),
        machine_code=machine.machine_code if machine else None,
        title=doc.title,
        doc_type=doc.doc_type,
        current_version=doc.current_version,
        ingestion_status=doc.ingestion_status,
        is_synthetic_demo=doc.is_synthetic_demo,
        chunk_count=int(chunk_count),
        latest_version=DocumentVersionResponse(
            id=str(latest.id),
            version_number=latest.version_number,
            revision_tag=latest.revision_tag,
            file_name=latest.file_name,
            content_type=latest.content_type,
            file_size_bytes=latest.file_size_bytes,
            sha256_hash=latest.sha256_hash,
            ingestion_status=latest.ingestion_status,
            warning_message=latest.warning_message,
            error_message=latest.error_message,
            extracted_char_count=latest.extracted_char_count,
            created_at=latest.created_at,
        )
        if latest
        else None,
        updated_at=doc.updated_at,
    )


@router.get("", response_model=list[DocumentResponse])
def list_documents(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
    machine_id: uuid.UUID | None = Query(default=None),
) -> list[DocumentResponse]:
    stmt = select(Document).where(Document.organization_id == ctx.organization_id)
    if machine_id:
        stmt = stmt.where(Document.machine_id == machine_id)
    docs = db.scalars(stmt.order_by(Document.updated_at.desc())).all()
    return [_doc_to_response(db, d) for d in docs]


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_document(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
    file: UploadFile = File(...),
    machine_id: str = Form(...),
    title: str = Form(...),
    doc_type: str = Form("manual"),
    revision_tag: str = Form("rev-1.0"),
) -> dict:
    ctx.require_permission("write")
    try:
        m_uuid = uuid.UUID(machine_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="machine_id must be a valid UUID") from None

    machine = db.scalar(
        select(Machine).where(Machine.id == m_uuid, Machine.organization_id == ctx.organization_id)
    )
    if machine is None:
        raise HTTPException(status_code=404, detail="Machine not found in this organization")

    raw_bytes = await file.read()
    try:
        doc, version, job, is_duplicate = ingest_document_upload(
            db,
            organization_id=ctx.organization_id,
            machine_id=machine.id,
            user_id=ctx.user.id,
            title=title.strip(),
            doc_type=doc_type.strip(),
            revision_tag=revision_tag.strip(),
            filename=file.filename or "upload.txt",
            content_type=file.content_type or "application/octet-stream",
            data=raw_bytes,
            is_synthetic_demo=machine.is_synthetic_demo,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None

    record_audit_event(
        db,
        action="document.upload",
        resource_type="document",
        resource_id=str(doc.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={
            "file_name": version.file_name,
            "status": version.ingestion_status,
            "is_duplicate": is_duplicate,
        },
    )
    db.commit()
    db.refresh(doc)
    return {
        "document": _doc_to_response(db, doc).model_dump(),
        "is_duplicate": is_duplicate,
        "job_status": job.status,
        "warnings": job.warnings_json,
        "error": job.error_message,
    }


@router.get("/{document_id}")
def get_document_detail(
    document_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    doc = db.scalar(
        select(Document).where(
            Document.id == document_id,
            Document.organization_id == ctx.organization_id,
        )
    )
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")

    versions = db.scalars(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == doc.id)
        .order_by(DocumentVersion.version_number.desc())
    ).all()
    chunks = db.scalars(
        select(DocumentChunk)
        .where(DocumentChunk.document_id == doc.id)
        .order_by(DocumentChunk.chunk_index.asc())
        .limit(50)
    ).all()
    jobs = db.scalars(
        select(IngestionJob)
        .where(IngestionJob.document_id == doc.id)
        .order_by(IngestionJob.started_at.desc())
    ).all()

    return {
        "document": _doc_to_response(db, doc).model_dump(),
        "versions": [
            DocumentVersionResponse(
                id=str(v.id),
                version_number=v.version_number,
                revision_tag=v.revision_tag,
                file_name=v.file_name,
                content_type=v.content_type,
                file_size_bytes=v.file_size_bytes,
                sha256_hash=v.sha256_hash,
                ingestion_status=v.ingestion_status,
                warning_message=v.warning_message,
                error_message=v.error_message,
                extracted_char_count=v.extracted_char_count,
                created_at=v.created_at,
            ).model_dump()
            for v in versions
        ],
        "chunks_preview": [
            {
                "id": str(c.id),
                "chunk_index": c.chunk_index,
                "page_number": c.page_number,
                "section_heading": c.section_heading,
                "sheet_name": c.sheet_name,
                "cell_range": c.cell_range,
                "content": c.content,
                "extraction_method": c.extraction_method,
            }
            for c in chunks
        ],
        "jobs": [
            {
                "id": str(j.id),
                "status": j.status,
                "warnings": j.warnings_json,
                "error_message": j.error_message,
                "started_at": j.started_at.isoformat(),
                "finished_at": j.finished_at.isoformat() if j.finished_at else None,
            }
            for j in jobs
        ],
    }


@router.get("/{document_id}/download")
def download_latest_document(
    document_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    doc = db.scalar(
        select(Document).where(
            Document.id == document_id,
            Document.organization_id == ctx.organization_id,
        )
    )
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")
    latest = db.scalar(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == doc.id)
        .order_by(DocumentVersion.version_number.desc())
        .limit(1)
    )
    if latest is None:
        raise HTTPException(status_code=404, detail="No document version stored")
    storage = LocalObjectStorage()
    content = storage.get_object(latest.storage_key)
    record_audit_event(
        db,
        action="document.download",
        resource_type="document",
        resource_id=str(doc.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"file_name": latest.file_name},
    )
    db.commit()
    return Response(
        content=content,
        media_type=latest.content_type or "application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{latest.file_name}"'},
    )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    ctx.require_permission("delete")
    doc = db.scalar(
        select(Document).where(
            Document.id == document_id,
            Document.organization_id == ctx.organization_id,
        )
    )
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")

    storage = LocalObjectStorage()
    for ver in doc.versions:
        storage.delete_object(ver.storage_key)

    record_audit_event(
        db,
        action="document.delete",
        resource_type="document",
        resource_id=str(doc.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"title": doc.title},
    )
    db.delete(doc)
    db.commit()
