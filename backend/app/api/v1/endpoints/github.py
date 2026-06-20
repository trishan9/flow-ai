from __future__ import annotations

import uuid

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError
from app.models.user import User
from app.repositories.user import UserRepository
from app.services.github import GitHubClient, GitHubError

router = APIRouter(tags=["github"])


async def _client(user: User, db) -> GitHubClient:
    repo = UserRepository(db)
    account = await repo.get_oauth_account_by_user(user.id, "github")
    if account is None or not account.access_token:
        raise AppError("GitHub is not connected.", 409)
    return GitHubClient(account.access_token)


def _require_repo(repo: str) -> str:
    if "/" not in repo or repo.count("/") != 1 or not all(repo.split("/")):
        raise AppError("Invalid repository - expected 'owner/name'.", 422)
    return repo


@router.get("/status")
async def github_status(current_user: CurrentUser, db: DbDep) -> dict:
    user: User = current_user  # type: ignore[assignment]
    repo = UserRepository(db)
    account = await repo.get_oauth_account_by_user(user.id, "github")
    if account is None or not account.access_token:
        return {"connected": False}
    try:
        gh = GitHubClient(account.access_token)
        u = await gh.get_user()
    except GitHubError as e:
        # Token present but invalid/insufficient scope → treat as needs-reconnect.
        return {"connected": False, "error": e.message}
    return {
        "connected": True,
        "login": u.get("login"),
        "name": u.get("name"),
        "avatar_url": u.get("avatar_url"),
        "html_url": u.get("html_url"),
        "account_label": account.account_label or u.get("login"),
    }


@router.delete("/connection", status_code=204)
async def github_disconnect(current_user: CurrentUser, db: DbDep) -> None:
    """Remove the stored GitHub token (repo access is revoked app-side instantly)."""
    user: User = current_user  # type: ignore[assignment]
    account = await UserRepository(db).get_oauth_account_by_user(user.id, "github")
    if account is None:
        raise AppError("GitHub is not connected.", 409)
    await db.delete(account)


@router.get("/repos")
async def github_repos(current_user: CurrentUser, db: DbDep) -> list[dict]:
    gh = await _client(current_user, db)  # type: ignore[arg-type]
    try:
        return await gh.list_repos()
    except GitHubError as e:
        raise AppError(e.message, e.status)


@router.get("/pulls")
async def github_pulls(current_user: CurrentUser, db: DbDep, repo: str = Query(...)) -> list[dict]:
    gh = await _client(current_user, db)  # type: ignore[arg-type]
    try:
        return await gh.list_pull_requests(_require_repo(repo))
    except GitHubError as e:
        raise AppError(e.message, e.status)


@router.get("/issues")
async def github_issues(current_user: CurrentUser, db: DbDep, repo: str = Query(...)) -> list[dict]:
    gh = await _client(current_user, db)  # type: ignore[arg-type]
    try:
        return await gh.list_issues(_require_repo(repo))
    except GitHubError as e:
        raise AppError(e.message, e.status)


@router.get("/branches")
async def github_branches(current_user: CurrentUser, db: DbDep, repo: str = Query(...)) -> list[dict]:
    gh = await _client(current_user, db)  # type: ignore[arg-type]
    try:
        return await gh.list_branches(_require_repo(repo))
    except GitHubError as e:
        raise AppError(e.message, e.status)


# ── AI code review ───────────────────────────────────────────────────────────


class ReviewIssue(BaseModel):
    # critical | warning | suggestion | praise (GitHub-style review severities)
    severity: str
    file: str | None = None
    line: int | None = None
    title: str
    detail: str
    suggestion: str | None = None   # optional code/fix snippet


class ReviewFile(BaseModel):
    path: str
    status: str                      # added | modified | removed | renamed
    additions: int
    deletions: int
    patch: str | None = None         # unified diff so the UI can render it


class SecurityFinding(BaseModel):
    # critical | high | medium | low | info
    severity: str
    # e.g. injection | secrets | auth | crypto | deps | data-exposure | dos | other
    category: str
    title: str
    detail: str
    file: str | None = None
    line: int | None = None


class ReviewResponse(BaseModel):
    summary: str
    risk: str                        # low | medium | high
    risk_reason: str
    score: int                       # 0-100 AI review score
    issues: list[ReviewIssue]
    improvements: list[str]
    recommendation: str              # Approve | Approve with nits | Request changes | Needs discussion
    security: list[SecurityFinding] = []
    security_score: int = 100        # 0-100 (100 = no findings)
    files: list[ReviewFile]
    files_reviewed: int
    additions: int
    deletions: int
    ai: bool = False
    tokens: int = 0


