"""One-time data migration between two Postgres / Supabase databases.

Why this exists: the database currently lives in Supabase Tokyo, which is ~550ms
per query from Nepal. Every screen pays that round-trip several times over, which
is the dominant cause of "everything loads slowly". Moving the data to a region
closer to the user (e.g. Supabase Mumbai) cuts per-query latency dramatically.

This copies every application table from SOURCE_DB_URL to TARGET_DB_URL using the
app's OWN SQLAlchemy models, so JSONB / UUID / date / array columns round-trip
correctly (no pg_dump required). Tables are copied in foreign-key-safe order.

  ⚠ The SOURCE database is only ever READ. Only the TARGET is modified.

--------------------------------------------------------------------------------
Runbook (PowerShell), recommended order:

  # 1. Build the schema on the NEW db exactly like production (also sets the
  #    alembic version) - run from backend/ with DB_URL pointed at the new db:
  $env:DB_URL = "postgresql://postgres:...@...mumbai...:6543/postgres"
  uv run alembic upgrade head

  # 2. Copy the data across (schema already exists, so no --create-schema):
  $env:SOURCE_DB_URL = "postgresql://postgres:...@...tokyo...:6543/postgres"
  $env:TARGET_DB_URL = "postgresql://postgres:...@...mumbai...:6543/postgres"
  uv run python scripts/migrate_db.py --truncate

  # 3. Point the app at the new db and restart:
  #    edit backend/.env  ->  DB_URL=postgresql://...mumbai...:6543/postgres

Alternatively, skip step 1 and pass --create-schema to build the tables here
(then run `uv run alembic stamp head` against the target so future migrations work).

Flags:
  --create-schema  Create all tables on the target first (metadata.create_all).
  --truncate       Empty the target tables before copying (safe, re-runnable).
  --batch N        Insert batch size (default 500).
  --yes            Skip the interactive confirmation.
"""
from __future__ import annotations

import argparse
import asyncio
import os
import sys
from pathlib import Path

# Allow running as `python scripts/migrate_db.py` from backend/ (Python puts the
# script's own dir on sys.path, not the project root).
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import delete, func, insert, select  # noqa: E402
from sqlalchemy.ext.asyncio import create_async_engine  # noqa: E402

import app.models  # noqa: F401,E402 - importing registers every table on Base.metadata
from app.models.base import Base  # noqa: E402


def _async_url(url: str) -> str:
    if url.startswith("postgresql+asyncpg://"):
        return url
    return url.replace("postgresql://", "postgresql+asyncpg://", 1)


def _host(url: str) -> str:
    """Host:port/db of a connection string, without credentials - safe to print."""
    return url.split("@", 1)[-1] if "@" in url else url


async def _count(conn, table) -> int:
    return (await conn.execute(select(func.count()).select_from(table))).scalar_one()


async def run(args: argparse.Namespace) -> int:
    src = os.environ.get("SOURCE_DB_URL")
    dst = os.environ.get("TARGET_DB_URL")
    if not src or not dst:
        print("ERROR: set both SOURCE_DB_URL and TARGET_DB_URL environment variables.")
        return 2
    if _host(src) == _host(dst):
        print("ERROR: SOURCE and TARGET point at the same database. Refusing to run.")
        return 2

    tables = list(Base.metadata.sorted_tables)  # FK-safe insertion order

    print(f"  SOURCE (read)  : {_host(src)}")
    print(f"  TARGET (write) : {_host(dst)}")
    print(f"  Tables         : {len(tables)}")
    print(f"  Options        : create_schema={args.create_schema} truncate={args.truncate}")
    if not args.yes:
        if input("\nType 'migrate' to copy SOURCE -> TARGET (target is modified): ").strip() != "migrate":
            print("Aborted.")
            return 1

    connect_args = {"statement_cache_size": 0, "prepared_statement_cache_size": 0}
    src_engine = create_async_engine(_async_url(src), connect_args=connect_args)
    dst_engine = create_async_engine(_async_url(dst), connect_args=connect_args)

    try:
        if args.create_schema:
            async with dst_engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
            print("[ok] schema ensured on target")

        if args.truncate:
            async with dst_engine.begin() as conn:
                for table in reversed(tables):  # children before parents
                    await conn.execute(delete(table))
            print("[ok] target tables emptied")

        print("\nCopying:")
        async with src_engine.connect() as s, dst_engine.begin() as d:
            for table in tables:
                rows = (await s.execute(select(table))).mappings().all()
                for i in range(0, len(rows), args.batch):
                    chunk = [dict(r) for r in rows[i:i + args.batch]]
                    if chunk:
                        await d.execute(insert(table), chunk)
                print(f"  {table.name:<30} {len(rows):>8} rows")

        print("\nVerifying row counts:")
        ok = True
        async with src_engine.connect() as s, dst_engine.connect() as d:
            for table in tables:
                sc = await _count(s, table)
                dc = await _count(d, table)
                if sc != dc:
                    ok = False
                print(f"  {table.name:<30} src={sc:>8} dst={dc:>8}  {'OK' if sc == dc else 'MISMATCH'}")

        print("\n[ok] Migration complete - every table matches." if ok
              else "\n[!!] Migration finished with MISMATCHES - review the rows above and re-run with --truncate.")
        return 0 if ok else 3
    finally:
        await src_engine.dispose()
        await dst_engine.dispose()


def main() -> int:
    ap = argparse.ArgumentParser(description="Copy all app data from SOURCE_DB_URL to TARGET_DB_URL.")
    ap.add_argument("--create-schema", action="store_true", help="create tables on the target first")
    ap.add_argument("--truncate", action="store_true", help="empty target tables before copying")
    ap.add_argument("--batch", type=int, default=500, help="insert batch size (default 500)")
    ap.add_argument("--yes", action="store_true", help="skip the confirmation prompt")
    return asyncio.run(run(ap.parse_args()))


if __name__ == "__main__":
    raise SystemExit(main())
