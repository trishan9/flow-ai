"""add content_items (AI Content Studio library)

Revision ID: b6c7d8e9f0a1
Revises: a5b6c7d8e9f0
Create Date: 2026-07-21 23:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID


revision: str = 'b6c7d8e9f0a1'
down_revision: Union[str, None] = 'a5b6c7d8e9f0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'content_items',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('title', sa.String(length=300), nullable=False, server_default='Untitled'),
        sa.Column('body', sa.Text(), nullable=False, server_default=''),
        sa.Column('kind', sa.String(length=20), nullable=False, server_default='text'),
        sa.Column('template', sa.String(length=120), nullable=True),
        sa.Column('tone', sa.String(length=40), nullable=True),
        sa.Column('length', sa.String(length=40), nullable=True),
        sa.Column('audience', sa.String(length=240), nullable=True),
        sa.Column('word_count', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('meta', JSONB(), nullable=False, server_default='{}'),
        sa.Column('workspace_id', UUID(as_uuid=True), sa.ForeignKey('workspaces.id', ondelete='CASCADE'), nullable=False),
        sa.Column('author_id', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_content_items_workspace_id', 'content_items', ['workspace_id'])


def downgrade() -> None:
    op.drop_table('content_items')