# Map whatever severity the model returns onto the 4 GitHub-style buckets.
_SEVERITY_MAP = {
    "high": "critical", "critical": "critical", "error": "critical", "blocker": "critical",
    "medium": "warning", "warning": "warning", "warn": "warning",
    "low": "suggestion", "suggestion": "suggestion", "info": "suggestion", "nit": "suggestion",
    "praise": "praise", "positive": "praise", "good": "praise",
}


def _norm_severity(s: object) -> str:
    return _SEVERITY_MAP.get(str(s).lower().strip(), "suggestion")


def _score_from(issues: list[ReviewIssue], risk: str) -> int:
    """Heuristic 0-100 score from issue severities + risk (used when the model
    doesn't return one)."""
    penalty = sum({"critical": 22, "warning": 9, "suggestion": 3}.get(i.severity, 0) for i in issues)
    penalty += {"high": 14, "medium": 6}.get(risk, 0)
    praise = sum(1 for i in issues if i.severity == "praise")
    return max(30, min(99, 96 - penalty + praise * 2))


# Cap the diff we feed the model so a huge PR can't blow the context/cost budget.
_MAX_DIFF_CHARS = 24000


def _build_diff_text(files: list[dict]) -> tuple[str, int]:
    parts: list[str] = []
    used = 0
    for f in files:
        patch = f.get("patch")
        header = f"### {f['filename']} ({f['status']}, +{f['additions']}/-{f['deletions']})\n"
        if not patch:
            parts.append(header + "(binary or no textual diff)\n")
            continue
        chunk = header + patch + "\n"
        if used + len(chunk) > _MAX_DIFF_CHARS:
            parts.append(header + "(diff truncated - file too large to include)\n")
            continue
        parts.append(chunk)
        used += len(chunk)
    return "\n".join(parts), used


