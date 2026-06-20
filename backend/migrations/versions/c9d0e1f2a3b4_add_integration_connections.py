"""add integration connections (linear, jira, figma, slack tokens per workspace)

Revision ID: c9d0e1f2a3b4
Revises: b8c9d0e1f2a3
Create Date: 2026-07-16 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c9d0e1f2a3b4'
down_revision: Union[str, None] = 'b8c9d0e1f2a3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'integration_connections',
        sa.Column('id', sa.Uuid(), primary_key=True),
        sa.Column('workspace_id', sa.Uuid(), sa.ForeignKey('workspaces.id', ondelete='CASCADE'), nullable=False),
        sa.Column('provider', sa.String(length=40), nullable=False),
        sa.Column('token', sa.String(length=800), nullable=False),
        # Jira needs the site + account email alongside the API token.
        sa.Column('extra', sa.dialects.postgresql.JSONB(), nullable=True),
        sa.Column('account_label', sa.String(length=200), nullable=True),
        sa.Column('connected_by', sa.Uuid(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint('workspace_id', 'provider', name='uq_integration_ws_provider'),
    )
    op.create_index('ix_integration_connections_ws', 'integration_connections', ['workspace_id'])


def downgrade() -> None:
    op.drop_index('ix_integration_connections_ws', table_name='integration_connections')
    op.drop_table('integration_connections')
