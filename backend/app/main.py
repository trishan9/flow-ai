from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import router as v1_router
from app.api.ws.chat import router as ws_chat_router
from app.core.config import settings
from app.core.database import engine
from app.core.exceptions import register_exception_handlers
from app.core.logging import setup_logging
from app.services.uploads import UPLOAD_DIR


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    from app.services import automation_scheduler

    automation_scheduler.start()
    try:
        await automation_scheduler.sync_jobs()
    except Exception:  # noqa: BLE001 - a DB hiccup at boot must not block startup
        import logging
        logging.getLogger("flowai.scheduler").exception("initial scheduler sync failed")
    yield
    automation_scheduler.shutdown()
    await engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        openapi_url=f"{settings.api_prefix}/openapi.json",
        docs_url=f"{settings.api_prefix}/docs",
        redoc_url=f"{settings.api_prefix}/redoc",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)
    app.include_router(v1_router, prefix=settings.api_prefix)
    app.include_router(ws_chat_router, prefix="/ws")

    # Locally stored images (used when Cloudinary keys are absent).
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

    return app


app = create_app()
