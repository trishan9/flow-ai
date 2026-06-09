from __future__ import annotations

import uuid

from pydantic import BaseModel, Field


class ChatMessage(BaseModel):
    role: str  # "user" | "assistant" | "system"
    content: str


class CodeChatRequest(BaseModel):
    messages: list[ChatMessage]
    file_content: str | None = None
    file_name: str | None = None
    workspace_id: uuid.UUID | None = None


class DocEditRequest(BaseModel):
    text: str = Field(min_length=1)
    instruction: str = Field(min_length=1)
    workspace_id: uuid.UUID | None = None


class ContentGenerateRequest(BaseModel):
    type: str = "blog_post"
    topic: str = Field(min_length=1)
    tone: str = "professional"
    length: str = "medium"
    keywords: list[str] = Field(default_factory=list)
    audience: str | None = None
    workspace_id: uuid.UUID | None = None


class DesignGenerateRequest(BaseModel):
    prompt: str = Field(min_length=1)
    style: str = "minimal"
    colors: list[str] = Field(default_factory=list)
    workspace_id: uuid.UUID | None = None


class BriefingItem(BaseModel):
    icon: str
    color: str
    text: str
    actions: list[str] = Field(default_factory=list)


class BriefingResponse(BaseModel):
    headline: str
    subtitle: str
    items: list[BriefingItem]
    events_scanned: int
    model: str = "gemini-2.0-flash"
    # Real Gemini/OpenAI token count and wall-clock generation time for this
    # briefing (0 when AI is disabled and the deterministic fallback is served).
    tokens: int = 0
    processing_ms: int = 0
    ai: bool = False
