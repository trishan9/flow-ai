from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel


class CreditSlice(BaseModel):
    feature: str
    credits: int


class VelocityPoint(BaseModel):
    label: str
    planned: int  # tasks created that week
    shipped: int  # tasks completed that week


class WeeklyCredit(BaseModel):
    label: str            # day initial (M, T, …)
    by_feature: dict      # {feature: credits}
    total: int


class ProjectPulse(BaseModel):
    id: str
    name: str
    color: str
    todo: int
    in_progress: int
    in_review: int
    done: int
    total: int
    health: int  # 0-100


class TeamWorkload(BaseModel):
    user_id: str
    name: str | None = None
    email: str | None = None
    avatar_url: str | None = None
    role: str
    open_tasks: int
    online: bool = False


class DecisionItem(BaseModel):
    id: str
    code: str
    title: str
    owner: str | None = None
    category: str
    when: datetime


class DocItem(BaseModel):
    id: str
    title: str
    icon: str | None = None
    author: str | None = None
    when: datetime


class ActivityItem(BaseModel):
    verb: str
    summary: str
    actor: str | None = None
    when: datetime


class DashboardOverview(BaseModel):
    # headline stats
    tasks_in_flight: int
    tasks_in_flight_spark: list[int]
    tasks_completed: int
    prs_awaiting: int
    decisions_count: int
    upcoming_meetings: int
    members_count: int
    projects_count: int
    docs_count: int
    online_count: int
    # credits
    credits_total: int
    credits_used: int
    credits_by_feature: list[CreditSlice]
    my_credits_used: int
    my_credits_by_feature: list[CreditSlice]
    weekly_credits: list[WeeklyCredit]
    # analytics
    velocity: list[VelocityPoint]
    projects: list[ProjectPulse]
    team: list[TeamWorkload]
    recent_decisions: list[DecisionItem]
    recent_docs: list[DocItem]
    activity: list[ActivityItem]
    server_time: datetime


class DayItem(BaseModel):
    time: str            # "09:30" in the user's timezone, or "" if unscheduled
    title: str
    project: str | None = None
    priority: str | None = None   # high | med | low | ""
    meeting: bool = False
    attendees: int = 0
    task_id: str | None = None
    done: bool = False


class MyDayResponse(BaseModel):
    date_label: str           # "Wed, May 20" in the user's timezone
    timezone: str
    summary: str
    items: list[DayItem]
    ai: bool = False          # whether Gemini planned it


class DashboardSummary(BaseModel):
    tasks_total: int
    tasks_completed: int
    tasks_in_progress: int
    tasks_overdue: int
    members_count: int
    projects_count: int
    documents_count: int
    decisions_count: int
    upcoming_meetings: int


class SearchHit(BaseModel):
    type: str  # task | doc | decision | message | member
    id: str
    title: str
    subtitle: str | None = None


class SearchResponse(BaseModel):
    query: str
    hits: list[SearchHit]
