from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

# ---------------------------------------------------------------------------
# Platform stats (admin overview)
# ---------------------------------------------------------------------------


class DailyCount(BaseModel):
    date: str
    count: int


class DailyUsage(BaseModel):
    date: str
    credits: int
    requests: int


class AdminStats(BaseModel):
    users_total: int
    users_active: int
    users_verified: int
    users_new_7d: int
    sessions_active_24h: int
    workspaces_total: int
    plan_distribution: dict[str, int]
    projects_total: int
    tasks_total: int
    docs_total: int
    decisions_total: int
    messages_total: int
    meetings_total: int
    files_total: int
    files_bytes: int
    automations_total: int
    automations_active: int
    integrations_total: int
    ai_requests_30d: int
    ai_credits_30d: int
    ai_tokens_30d: int
    payments_paid: int
    revenue: dict[str, float]
    signups_daily: list[DailyCount]
    ai_daily: list[DailyUsage]


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------


class AdminUserRow(BaseModel):
    id: uuid.UUID
    email: str
    name: str | None
    avatar_url: str | None
    is_active: bool
    is_verified: bool
    is_superadmin: bool
    workspace_count: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AdminUserList(BaseModel):
    items: list[AdminUserRow]
    total: int
    page: int
    per_page: int


class AdminUserUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=255)
    is_active: bool | None = None
    is_verified: bool | None = None
    is_superadmin: bool | None = None


# ---------------------------------------------------------------------------
# Workspaces
# ---------------------------------------------------------------------------


class AdminWorkspaceRow(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    plan: str
    color: str
    icon: str
    icon_kind: str
    icon_name: str | None
    image_url: str | None
    owner_name: str | None
    owner_email: str | None
    member_count: int
    project_count: int
    created_at: datetime


class AdminWorkspaceList(BaseModel):
    items: list[AdminWorkspaceRow]
    total: int
    page: int
    per_page: int


class AdminWorkspaceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    plan: str | None = None


class AdminMemberRow(BaseModel):
    user_id: uuid.UUID
    email: str | None
    name: str | None
    avatar_url: str | None
    role: str
    joined_at: datetime


class AdminMemberUpdate(BaseModel):
    role: str = Field(pattern="^(admin|member|viewer)$")


class AdminWorkspaceProject(BaseModel):
    id: uuid.UUID
    name: str
    color: str
    task_count: int
    created_at: datetime


class AdminPaymentRow(BaseModel):
    id: uuid.UUID
    workspace_id: uuid.UUID
    workspace_name: str | None
    user_email: str | None
    provider: str
    plan: str
    amount: float
    currency: str
    status: str
    created_at: datetime


class AdminWorkspaceDetail(AdminWorkspaceRow):
    members: list[AdminMemberRow]
    projects: list[AdminWorkspaceProject]
    credits_30d: int
    tokens_30d: int
    payments: list[AdminPaymentRow]


# ---------------------------------------------------------------------------
# Projects / Documents
# ---------------------------------------------------------------------------


class AdminProjectRow(BaseModel):
    id: uuid.UUID
    name: str
    color: str
    workspace_id: uuid.UUID
    workspace_name: str
    task_count: int
    created_at: datetime


class AdminProjectList(BaseModel):
    items: list[AdminProjectRow]
    total: int
    page: int
    per_page: int


class AdminDocumentRow(BaseModel):
    id: uuid.UUID
    title: str
    icon: str | None
    workspace_id: uuid.UUID
    workspace_name: str
    author_name: str | None
    author_email: str | None
    updated_at: datetime


class AdminDocumentList(BaseModel):
    items: list[AdminDocumentRow]
    total: int
    page: int
    per_page: int


# ---------------------------------------------------------------------------
# Automations / Integrations
# ---------------------------------------------------------------------------


class AdminAutomationRow(BaseModel):
    id: uuid.UUID
    name: str
    workspace_id: uuid.UUID
    workspace_name: str
    is_active: bool
    runs_total: int
    runs_failed: int
    last_run_at: datetime | None
    created_at: datetime


class AdminAutomationUpdate(BaseModel):
    is_active: bool


class AdminIntegrationRow(BaseModel):
    id: uuid.UUID
    provider: str
    workspace_id: uuid.UUID
    workspace_name: str
    account_label: str | None
    connected_by_email: str | None
    created_at: datetime


class AdminIntegrationsResponse(BaseModel):
    providers: dict[str, int]
    items: list[AdminIntegrationRow]


# ---------------------------------------------------------------------------
# Billing
# ---------------------------------------------------------------------------


class AdminPlanRow(BaseModel):
    id: str
    name: str
    usd: int
    npr: int
    seats: int
    projects: int
    credits: int
    features: list[str]
    workspace_count: int
    revenue: dict[str, float]


class AdminBillingResponse(BaseModel):
    plans: list[AdminPlanRow]
    payments: list[AdminPaymentRow]
    payments_total: int


# ---------------------------------------------------------------------------
# Audit log
# ---------------------------------------------------------------------------


class AdminAuditRow(BaseModel):
    id: uuid.UUID
    verb: str
    object_type: str
    summary: str
    workspace_id: uuid.UUID
    workspace_name: str | None
    actor_name: str | None
    created_at: datetime


class AdminAuditList(BaseModel):
    items: list[AdminAuditRow]
    total: int
    page: int
    per_page: int


class AdminActionRow(BaseModel):
    id: uuid.UUID
    actor_email: str | None
    action: str
    target_type: str
    target_id: uuid.UUID | None
    summary: str
    meta: dict
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AdminActionList(BaseModel):
    items: list[AdminActionRow]
    total: int
    page: int
    per_page: int


# ---------------------------------------------------------------------------
# Automation templates
# ---------------------------------------------------------------------------


class AutomationTemplateRow(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    category: str
    is_active: bool
    position: int
    nodes: list
    edges: list
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AutomationTemplateCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=500)
    category: str = Field(default="General", max_length=40)
    is_active: bool = True
    position: int = 0
    nodes: list = Field(default_factory=list)
    edges: list = Field(default_factory=list)


class AutomationTemplateUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=500)
    category: str | None = Field(default=None, max_length=40)
    is_active: bool | None = None
    position: int | None = None
    nodes: list | None = None
    edges: list | None = None


# ---------------------------------------------------------------------------
# AI configuration / platform settings
# ---------------------------------------------------------------------------


class AdminAIFeatureUsage(BaseModel):
    feature: str
    credits: int
    requests: int
    tokens: int


class AdminAIConfig(BaseModel):
    enabled: bool
    provider: str
    model: str
    selectable_models: list[str]
    plan_credits: dict[str, int]
    usage_30d: list[AdminAIFeatureUsage]


class PlatformSettingsResponse(BaseModel):
    signups_enabled: bool
    maintenance_message: str
    default_plan: str


class PlatformSettingsUpdate(BaseModel):
    signups_enabled: bool | None = None
    maintenance_message: str | None = Field(default=None, max_length=300)
    default_plan: str | None = None
