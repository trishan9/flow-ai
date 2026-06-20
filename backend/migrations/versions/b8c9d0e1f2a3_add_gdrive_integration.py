"""add google drive integration (oauth refresh tokens + workspace drive links)

Revision ID: b8c9d0e1f2a3
Revises: a7b8c9d0e1f2
Create Date: 2026-07-16 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b8c9d0e1f2a3'
down_revision: Union[str, None] = 'a7b8c9d0e1f2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Google access tokens expire hourly - the refresh token keeps the Drive
    # connection alive without re-consent.
    op.add_column('oauth_accounts', sa.Column('refresh_token', sa.String(length=500), nullable=True))

    op.create_table(
        'drive_links',
        sa.Column('id', sa.Uuid(), primary_key=True),
        sa.Column('workspace_id', sa.Uuid(), sa.ForeignKey('workspaces.id', ondelete='CASCADE'), nullable=False),
        sa.Column('linked_by', sa.Uuid(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('file_id', sa.String(length=128), nullable=False),
        sa.Column('name', sa.String(length=400), nullable=False),
        sa.Column('mime_type', sa.String(length=200), nullable=True),
        sa.Column('web_view_link', sa.String(length=600), nullable=True),
        sa.Column('icon_link', sa.String(length=600), nullable=True),
        sa.Column('modified_time', sa.String(length=64), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint('workspace_id', 'file_id', name='uq_drive_link_ws_file'),
    )
    op.create_index('ix_drive_links_workspace', 'drive_links', ['workspace_id'])


def downgrade() -> None:
    op.drop_index('ix_drive_links_workspace', table_name='drive_links')
    op.drop_table('drive_links')
    op.drop_column('oauth_accounts', 'refresh_token')
