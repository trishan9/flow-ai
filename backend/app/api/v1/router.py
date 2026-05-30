from fastapi import APIRouter

from app.api.v1.endpoints import (
    roles,
    crm,
    invoices,
    timesheet,
    email,
    calendar,
    activity,
    admin,
    admin_reports,
    ai,
    aicode,
    analytics,
    auth,
    automations,
    billing,
    chat,
    dashboard,
    decisions,
    people,
    design,
    docs,
    files,
    gdrive,
    github,
    health,
    integrations,
    meetings,
    notifications,
    oauth,
    platform,
    projects,
    tasks,
    uploads,
    workspaces,
)

router = APIRouter(prefix="/v1")

router.include_router(health.router, prefix="/health", tags=["health"])
router.include_router(auth.router, prefix="/auth")
router.include_router(oauth.router, prefix="/oauth")
router.include_router(workspaces.router, prefix="/workspaces")
router.include_router(projects.router, prefix="/projects")
router.include_router(tasks.router, prefix="/tasks")
router.include_router(chat.router, prefix="/chat")
router.include_router(docs.router, prefix="/docs")
router.include_router(decisions.router, prefix="/decisions")
router.include_router(people.router, prefix="/users")
router.include_router(design.router, prefix="/design")
router.include_router(meetings.router, prefix="/meetings")
router.include_router(automations.router, prefix="/automations")
router.include_router(notifications.router, prefix="/notifications")
router.include_router(github.router, prefix="/github")
router.include_router(gdrive.router, prefix="/gdrive")
router.include_router(integrations.router, prefix="/integrations")
router.include_router(billing.router, prefix="/billing")
router.include_router(roles.router, prefix="/roles")
router.include_router(crm.router, prefix="/crm")
router.include_router(invoices.router, prefix="/invoices")
router.include_router(timesheet.router, prefix="/timesheet")
router.include_router(email.router, prefix="/email")
router.include_router(calendar.router, prefix="/calendar")
router.include_router(activity.router, prefix="/activity")
router.include_router(ai.router, prefix="/ai")
router.include_router(aicode.router, prefix="/aicode")
router.include_router(uploads.router, prefix="/uploads")
router.include_router(files.router, prefix="/files")
router.include_router(analytics.router, prefix="/analytics")
router.include_router(admin.router, prefix="/admin")
router.include_router(admin_reports.router, prefix="/admin/reports")
router.include_router(platform.router, prefix="/platform")
router.include_router(dashboard.router)
