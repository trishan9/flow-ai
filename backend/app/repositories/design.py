from __future__ import annotations

import secrets
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.design import DesignProject, DesignVersion

# Keep at most this many version snapshots per project (oldest pruned).
_MAX_VERSIONS = 40


class DesignProjectRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(self, workspace_id: uuid.UUID, *, kind: str | None = None) -> list[DesignProject]:
        query = select(DesignProject).where(DesignProject.workspace_id == workspace_id)
        if kind:
            query = query.where(DesignProject.kind == kind)
        query = query.order_by(DesignProject.updated_at.desc())
        result = await self.session.execute(query)
        return list(result.scalars().all())

    async def get(self, project_id: uuid.UUID) -> DesignProject | None:
        return await self.session.get(DesignProject, project_id)

    async def get_by_share_token(self, token: str) -> DesignProject | None:
        result = await self.session.execute(
            select(DesignProject).where(DesignProject.share_token == token)
        )
        return result.scalars().first()

    async def create(self, **kwargs: object) -> DesignProject:
        project = DesignProject(**kwargs)
        self.session.add(project)
        await self.session.flush()
        await self.session.refresh(project)
        return project

    async def update(self, project: DesignProject, data: dict) -> DesignProject:
        for key, value in data.items():
            setattr(project, key, value)
        await self.session.flush()
        await self.session.refresh(project)
        return project

    async def ensure_share_token(self, project: DesignProject) -> str:
        if not project.share_token:
            project.share_token = secrets.token_urlsafe(18)
            await self.session.flush()
            await self.session.refresh(project)
        return project.share_token

    async def delete(self, project: DesignProject) -> None:
        await self.session.delete(project)
        await self.session.flush()


class DesignVersionRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(self, project_id: uuid.UUID) -> list[DesignVersion]:
        result = await self.session.execute(
            select(DesignVersion)
            .where(DesignVersion.project_id == project_id)
            .order_by(DesignVersion.created_at.desc())
        )
        return list(result.scalars().all())

    async def get(self, version_id: uuid.UUID) -> DesignVersion | None:
        return await self.session.get(DesignVersion, version_id)

    async def snapshot(self, project_id: uuid.UUID, *, label: str, data: dict, note: str | None = None, author_id: uuid.UUID | None = None) -> DesignVersion:
        version = DesignVersion(project_id=project_id, label=label, data=data, note=note, author_id=author_id)
        self.session.add(version)
        await self.session.flush()
        # Prune to the newest _MAX_VERSIONS.
        existing = await self.list(project_id)
        for old in existing[_MAX_VERSIONS:]:
            await self.session.delete(old)
        await self.session.flush()
        await self.session.refresh(version)
        return version
