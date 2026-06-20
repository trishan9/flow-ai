from __future__ import annotations

import httpx

GITHUB_API = "https://api.github.com"


class GitHubError(Exception):
    """Raised when a GitHub API call fails (auth, scope, rate limit, etc.)."""

    def __init__(self, message: str, status: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status = status


class GitHubClient:
    """Thin async wrapper over the GitHub REST API, authenticated with a user's
    stored OAuth token."""

    def __init__(self, token: str) -> None:
        self._headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        }

    async def _get(self, path: str, params: dict | None = None) -> object:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(f"{GITHUB_API}{path}", headers=self._headers, params=params)
        if resp.status_code == 401:
            raise GitHubError("GitHub access expired - please reconnect.", status=401)
        if resp.status_code == 403:
            raise GitHubError("GitHub access is missing the required scope or is rate-limited.", status=403)
        if resp.status_code >= 400:
            raise GitHubError(f"GitHub API error ({resp.status_code}).", status=502)
        return resp.json()

    async def _post(self, path: str, payload: dict) -> object:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(f"{GITHUB_API}{path}", headers=self._headers, json=payload)
        if resp.status_code == 401:
            raise GitHubError("GitHub access expired - please reconnect.", status=401)
        if resp.status_code == 403:
            raise GitHubError("GitHub access is missing the required scope or is rate-limited.", status=403)
        if resp.status_code == 404:
            raise GitHubError("Repository not found (check owner/name and access).", status=404)
        if resp.status_code >= 400:
            raise GitHubError(f"GitHub API error ({resp.status_code}).", status=502)
        return resp.json()

    async def _patch(self, path: str, payload: dict) -> object:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.patch(f"{GITHUB_API}{path}", headers=self._headers, json=payload)
        if resp.status_code == 401:
            raise GitHubError("GitHub access expired - please reconnect.", status=401)
        if resp.status_code >= 400:
            raise GitHubError(f"GitHub API error ({resp.status_code}).", status=502)
        return resp.json()

    async def get_user(self) -> dict:
        return await self._get("/user")  # type: ignore[return-value]

    async def create_repo_with_files(
        self, name: str, files: dict[str, str], *, private: bool = True, description: str = "",
    ) -> dict:
        """Create a new repo and push `files` as a single commit (git trees API)."""
        repo = await self._post(
            "/user/repos",
            {"name": name, "private": private, "description": description[:300], "auto_init": True},
        )
        full = repo["full_name"]  # type: ignore[index]
        branch = repo.get("default_branch") or "main"  # type: ignore[union-attr]

        ref = await self._get(f"/repos/{full}/git/ref/heads/{branch}")
        base_sha = ref["object"]["sha"]  # type: ignore[index]
        base_commit = await self._get(f"/repos/{full}/git/commits/{base_sha}")
        base_tree = base_commit["tree"]["sha"]  # type: ignore[index]

        # Inline `content` lets GitHub create the blobs for us in one call.
        entries = [
            {"path": path, "mode": "100644", "type": "blob", "content": content}
            for path, content in list(files.items())[:400]
        ]
        new_tree = await self._post(f"/repos/{full}/git/trees", {"base_tree": base_tree, "tree": entries})
        new_commit = await self._post(
            f"/repos/{full}/git/commits",
            {"message": "Initial commit from FlowAI AI Code", "tree": new_tree["sha"], "parents": [base_sha]},  # type: ignore[index]
        )
        await self._patch(f"/repos/{full}/git/refs/heads/{branch}", {"sha": new_commit["sha"]})  # type: ignore[index]
        return {
            "full_name": full,
            "html_url": repo["html_url"],  # type: ignore[index]
            "files": len(entries),
            "branch": branch,
        }

    async def create_issue(self, repo: str, title: str, body: str | None = None) -> dict:
        data = await self._post(f"/repos/{repo}/issues", {"title": title, "body": body or ""})
        return {"number": data.get("number"), "html_url": data.get("html_url")}  # type: ignore[union-attr]

    async def list_repos(self) -> list[dict]:
        data = await self._get(
            "/user/repos",
            {"sort": "updated", "per_page": 30, "affiliation": "owner,collaborator,organization_member"},
        )
        repos = data if isinstance(data, list) else []
        return [
            {
                "id": r["id"],
                "name": r["name"],
                "full_name": r["full_name"],
                "description": r.get("description"),
                "private": r.get("private", False),
                "language": r.get("language"),
                "stars": r.get("stargazers_count", 0),
                "forks": r.get("forks_count", 0),
                "open_issues": r.get("open_issues_count", 0),
                "default_branch": r.get("default_branch", "main"),
                "html_url": r.get("html_url"),
                "updated_at": r.get("updated_at"),
            }
            for r in repos
        ]

    async def list_pull_requests(self, repo: str) -> list[dict]:
        data = await self._get(f"/repos/{repo}/pulls", {"state": "all", "per_page": 20, "sort": "updated", "direction": "desc"})
        prs = data if isinstance(data, list) else []
        return [
            {
                "number": p["number"],
                "title": p["title"],
                "author": (p.get("user") or {}).get("login"),
                "author_avatar": (p.get("user") or {}).get("avatar_url"),
                "branch": (p.get("head") or {}).get("ref"),
                "base": (p.get("base") or {}).get("ref"),
                "state": "merged" if p.get("merged_at") else p.get("state"),
                "draft": p.get("draft", False),
                "body": p.get("body"),
                "html_url": p.get("html_url"),
                "created_at": p.get("created_at"),
                "updated_at": p.get("updated_at"),
            }
            for p in prs
        ]

    async def list_issues(self, repo: str) -> list[dict]:
        data = await self._get(f"/repos/{repo}/issues", {"state": "open", "per_page": 20, "sort": "updated"})
        issues = data if isinstance(data, list) else []
        # The issues endpoint also returns PRs; filter those out.
        return [
            {
                "number": i["number"],
                "title": i["title"],
                "author": (i.get("user") or {}).get("login"),
                "state": i.get("state"),
                "comments": i.get("comments", 0),
                "labels": [l.get("name") for l in i.get("labels", [])],
                "html_url": i.get("html_url"),
                "updated_at": i.get("updated_at"),
            }
            for i in issues
            if "pull_request" not in i
        ]

    async def list_branches(self, repo: str) -> list[dict]:
        data = await self._get(f"/repos/{repo}/branches", {"per_page": 30})
        branches = data if isinstance(data, list) else []
        return [
            {
                "name": b["name"],
                "protected": b.get("protected", False),
                "sha": (b.get("commit") or {}).get("sha"),
            }
            for b in branches
        ]

    async def get_pull_request(self, repo: str, number: int) -> dict:
        """A single PR with its aggregate diff stats."""
        p = await self._get(f"/repos/{repo}/pulls/{number}")
        return {
            "number": p["number"],
            "title": p["title"],
            "author": (p.get("user") or {}).get("login"),
            "author_avatar": (p.get("user") or {}).get("avatar_url"),
            "branch": (p.get("head") or {}).get("ref"),
            "base": (p.get("base") or {}).get("ref"),
            "state": "merged" if p.get("merged_at") else p.get("state"),
            "draft": p.get("draft", False),
            "body": p.get("body"),
            "html_url": p.get("html_url"),
            "additions": p.get("additions", 0),
            "deletions": p.get("deletions", 0),
            "changed_files": p.get("changed_files", 0),
            "commits": p.get("commits", 0),
            "created_at": p.get("created_at"),
            "updated_at": p.get("updated_at"),
        }

    async def list_pull_request_files(self, repo: str, number: int) -> list[dict]:
        """Per-file diff for a PR (filename, status, +/-, and the unified patch)."""
        data = await self._get(f"/repos/{repo}/pulls/{number}/files", {"per_page": 100})
        files = data if isinstance(data, list) else []
        return [
            {
                "filename": f.get("filename"),
                "status": f.get("status"),
                "additions": f.get("additions", 0),
                "deletions": f.get("deletions", 0),
                "patch": f.get("patch"),  # None for binary / very large files
            }
            for f in files
        ]

    async def get_readme(self, repo: str) -> str:
        """The repo README as decoded text (empty string when absent)."""
        import base64
        try:
            data = await self._get(f"/repos/{repo}/readme")
        except GitHubError:
            return ""
        content = data.get("content") if isinstance(data, dict) else None
        if not content:
            return ""
        try:
            return base64.b64decode(content).decode("utf-8", "replace")
        except Exception:
            return ""

    async def get_languages(self, repo: str) -> dict:
        try:
            data = await self._get(f"/repos/{repo}/languages")
            return data if isinstance(data, dict) else {}
        except GitHubError:
            return {}

    async def get_repo(self, repo: str) -> dict:
        p = await self._get(f"/repos/{repo}")
        return {
            "full_name": p.get("full_name"),
            "description": p.get("description"),
            "language": p.get("language"),
            "stars": p.get("stargazers_count", 0),
            "forks": p.get("forks_count", 0),
            "open_issues": p.get("open_issues_count", 0),
            "watchers": p.get("subscribers_count", 0),
            "default_branch": p.get("default_branch"),
            "license": ((p.get("license") or {}).get("spdx_id")),
            "topics": p.get("topics", []),
            "pushed_at": p.get("pushed_at"),
            "html_url": p.get("html_url"),
        }
