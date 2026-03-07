from __future__ import annotations

import mimetypes
import re
import unicodedata
import uuid
from pathlib import Path

from fastapi import UploadFile

from config import ATTACHMENTS_DIR
from models import ProjectAttachment

TEXT_EXTENSIONS = {
    ".txt",
    ".md",
    ".markdown",
    ".py",
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
    ".json",
    ".yaml",
    ".yml",
    ".toml",
    ".csv",
    ".sql",
    ".html",
    ".css",
    ".xml",
}
MAX_EXTRACTED_CHARS = 20000


class AttachmentService:
    def __init__(self, base_dir: Path | None = None):
        self.base_dir = base_dir or ATTACHMENTS_DIR
        self.base_dir.mkdir(parents=True, exist_ok=True)

    async def store_upload(self, project_id: str, upload: UploadFile) -> ProjectAttachment:
        project_dir = self.base_dir / project_id
        project_dir.mkdir(parents=True, exist_ok=True)

        original_name = upload.filename or "attachment"
        safe_name = self._safe_filename(original_name)
        stored_name = f"{uuid.uuid4()}_{safe_name}"
        stored_path = project_dir / stored_name

        data = await upload.read()
        stored_path.write_bytes(data)

        mime_type = upload.content_type or mimetypes.guess_type(original_name)[0] or "application/octet-stream"
        extracted_text = self._extract_text(data, original_name, mime_type)
        prompt_context = self._build_prompt_context(original_name, mime_type, extracted_text)

        return ProjectAttachment(
            filename=original_name,
            mimeType=mime_type,
            sizeBytes=len(data),
            storedPath=str(stored_path),
            extractedText=extracted_text,
            promptContext=prompt_context,
        )

    @staticmethod
    def _safe_filename(filename: str) -> str:
        normalized = unicodedata.normalize("NFKD", filename).encode("ascii", "ignore").decode("ascii")
        sanitized = re.sub(r"[^A-Za-z0-9._-]+", "_", normalized).strip("._")
        return sanitized or "attachment"

    @staticmethod
    def _extract_text(data: bytes, filename: str, mime_type: str) -> str:
        suffix = Path(filename).suffix.lower()
        is_text = mime_type.startswith("text/") or mime_type in {
            "application/json",
            "application/xml",
            "application/javascript",
        } or suffix in TEXT_EXTENSIONS

        if not is_text:
            return ""

        text = data.decode("utf-8", errors="replace").strip()
        if len(text) <= MAX_EXTRACTED_CHARS:
            return text
        return text[:MAX_EXTRACTED_CHARS] + "\n\n[Truncated for prompt context]"

    @staticmethod
    def _build_prompt_context(filename: str, mime_type: str, extracted_text: str) -> str:
        if extracted_text:
            return f"FILE: {filename} ({mime_type})\n{extracted_text}"
        return (
            f"FILE: {filename} ({mime_type})\n"
            "[Binary or unsupported file type uploaded. The original file is stored on the backend.]"
        )

    @staticmethod
    def delete_stored_file(stored_path: str) -> None:
        path = Path(stored_path)
        if path.exists():
            path.unlink()
