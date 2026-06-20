from __future__ import annotations

import base64
import hashlib
import logging

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings

logger = logging.getLogger("flowai.crypto")

# Symmetric encryption for user-supplied secrets we must store and replay later
# (e.g. per-node provider API keys in automation workflows). The key is derived
# from SECRET_KEY, so rotating SECRET_KEY invalidates stored secrets by design.

_PREFIX = "enc:v1:"


def _fernet() -> Fernet:
    digest = hashlib.sha256(settings.secret_key.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(plain: str) -> str:
    """Encrypt a secret for storage. Already-encrypted values pass through."""
    if not plain or plain.startswith(_PREFIX):
        return plain
    return _PREFIX + _fernet().encrypt(plain.encode("utf-8")).decode("utf-8")


def decrypt_secret(value: str | None) -> str:
    """Decrypt a stored secret. Plaintext (legacy) values are returned as-is so
    existing data keeps working; unreadable ciphertext yields ""."""
    if not value:
        return ""
    if not value.startswith(_PREFIX):
        return value
    try:
        return _fernet().decrypt(value[len(_PREFIX):].encode("utf-8")).decode("utf-8")
    except (InvalidToken, ValueError):
        logger.warning("Could not decrypt a stored secret (SECRET_KEY changed?)")
        return ""


def mask_secret(value: str | None) -> str:
    """Safe display form - never send a real key back to the browser."""
    plain = decrypt_secret(value)
    if not plain:
        return ""
    return f"{plain[:3]}…{plain[-4:]}" if len(plain) > 10 else "•••"
