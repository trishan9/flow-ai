"""add design_projects + design_versions (AI Design persistence)

Revision ID: c7d8e9f0a1b2
Revises: b6c7d8e9f0a1
Create Date: 2026-07-22 00:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID


revision: str = 'c7d8e9f0a1b2'
down_revision: Union[str, None] = 'b6c7d8e9f0a1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'design_projects',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('kind', sa.String(length=12), nullable=False, server_default='design'),
        sa.Column('title', sa.String(length=300), nullable=False, server_default='Untitled'),
        sa.Column('prompt', sa.Text(), nullable=True),
        sa.Column('style', sa.String(length=40), nullable=True),
        sa.Column('data', JSONB(), nullable=False, server_default='{}'),
        sa.Column('share_token', sa.String(length=48), nullable=True),
        sa.Column('workspace_id', UUID(as_uuid=True), sa.ForeignKey('workspaces.id', ondelete='CASCADE'), nullable=False),
        sa.Column('author_id', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_design_projects_workspace_id', 'design_projects', ['workspace_id'])
    op.create_index('ix_design_projects_share_token', 'design_projects', ['share_token'], unique=True)

    op.create_table(
        'design_versions',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('project_id', UUID(as_uuid=True), sa.ForeignKey('design_projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('label', sa.String(length=160), nullable=False, server_default='Version'),
        sa.Column('note', sa.Text(), nullable=True),
        sa.Column('data', JSONB(), nullable=False, server_default='{}'),
        sa.Column('author_id', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_design_versions_project_id', 'design_versions', ['project_id'])


def downgrade() -> None:
    op.drop_table('design_versions')
    op.drop_table('design_projects')
