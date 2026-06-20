from __future__ import annotations

"""Token-authenticated integrations: Linear, Jira, Figma, Slack.

Each provider exposes three real operations against its live API:
  validate(token, extra) -> account label   (called at connect time)
  list_items(conn)       -> normalized rows (issues / files / channels)
  plus provider-specific writes (create issue, post message).

Errors surface as IntegrationError with the upstream status so the UI can
distinguish a revoked token (401) from a permission problem (403).
"""

from typing import Any

import httpx

TIMEOUT = 20


class IntegrationError(Exception):
    def __init__(self, message: str, status: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status = status


def _err(provider: str, resp: httpx.Response) -> IntegrationError:
    if resp.status_code in (401, 403):
        return IntegrationError(f"{provider} rejected the token - reconnect with a valid one.", 401)
    return IntegrationError(f"{provider} API error ({resp.status_code}).", 502)


# ── Linear (GraphQL, personal API key) ───────────────────────────────────────

LINEAR_URL = "https://api.linear.app/graphql"


async def _linear_gql(token: str, query: str, variables: dict | None = None) -> dict:
    async with httpx.AsyncClient(timeout=TIMEOUT) as c:
        resp = await c.post(LINEAR_URL, json={"query": query, "variables": variables or {}},
                            headers={"Authorization": token, "Content-Type": "application/json"})
    if resp.status_code >= 400:
        raise _err("Linear", resp)
    data = resp.json()
    if data.get("errors"):
        msg = (data["errors"][0] or {}).get("message", "Linear query failed")
        raise IntegrationError(f"Linear: {msg}", 401 if "auth" in msg.lower() else 502)
    return data["data"]


async def linear_validate(token: str, extra: dict | None) -> str:
    data = await _linear_gql(token, "query { viewer { name email } }")
    v = data.get("viewer") or {}
    return v.get("name") or v.get("email") or "Linear account"


async def linear_list(token: str, extra: dict | None) -> list[dict]:
    data = await _linear_gql(token, """
      query { issues(first: 25, orderBy: updatedAt) { nodes {
        identifier title description url state { name } priorityLabel assignee { name } updatedAt
      } } }""")
    return [
        {
            "id": n["identifier"], "title": f"{n['identifier']} · {n['title']}",
            "subtitle": f"{(n.get('state') or {}).get('name', '')} · {n.get('priorityLabel', '')}"
                        + (f" · {n['assignee']['name']}" if n.get("assignee") else ""),
            "url": n.get("url"), "raw_title": n["title"], "description": n.get("description"),
        }
        for n in (data.get("issues") or {}).get("nodes", [])
    ]


async def linear_create_issue(token: str, extra: dict | None, title: str, description: str | None) -> dict:
    data = await _linear_gql(token, """
      query { teams(first: 1) { nodes { id } } }""")
    teams = (data.get("teams") or {}).get("nodes", [])
    if not teams:
        raise IntegrationError("Linear: no team found for this account.", 422)
    created = await _linear_gql(token, """
      mutation($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { identifier url } } }""",
      {"input": {"teamId": teams[0]["id"], "title": title, "description": description or ""}})
    issue = ((created.get("issueCreate") or {}).get("issue")) or {}
    return {"id": issue.get("identifier"), "url": issue.get("url")}


# ── Jira (REST, email + API token + site) ────────────────────────────────────

def _jira_base(extra: dict | None) -> tuple[str, tuple[str, str]]:
    site = ((extra or {}).get("site") or "").strip().rstrip("/")
    email = ((extra or {}).get("email") or "").strip()
    if not site.startswith("https://") or not email:
        raise IntegrationError("Jira needs your site URL (https://you.atlassian.net) and account email.", 422)
    return site, (email, "")


async def _jira_get(token: str, extra: dict | None, path: str, params: dict | None = None) -> Any:
    site, (email, _) = _jira_base(extra)
    async with httpx.AsyncClient(timeout=TIMEOUT, auth=(email, token)) as c:
        resp = await c.get(f"{site}{path}", params=params, headers={"Accept": "application/json"})
    if resp.status_code >= 400:
        raise _err("Jira", resp)
    return resp.json()


async def jira_validate(token: str, extra: dict | None) -> str:
    me = await _jira_get(token, extra, "/rest/api/3/myself")
    return me.get("displayName") or me.get("emailAddress") or "Jira account"


async def jira_list(token: str, extra: dict | None) -> list[dict]:
    site, _ = _jira_base(extra)
    data = await _jira_get(token, extra, "/rest/api/3/search/jql", {
        "jql": "order by updated desc", "maxResults": 25, "fields": "summary,status,assignee,priority",
    })
    return [
        {
            "id": i["key"], "title": f"{i['key']} · {i['fields'].get('summary', '')}",
            "subtitle": ((i["fields"].get("status") or {}).get("name", ""))
                        + (f" · {(i['fields'].get('assignee') or {}).get('displayName')}" if i["fields"].get("assignee") else ""),
            "url": f"{site}/browse/{i['key']}", "raw_title": i["fields"].get("summary", ""), "description": None,
        }
        for i in data.get("issues", [])
    ]


# ── Figma (REST, personal access token) ──────────────────────────────────────

FIGMA_API = "https://api.figma.com"


async def _figma_get(token: str, path: str) -> dict:
    async with httpx.AsyncClient(timeout=TIMEOUT) as c:
        resp = await c.get(f"{FIGMA_API}{path}", headers={"X-Figma-Token": token})
    if resp.status_code >= 400:
        raise _err("Figma", resp)
    return resp.json()


async def figma_validate(token: str, extra: dict | None) -> str:
    me = await _figma_get(token, "/v1/me")
    return me.get("handle") or me.get("email") or "Figma account"


def _figma_key_from_url(url: str) -> str:
    # https://www.figma.com/design/<key>/<name>… or /file/<key>/…
    for marker in ("/design/", "/file/", "/board/", "/proto/"):
        if marker in url:
            rest = url.split(marker, 1)[1]
            return rest.split("/", 1)[0].split("?", 1)[0]
    raise IntegrationError("That doesn't look like a Figma file URL.", 422)


async def figma_file_meta(token: str, url: str) -> dict:
    key = _figma_key_from_url(url)
    data = await _figma_get(token, f"/v1/files/{key}?depth=1")
    return {
        "id": key, "title": data.get("name", "Untitled design"),
        "subtitle": f"last modified {str(data.get('lastModified', ''))[:10]}",
        "url": f"https://www.figma.com/design/{key}", "thumbnail": data.get("thumbnailUrl"),
    }


# ── Slack (Web API, bot token) ───────────────────────────────────────────────

SLACK_API = "https://slack.com/api"


async def _slack_call(token: str, method: str, payload: dict | None = None) -> dict:
    async with httpx.AsyncClient(timeout=TIMEOUT) as c:
        resp = await c.post(f"{SLACK_API}/{method}", json=payload or {},
                            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    if resp.status_code >= 400:
        raise _err("Slack", resp)
    data = resp.json()
    if not data.get("ok"):
        err = data.get("error", "unknown_error")
        status = 401 if err in ("invalid_auth", "not_authed", "token_revoked", "account_inactive") else 502
        raise IntegrationError(f"Slack: {err.replace('_', ' ')}.", status)
    return data


async def slack_validate(token: str, extra: dict | None) -> str:
    # Two connection styles: an incoming-webhook URL (posts a visible test
    # message to prove it works) or a bot token (verified via auth.test).
    if token.startswith("https://hooks.slack.com/"):
        async with httpx.AsyncClient(timeout=TIMEOUT) as c:
            resp = await c.post(token, json={"text": "✅ FlowAI connected - automations can now post here."})
        if resp.status_code >= 400:
            raise IntegrationError("Slack webhook rejected the test message - check the URL.", 401)
        return "Incoming webhook"
    data = await _slack_call(token, "auth.test")
    return f"{data.get('team', 'Slack')} · {data.get('user', 'bot')}"


async def slack_list_channels(token: str, extra: dict | None) -> list[dict]:
    data = await _slack_call(token, "conversations.list", {"types": "public_channel", "limit": 50, "exclude_archived": True})
    return [
        {"id": ch["id"], "title": f"#{ch['name']}", "subtitle": f"{ch.get('num_members', 0)} members", "url": None}
        for ch in data.get("channels", [])
    ]


async def slack_post(token: str, channel: str, text: str) -> None:
    await _slack_call(token, "chat.postMessage", {"channel": channel, "text": text})


# ── Discord (incoming webhook URL) ───────────────────────────────────────────

async def discord_validate(token: str, extra: dict | None) -> str:
    if not token.startswith("https://discord.com/api/webhooks/"):
        raise IntegrationError("Paste a Discord webhook URL (Server Settings → Integrations → Webhooks).", 422)
    # Discord webhooks answer GET with their metadata - a real liveness check.
    async with httpx.AsyncClient(timeout=TIMEOUT) as c:
        resp = await c.get(token)
    if resp.status_code >= 400:
        raise IntegrationError("Discord rejected that webhook URL - it may have been deleted.", 401)
    data = resp.json()
    return f"#{data.get('name', 'webhook')}"


# ── Registry ─────────────────────────────────────────────────────────────────

# ── Notion (internal integration token) ──────────────────────────────────────

NOTION_API = "https://api.notion.com/v1"
NOTION_VERSION = "2022-06-28"


def _notion_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}", "Notion-Version": NOTION_VERSION}


async def notion_validate(token: str, extra: dict | None) -> str:
    """Confirms the integration token and returns a human label for the UI."""
    async with httpx.AsyncClient(timeout=TIMEOUT) as c:
        resp = await c.get(f"{NOTION_API}/users/me", headers=_notion_headers(token))
    if resp.status_code >= 400:
        raise _err("Notion", resp)
    me = resp.json()
    bot = me.get("bot") or {}
    workspace = bot.get("workspace_name")
    return workspace or me.get("name") or "Notion workspace"


async def notion_list(token: str, extra: dict | None) -> list[dict]:
    """Databases and pages the integration has been shared with."""
    async with httpx.AsyncClient(timeout=TIMEOUT) as c:
        resp = await c.post(
            f"{NOTION_API}/search",
            headers={**_notion_headers(token), "Content-Type": "application/json"},
            json={"page_size": 25, "sort": {"direction": "descending", "timestamp": "last_edited_time"}},
        )
    if resp.status_code >= 400:
        raise _err("Notion", resp)

    items: list[dict] = []
    for row in resp.json().get("results", []):
        obj = row.get("object")
        # Titles live in different places for databases vs pages.
        title = ""
        if obj == "database":
            title = "".join(t.get("plain_text", "") for t in (row.get("title") or []))
        else:
            for prop in (row.get("properties") or {}).values():
                if prop.get("type") == "title":
                    title = "".join(t.get("plain_text", "") for t in (prop.get("title") or []))
                    break
        items.append({
            "id": row.get("id"),
            "title": title or "Untitled",
            "subtitle": "Database" if obj == "database" else "Page",
            "url": row.get("url"),
        })
    return items


VALIDATORS = {
    "linear": linear_validate, "jira": jira_validate, "figma": figma_validate,
    "slack": slack_validate, "discord": discord_validate, "notion": notion_validate,
}
LISTERS = {
    "linear": linear_list, "jira": jira_list, "slack": slack_list_channels,
    "notion": notion_list,
}
PROVIDERS = ("linear", "jira", "figma", "slack", "discord", "notion")
