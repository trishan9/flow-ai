from __future__ import annotations

import os

from app.core.config import settings

# E2B sandbox wrapper for AI Code - mirrors Kodr's src/inngest/utils.ts.
# A sandbox runs the prebuilt Next.js 15 + shadcn template with `next dev` on
# port 3000; the agent writes files into it and the preview iframe hot-reloads.

# 30 minutes, same as Kodr's SANDBOX_TIMEOUT_IN_MS.
SANDBOX_TIMEOUT_S = 60 * 30
PREVIEW_PORT = 3000


def sandbox_enabled() -> bool:
    return bool(settings.e2b_api_key)


def _ensure_key() -> None:
    """The SDK reads E2B_API_KEY from the environment."""
    if settings.e2b_api_key:
        os.environ["E2B_API_KEY"] = settings.e2b_api_key


async def create_sandbox() -> str:
    """Spin up a fresh sandbox from the configured template; returns its id."""
    from e2b import AsyncSandbox

    _ensure_key()
    sbx = await AsyncSandbox.create(settings.e2b_template, timeout=SANDBOX_TIMEOUT_S)
    return sbx.sandbox_id


async def get_sandbox(sandbox_id: str):
    """Reconnect to an existing sandbox and extend its lifetime."""
    from e2b import AsyncSandbox

    _ensure_key()
    sbx = await AsyncSandbox.connect(sandbox_id)
    try:
        await sbx.set_timeout(SANDBOX_TIMEOUT_S)
    except Exception:
        pass
    return sbx


async def sandbox_url(sandbox_id: str) -> str:
    sbx = await get_sandbox(sandbox_id)
    host = sbx.get_host(PREVIEW_PORT)
    return f"https://{host}"


# ── Tool primitives (used by the code agent) ─────────────────────────────────

async def run_command(sandbox_id: str, command: str) -> str:
    """`terminal` tool - run a shell command inside the sandbox."""
    stdout: list[str] = []
    stderr: list[str] = []
    try:
        sbx = await get_sandbox(sandbox_id)
        result = await sbx.commands.run(
            command,
            on_stdout=lambda d: stdout.append(d),
            on_stderr=lambda d: stderr.append(d),
            timeout=180,
        )
        return result.stdout or "".join(stdout) or "(no output)"
    except Exception as exc:  # noqa: BLE001
        return f"command failed: {exc}\nstdout: {''.join(stdout)}\nstderr: {''.join(stderr)}"


async def write_files(sandbox_id: str, files: list[dict]) -> dict[str, str]:
    """`createOrUpdateFiles` tool - returns {path: content} of what was written."""
    written: dict[str, str] = {}
    sbx = await get_sandbox(sandbox_id)
    for f in files:
        path = str(f.get("path") or "").lstrip("/")
        content = str(f.get("content") or "")
        if not path:
            continue
        await sbx.files.write(path, content)
        written[path] = content
    return written


# Directories that must never end up in an export.
_EXCLUDES = ("node_modules", ".next", ".git", "nextjs-app", ".turbo")
# Shell/home files that live in /home/user but aren't part of the project.
_SKIP_NAMES = (".bashrc", ".bash_logout", ".profile", ".npmrc", ".viminfo", ".wget-hsts")
_SKIP_DIRS = (".npm", ".cache", ".config", ".local")


async def snapshot_codebase(sandbox_id: str) -> dict[str, str]:
    """Tar the whole project (minus deps/build output), pull it down and return
    {relative_path: text}. Used for ZIP download and GitHub export."""
    import io
    import tarfile

    sbx = await get_sandbox(sandbox_id)
    excl = " ".join(f"--exclude='./{e}'" for e in _EXCLUDES)
    # Overlayfs leaves unreadable ".wh.*" whiteout entries in the image, which make
    # tar exit non-zero; skip them, tolerate unreadable files, and never fail hard.
    cmd = (
        "cd /home/user && rm -f /tmp/codebase.tar.gz && "
        f"tar -czf /tmp/codebase.tar.gz --ignore-failed-read --exclude='./.wh.*' {excl} . 2>/dev/null; "
        "test -s /tmp/codebase.tar.gz"
    )
    await sbx.commands.run(cmd, timeout=180)
    raw = await sbx.files.read("/tmp/codebase.tar.gz", format="bytes")

    out: dict[str, str] = {}
    with tarfile.open(fileobj=io.BytesIO(bytes(raw)), mode="r:gz") as tar:
        for member in tar.getmembers():
            if not member.isfile() or member.size > 400_000:
                continue
            # NB: removeprefix, not lstrip - lstrip("./") would eat the leading
            # dot of dotfiles and turn ".gitignore" into "gitignore".
            name = member.name.removeprefix("./")
            if not name or name.startswith(".wh.") or "/.wh." in name:
                continue
            if name in _SKIP_NAMES:
                continue
            if any(name == e or name.startswith(e + "/") for e in (*_EXCLUDES, *_SKIP_DIRS)):
                continue
            fh = tar.extractfile(member)
            if fh is None:
                continue
            try:
                out[name] = fh.read().decode("utf-8")
            except (UnicodeDecodeError, OSError):
                continue  # skip binaries
    return out


async def read_files(sandbox_id: str, paths: list[str]) -> list[dict]:
    """`readFiles` tool - reads absolute or relative paths from the sandbox."""
    sbx = await get_sandbox(sandbox_id)
    out: list[dict] = []
    for p in paths:
        try:
            content = await sbx.files.read(p)
            out.append({"path": p, "content": content})
        except Exception as exc:  # noqa: BLE001
            out.append({"path": p, "error": str(exc)})
    return out
