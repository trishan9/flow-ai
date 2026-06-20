from __future__ import annotations

"""Cron scheduling for automations (APScheduler).

Any active automation containing a `schedule` node with `data.cron` (standard
5-field crontab, e.g. "*/15 * * * *") gets a real recurring job. Jobs are
(re)synced at startup and after every automation create/update/delete.
Each firing executes the workflow exactly like a webhook run - the trigger
payload notes it was fired by the schedule.
"""

import logging
import uuid
from datetime import datetime, timezone

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import select

log = logging.getLogger("flowai.scheduler")

scheduler = AsyncIOScheduler()


def _cron_of(automation) -> str | None:
    for node in automation.nodes or []:
        if node.get("type") == "schedule":
            cron = ((node.get("data") or {}).get("cron") or "").strip()
            return cron or None
    return None


async def _run_scheduled(automation_id: str) -> None:
    """Job body - fresh session per firing, runs as the automation's creator."""
    from app.core.database import AsyncSessionLocal
    from app.models.automation import Automation
    from app.repositories.automation import AutomationRepository
    from app.repositories.user import UserRepository
    from app.services.automation_runner import execute_automation

    async with AsyncSessionLocal() as db:
        automation = await db.get(Automation, uuid.UUID(automation_id))
        if automation is None or not automation.is_active:
            return
        actor = await UserRepository(db).get_by_id(automation.created_by) if automation.created_by else None
        if actor is None:
            log.warning("scheduled automation %s has no owner - skipped", automation_id)
            return
        payload = {"source": "schedule", "fired_at": datetime.now(timezone.utc).isoformat()}
        try:
            status, run_log = await execute_automation(db, automation, actor, payload)
            await AutomationRepository(db).create_run(
                automation_id=automation.id, status=status, log=run_log
            )
            await db.commit()
            log.info("scheduled automation %s ran: %s", automation.name, status)
        except Exception:  # noqa: BLE001 - a bad run must not kill the scheduler
            await db.rollback()
            log.exception("scheduled automation %s failed", automation_id)


async def sync_jobs() -> None:
    """Reconcile scheduler jobs with the automations table."""
    from app.core.database import AsyncSessionLocal
    from app.models.automation import Automation

    async with AsyncSessionLocal() as db:
        automations = (await db.execute(select(Automation))).scalars().all()

    wanted: dict[str, str] = {}
    for a in automations:
        cron = _cron_of(a)
        if a.is_active and cron:
            wanted[f"auto-{a.id}"] = cron

    for job in scheduler.get_jobs():
        if job.id.startswith("auto-") and job.id not in wanted:
            scheduler.remove_job(job.id)

    for job_id, cron in wanted.items():
        automation_id = job_id.removeprefix("auto-")
        try:
            scheduler.add_job(
                _run_scheduled, CronTrigger.from_crontab(cron),
                args=[automation_id], id=job_id, replace_existing=True,
                max_instances=1, coalesce=True,
            )
        except ValueError as exc:
            log.warning("invalid cron %r for automation %s: %s", cron, automation_id, exc)

    log.info("scheduler synced: %d cron job(s)", len([j for j in scheduler.get_jobs() if j.id.startswith('auto-')]))


def start() -> None:
    if not scheduler.running:
        scheduler.start()


def shutdown() -> None:
    if scheduler.running:
        scheduler.shutdown(wait=False)