@router.get("/pulls/{number}/review", response_model=ReviewResponse)
async def github_pr_review(
    number: int,
    current_user: CurrentUser,
    db: DbDep,
    repo: str = Query(...),
    workspace_id: uuid.UUID = Query(...),
) -> ReviewResponse:
    """Fetch a PR's diff and generate a structured AI code review - summary,
    detected issues, suggested improvements, risk analysis, and a recommendation.
    Metered against the workspace's AI credits like every other AI feature."""
    from app.api.v1.endpoints.ai import _flush_tokens, _meter
    from app.services.ai.gemini import ai_enabled, ai_tokens_used, generate_json

    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    repo = _require_repo(repo)

    gh = await _client(user, db)  # type: ignore[arg-type]
    try:
        pr = await gh.get_pull_request(repo, number)
        files = await gh.list_pull_request_files(repo, number)
    except GitHubError as e:
        raise AppError(e.message, e.status)

    diff_text, _ = _build_diff_text(files)
    file_rows = [
        ReviewFile(
            path=f["filename"], status=f.get("status") or "modified",
            additions=f.get("additions", 0), deletions=f.get("deletions", 0),
            patch=f.get("patch"),
        )
        for f in files
    ]

    # Deterministic fallback when AI is disabled or the call fails: still useful.
    fallback = ReviewResponse(
        summary=(pr.get("body") or f"PR #{number} changes {pr['changed_files']} file(s).")[:400],
        risk="medium" if (pr["additions"] + pr["deletions"]) > 400 else "low",
        risk_reason=f"{pr['additions']} additions / {pr['deletions']} deletions across {pr['changed_files']} files.",
        score=75 if (pr["additions"] + pr["deletions"]) <= 400 else 60,
        issues=[],
        improvements=[],
        recommendation="Manual review recommended - AI review is unavailable.",
        files=file_rows, files_reviewed=len(files), additions=pr["additions"], deletions=pr["deletions"],
    )
    if not ai_enabled() or not diff_text.strip():
        return fallback

    model = await _meter(db, user, workspace_id, "ai_code")
    prompt = (
        "You are a senior software engineer performing a thorough GitHub code review. "
        "Given a pull request title, description and unified diff, respond with ONLY a "
        "JSON object with keys:\n"
        '"summary" (2-4 sentence plain-English overview of what the PR does and its overall quality),\n'
        '"risk" (one of low/medium/high), "risk_reason" (one sentence),\n'
        '"score" (integer 0-100 - overall review score; 85+ looks good, 65-84 needs work, <65 issues found),\n'
        '"issues" (array of line-level review comments, each {"severity": one of '
        'critical|warning|suggestion|praise, "file": exact file path from the diff, '
        '"line": integer line number if identifiable else null, "title": short headline, '
        '"detail": 1-2 sentence explanation, "suggestion": optional corrected code snippet or null}),\n'
        '"improvements" (array of short actionable suggestion strings),\n'
        '"recommendation" (one of "Approve", "Approve with nits", "Request changes", "Needs discussion"),\n'
        '"security" (array of security findings, each {"severity": one of '
        'critical|high|medium|low|info, "category": one of injection|secrets|auth|crypto|'
        'deps|data-exposure|dos|other, "file": exact path, "line": integer or null, '
        '"title": short headline, "detail": what the risk is and how to fix it}) - '
        "empty array if you find no security concerns.\n"
        "Give specific, actionable, line-referenced feedback on correctness, security, edge cases, "
        "performance and maintainability. Include at least one 'praise' comment when the code is good. "
        "For security, look hard for injection, hardcoded secrets/tokens, missing authz, weak crypto, "
        "unsafe deserialization, path traversal, and sensitive data exposure. Reference real files/lines.\n\n"
        f"PR TITLE: {pr['title']}\n"
        f"DESCRIPTION: {(pr.get('body') or '(none)')[:1000]}\n\n"
        f"DIFF:\n{diff_text}"
    )
    try:
        data = await generate_json(prompt, model=model)
        await _flush_tokens(db)
        issues: list[ReviewIssue] = []
        for i in data.get("issues", [])[:16]:
            if not isinstance(i, dict) or not i.get("title"):
                continue
            line = i.get("line")
            issues.append(ReviewIssue(
                severity=_norm_severity(i.get("severity")),
                file=(str(i["file"]) if i.get("file") else None),
                line=(int(line) if isinstance(line, (int, float, str)) and str(line).isdigit() else None),
                title=str(i["title"])[:160],
                detail=str(i.get("detail") or "")[:600],
                suggestion=(str(i["suggestion"])[:1200] if i.get("suggestion") else None),
            ))
        risk = str(data.get("risk") or fallback.risk).lower()
        raw_score = data.get("score")
        score = int(raw_score) if isinstance(raw_score, (int, float)) and 0 <= raw_score <= 100 else _score_from(issues, risk)

        security: list[SecurityFinding] = []
        for s in data.get("security", [])[:16]:
            if not isinstance(s, dict) or not s.get("title"):
                continue
            sline = s.get("line")
            security.append(SecurityFinding(
                severity=str(s.get("severity") or "info").lower().strip(),
                category=str(s.get("category") or "other").lower().strip(),
                title=str(s["title"])[:160],
                detail=str(s.get("detail") or "")[:600],
                file=(str(s["file"]) if s.get("file") else None),
                line=(int(sline) if isinstance(sline, (int, float, str)) and str(sline).isdigit() else None),
            ))
        sec_penalty = sum({"critical": 40, "high": 22, "medium": 10, "low": 4}.get(f.severity, 1) for f in security)
        security_score = max(0, 100 - sec_penalty)

        return ReviewResponse(
            summary=str(data.get("summary") or fallback.summary)[:800],
            risk=risk,
            risk_reason=str(data.get("risk_reason") or fallback.risk_reason)[:300],
            score=score,
            issues=issues,
            improvements=[str(x)[:300] for x in data.get("improvements", []) if x][:12],
            recommendation=str(data.get("recommendation") or "Needs discussion")[:60],
            security=security, security_score=security_score,
            files=file_rows, files_reviewed=len(files), additions=pr["additions"], deletions=pr["deletions"],
            ai=True, tokens=ai_tokens_used.get(),
        )
    except Exception:
        return fallback


# ── Raw PR files (no AI) ─────────────────────────────────────────────────────


class PrFile(BaseModel):
    filename: str
    status: str
    additions: int
    deletions: int
    patch: str | None = None


class PrFilesResponse(BaseModel):
    files: list[PrFile]
    additions: int
    deletions: int
    changed_files: int


