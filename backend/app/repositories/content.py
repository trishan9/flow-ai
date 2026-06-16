from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.content import ContentItem, Decision, Document


class DocumentRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(self, workspace_id: uuid.UUID) -> list[Document]:
        result = await self.session.execute(
            select(Document)
            .where(Document.workspace_id == workspace_id)
            .order_by(Document.position.asc(), Document.created_at.asc())
        )
        return list(result.scalars().all())

    async def get(self, document_id: uuid.UUID) -> Document | None:
        return await self.session.get(Document, document_id)

    async def create(self, **kwargs: object) -> Document:
        doc = Document(**kwargs)
        self.session.add(doc)
        await self.session.flush()
        await self.session.refresh(doc)
        return doc

    async def update(self, doc: Document, data: dict) -> Document:
        for key, value in data.items():
            setattr(doc, key, value)
        await self.session.flush()
        await self.session.refresh(doc)
        return doc

    async def delete(self, doc: Document) -> None:
        await self.session.delete(doc)
        await self.session.flush()


class DecisionRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(
        self, workspace_id: uuid.UUID, *, category: str | None = None, status: str | None = None
    ) -> list[Decision]:
        query = select(Decision).where(Decision.workspace_id == workspace_id)
        if category:
            query = query.where(Decision.category == category)
        if status:
            query = query.where(Decision.status == status)
        query = query.order_by(Decision.created_at.desc())
        result = await self.session.execute(query)
        return list(result.scalars().all())

    async def get(self, decision_id: uuid.UUID) -> Decision | None:
        return await self.session.get(Decision, decision_id)

    async def create(self, **kwargs: object) -> Decision:
        decision = Decision(**kwargs)
        self.session.add(decision)
        await self.session.flush()
        await self.session.refresh(decision)
        return decision

    async def update(self, decision: Decision, data: dict) -> Decision:
        for key, value in data.items():
            setattr(decision, key, value)
        await self.session.flush()
        await self.session.refresh(decision)
        return decision

    async def delete(self, decision: Decision) -> None:
        await self.session.delete(decision)
        await self.session.flush()


class ContentItemRepository:
    """Saved AI Content Studio items (written drafts + voice scripts)."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(self, workspace_id: uuid.UUID, *, kind: str | None = None) -> list[ContentItem]:
        query = select(ContentItem).where(ContentItem.workspace_id == workspace_id)
        if kind:
            query = query.where(ContentItem.kind == kind)
        query = query.order_by(ContentItem.created_at.desc())
        result = await self.session.execute(query)
        return list(result.scalars().all())

    async def get(self, item_id: uuid.UUID) -> ContentItem | None:
        return await self.session.get(ContentItem, item_id)

    async def create(self, **kwargs: object) -> ContentItem:
        item = ContentItem(**kwargs)
        self.session.add(item)
        await self.session.flush()
        await self.session.refresh(item)
        return item

    async def update(self, item: ContentItem, data: dict) -> ContentItem:
        for key, value in data.items():
            setattr(item, key, value)
        await self.session.flush()
        await self.session.refresh(item)
        return item

    async def delete(self, item: ContentItem) -> None:
        await self.session.delete(item)
        await self.session.flush()
