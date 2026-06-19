from __future__ import annotations

from fastapi import APIRouter, File, Query, UploadFile
from pydantic import BaseModel

from app.core.dependencies import CurrentUser
from app.core.exceptions import AppError
from app.services import uploads

router = APIRouter(tags=["uploads"])


class SignRequest(BaseModel):
    folder: str = "flowai"


class SignResponse(BaseModel):
    cloud_name: str
    api_key: str
    timestamp: int
    folder: str
    signature: str
    upload_url: str


class LocalUploadResponse(BaseModel):
    url: str


@router.get("/config")
async def upload_config(current_user: CurrentUser) -> dict:
    """Uploads are always available: Cloudinary when keys are set, local disk otherwise."""
    return {"enabled": True, "mode": uploads.mode()}


@router.post("/sign", response_model=SignResponse)
async def sign(body: SignRequest, current_user: CurrentUser) -> SignResponse:
    if not uploads.configured():
        raise AppError(
            "Cloudinary is not configured - use POST /uploads/local instead.",
            503,
        )
    folder = body.folder if body.folder in {"flowai/avatars", "flowai/workspaces", "flowai"} else "flowai"
    return SignResponse(**uploads.sign_upload(folder))


@router.post("/local", response_model=LocalUploadResponse, status_code=201)
async def upload_local(
    current_user: CurrentUser,
    file: UploadFile = File(...),
    folder: str = Query(default="flowai"),
) -> LocalUploadResponse:
    """Store an image on the backend's local disk (no external service needed)."""
    content_type = (file.content_type or "").lower()
    if content_type not in uploads.ALLOWED_IMAGE_TYPES:
        raise AppError("Unsupported image type. Use PNG, JPEG, GIF or WebP.", 415)
    data = await file.read()
    if len(data) > uploads.MAX_IMAGE_BYTES:
        raise AppError("Image too large (max 5 MB).", 413)
    return LocalUploadResponse(url=uploads.save_local(data, content_type, folder))
