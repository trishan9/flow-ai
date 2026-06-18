from __future__ import annotations

"""Image upload backends.

Two modes, picked automatically:
- "cloudinary" when CLOUDINARY_* keys are set - the browser uploads the file
  straight to Cloudinary with a short-lived signature minted here, so the
  api_secret stays on the server. See:
  https://cloudinary.com/documentation/upload_images#generating_authentication_signatures
- "local" otherwise - the browser POSTs the file to /uploads/local and we store
  it under backend/uploads/, served by the app at /uploads/<sub>/<name>.
"""

import hashlib
import time
import uuid
from pathlib import Path

from app.core.config import settings

# backend/uploads - outside the app package, gitignored.
UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"

# Raster images only: SVG is excluded because it can embed scripts.
ALLOWED_IMAGE_TYPES = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
}
MAX_IMAGE_BYTES = 5 * 1024 * 1024


def configured() -> bool:
    return bool(
        settings.cloudinary_cloud_name
        and settings.cloudinary_api_key
        and settings.cloudinary_api_secret
    )


def mode() -> str:
    return "cloudinary" if configured() else "local"


def save_local(data: bytes, content_type: str, folder: str) -> str:
    """Persist an image to local disk and return its absolute URL."""
    ext = ALLOWED_IMAGE_TYPES[content_type]
    # "flowai/avatars" → "avatars"; strip anything path-like from the client.
    sub = folder.rsplit("/", 1)[-1]
    sub = "".join(ch for ch in sub if ch.isalnum() or ch in "-_") or "misc"
    target = UPLOAD_DIR / sub
    target.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{ext}"
    (target / name).write_bytes(data)
    return f"{settings.api_base_url}/uploads/{sub}/{name}"


MAX_FILE_BYTES = 20 * 1024 * 1024
# Extensions that browsers may execute in-context - stored as .bin instead.
_UNSAFE_EXTS = {".html", ".htm", ".svg", ".xhtml", ".js", ".mjs"}


def save_local_file(data: bytes, filename: str) -> str:
    """Persist an arbitrary team file to local disk and return its URL.

    The stored name is a UUID; only a sanitized extension of the original name
    is kept (script-capable extensions become .bin so the static mount never
    serves executable content)."""
    ext = ("." + filename.rsplit(".", 1)[-1].lower()) if "." in filename else ""
    ext = "".join(ch for ch in ext if ch.isalnum() or ch == ".")[:10]
    if not ext or ext in _UNSAFE_EXTS:
        ext = ".bin"
    target = UPLOAD_DIR / "files"
    target.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{ext}"
    (target / name).write_bytes(data)
    return f"{settings.api_base_url}/uploads/files/{name}"


def sign_upload(folder: str) -> dict:
    """Return the parameters the browser needs to POST a signed upload."""
    timestamp = int(time.time())
    # Only the params included here (sorted, joined) are signed - the browser
    # must send exactly these alongside the file.
    to_sign = f"folder={folder}&timestamp={timestamp}"
    signature = hashlib.sha1(
        (to_sign + settings.cloudinary_api_secret).encode()
    ).hexdigest()
    return {
        "cloud_name": settings.cloudinary_cloud_name,
        "api_key": settings.cloudinary_api_key,
        "timestamp": timestamp,
        "folder": folder,
        "signature": signature,
        "upload_url": (
            f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/image/upload"
        ),
    }
