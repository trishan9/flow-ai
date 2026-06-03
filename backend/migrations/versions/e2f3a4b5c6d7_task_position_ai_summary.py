"""task position (board ordering) + ai_summary

Revision ID: e2f3a4b5c6d7
Revises: d1e2f3a4b5c6
Create Date: 2026-07-21

`position` orders cards inside a board column so drag-and-drop can insert at the
drop point instead of appending. Existing rows are seeded per status from their
creation order, so the first render after this migration matches what people
were already looking at.
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "e2f3a4b5c6d7"
down_revision = "d1e2f3a4b5c6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tasks", sa.Column("position", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("tasks", sa.Column("ai_summary", sa.Text(), nullable=True))
    # Seed a stable order per (workspace, status) from existing creation order.
    op.execute(
        """
        WITH ranked AS (
            SELECT id, ROW_NUMBER() OVER (
                PARTITION BY workspace_id, status ORDER BY created_at DESC
            ) - 1 AS rn
            FROM tasks
        )
        UPDATE tasks SET position = ranked.rn
        FROM ranked WHERE tasks.id = ranked.id
        """
    )


def downgrade() -> None:
    op.drop_column("tasks", "ai_summary")
    op.drop_column("tasks", "position")
