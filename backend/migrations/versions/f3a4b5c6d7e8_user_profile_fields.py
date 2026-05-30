"""user profile: cover photo, job title, bio, location

Revision ID: f3a4b5c6d7e8
Revises: e2f3a4b5c6d7
Create Date: 2026-07-22

Everything a teammate wants to see when they open someone's profile, beyond the
avatar we already had.
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "f3a4b5c6d7e8"
down_revision = "e2f3a4b5c6d7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("cover_url", sa.String(length=500), nullable=True))
    op.add_column("users", sa.Column("job_title", sa.String(length=120), nullable=True))
    op.add_column("users", sa.Column("bio", sa.String(length=600), nullable=True))
    op.add_column("users", sa.Column("location", sa.String(length=120), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "location")
    op.drop_column("users", "bio")
    op.drop_column("users", "job_title")
    op.drop_column("users", "cover_url")
