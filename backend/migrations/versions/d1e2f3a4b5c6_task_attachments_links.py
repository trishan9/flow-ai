"""task attachments + external links

Revision ID: d1e2f3a4b5c6
Revises: a1b2c3d4e5f6
Create Date: 2026-07-21

Adds the two JSONB columns that let a task carry the context needed to actually
do the work: uploaded files/images, and links out to GitHub PRs (or imported
Jira/Linear issues).
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "d1e2f3a4b5c6"
down_revision = "a1b2c3d4e5f6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "tasks",
        sa.Column("attachments", postgresql.JSONB(astext_type=sa.Text()),
                  nullable=False, server_default="[]"),
    )
    op.add_column(
        "tasks",
        sa.Column("links", postgresql.JSONB(astext_type=sa.Text()),
                  nullable=False, server_default="[]"),
    )


def downgrade() -> None:
    op.drop_column("tasks", "links")
    op.drop_column("tasks", "attachments")