@router.get("/pulls/{number}/files", response_model=PrFilesResponse)
async def github_pr_files(
    number: int, current_user: CurrentUser, db: DbDep, repo: str = Query(...)
) -> PrFilesResponse:
    """The PR's changed files + unified diffs, WITHOUT any AI. Lets the UI show
    the real GitHub-style file changes immediately."""
    user: User = current_user  # type: ignore[assignment]
    repo = _require_repo(repo)
    gh = await _client(user, db)  # type: ignore[arg-type]
    try:
        files = await gh.list_pull_request_files(repo, number)
    except GitHubError as e:
        raise AppError(e.message, e.status)
    rows = [
        PrFile(
            filename=f["filename"], status=f.get("status") or "modified",
            additions=f.get("additions", 0), deletions=f.get("deletions", 0), patch=f.get("patch"),
        )
        for f in files
    ]
    return PrFilesResponse(
        files=rows,
        additions=sum(r.additions for r in rows),
        deletions=sum(r.deletions for r in rows),
        changed_files=len(rows),
    )


# ── AI repo summary ──────────────────────────────────────────────────────────


class RepoSummaryResponse(BaseModel):
    summary: str
    stack: list[str]
    highlights: list[str]
    health: str          # one line on activity/maintenance
    stars: int
    forks: int
    open_issues: int
    language: str | None
    languages: dict
    license: str | None
    topics: list[str]
    ai: bool = False
    tokens: int = 0


@router.get("/repo-summary", response_model=RepoSummaryResponse)
async def github_repo_summary(
    current_user: CurrentUser, db: DbDep,
    repo: str = Query(...), workspace_id: uuid.UUID = Query(...),
) -> RepoSummaryResponse:
    """An AI overview of a repository (what it does, stack, health) from its
    README + languages + metadata. Metered as ai_code."""
    from app.api.v1.endpoints.ai import _flush_tokens, _meter
    from app.services.ai.gemini import ai_enabled, ai_tokens_used, generate_json

    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    repo = _require_repo(repo)
    gh = await _client(user, db)  # type: ignore[arg-type]
    try:
        meta = await gh.get_repo(repo)
        languages = await gh.get_languages(repo)
        readme = await gh.get_readme(repo)
    except GitHubError as e:
        raise AppError(e.message, e.status)

    langs = list(languages.keys())[:8]
    base = RepoSummaryResponse(
        summary=meta.get("description") or f"{repo} - no description provided.",
        stack=langs, highlights=[], health="",
        stars=meta.get("stars", 0), forks=meta.get("forks", 0),
        open_issues=meta.get("open_issues", 0), language=meta.get("language"),
        languages=languages, license=meta.get("license"), topics=meta.get("topics", []),
    )
    if not ai_enabled():
        return base

    model = await _meter(db, user, workspace_id, "ai_code")
    prompt = (
        "You are a staff engineer summarizing a GitHub repository for a teammate. "
        "Return ONLY a JSON object with keys: "
        '"summary" (3-4 sentences: what the project does, who it is for, and its overall quality), '
        '"stack" (array of key languages/frameworks/tools inferred), '
        '"highlights" (array of 2-4 notable things - architecture, notable deps, testing, CI), '
        '"health" (one sentence on how actively maintained it looks).\n\n'
        f"REPO: {repo}\n"
        f"DESCRIPTION: {meta.get('description') or '(none)'}\n"
        f"PRIMARY LANGUAGE: {meta.get('language')}\n"
        f"LANGUAGES: {', '.join(langs) or '(unknown)'}\n"
        f"TOPICS: {', '.join(meta.get('topics', [])) or '(none)'}\n"
        f"STARS: {meta.get('stars')} FORKS: {meta.get('forks')} OPEN ISSUES: {meta.get('open_issues')}\n"
        f"LAST PUSH: {meta.get('pushed_at')}\n\n"
        f"README (truncated):\n{readme[:6000]}"
    )
    try:
        data = await generate_json(prompt, model=model)
        await _flush_tokens(db)
        return RepoSummaryResponse(
            summary=str(data.get("summary") or base.summary)[:900],
            stack=[str(x)[:40] for x in (data.get("stack") or langs) if x][:10],
            highlights=[str(x)[:200] for x in data.get("highlights", []) if x][:5],
            health=str(data.get("health") or "")[:200],
            stars=base.stars, forks=base.forks, open_issues=base.open_issues,
            language=base.language, languages=languages, license=base.license,
            topics=base.topics, ai=True, tokens=ai_tokens_used.get(),
        )
    except Exception:
        return base
