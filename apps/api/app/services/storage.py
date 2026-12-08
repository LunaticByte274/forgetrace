import hashlib
import re
import uuid
from pathlib import Path

from app.core.config import get_settings

_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_filename(filename: str) -> str:
    """Strip directory components and unsafe characters from an uploaded filename."""
    base = Path(filename).name.strip() or "upload.bin"
    cleaned = _SAFE_NAME_RE.sub("_", base)
    return cleaned[:160]


def sha256_bytes(data: bytes) -> str:
    """Compute hex SHA-256 digest of file content."""
    return hashlib.sha256(data).hexdigest()


class LocalObjectStorage:
    """S3-style object storage abstraction backed by local filesystem for dev/MVP."""

    def __init__(self, root: Path | None = None) -> None:
        self.root = (root or get_settings().storage_dir).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _resolve_key(self, storage_key: str) -> Path:
        target = (self.root / storage_key).resolve()
        if not target.is_relative_to(self.root):
            raise ValueError("Invalid storage key path traversal attempt")
        return target

    def put_object(
        self,
        *,
        organization_id: uuid.UUID,
        document_id: uuid.UUID,
        filename: str,
        data: bytes,
    ) -> str:
        safe_name = sanitize_filename(filename)
        storage_key = f"{organization_id}/{document_id}/{uuid.uuid4().hex}_{safe_name}"
        target = self._resolve_key(storage_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return storage_key

    def get_object(self, storage_key: str) -> bytes:
        target = self._resolve_key(storage_key)
        return target.read_bytes()

    def delete_object(self, storage_key: str) -> None:
        target = self._resolve_key(storage_key)
        if target.exists():
            target.unlink()
