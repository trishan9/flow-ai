"""add workspace icon fields, invite codes, and invitations table

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-06-20 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd4e5f6a7b8c9'
down_revision: Union[str, None] = 'c3d4e5f6a7b8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Workspace avatar + invite code columns.
    op.add_column('workspaces', sa.Column('icon_kind', sa.String(length=10), nullable=False, server_default='letter'))
    op.add_column('workspaces', sa.Column('icon_name', sa.String(length=60), nullable=True))
    op.add_column('workspaces', sa.Column('image_url', sa.String(length=500), nullable=True))
    op.add_column('workspaces', sa.Column('invite_code', sa.String(length=12), nullable=True))
    op.create_index(op.f('ix_workspaces_invite_code'), 'workspaces', ['invite_code'], unique=True)

    # Pending email invitations.
    op.create_table(
        'invitations',
        sa.Column('workspace_id', sa.UUID(), nullable=False),
        sa.Column('email', sa.String(length=255), nullable=False),
        sa.Column('role', sa.String(length=20), nullable=False),
        sa.Column('status', sa.String(length=20), nullable=False),
        sa.Column('invited_by', sa.UUID(), nullable=True),
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['workspace_id'], ['workspaces.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['invited_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('workspace_id', 'email', name='uq_invitation_workspace_email'),
    )
    op.create_index(op.f('ix_invitations_workspace_id'), 'invitations', ['workspace_id'], unique=False)
    op.create_index(op.f('ix_invitations_email'), 'invitations', ['email'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_invitations_email'), table_name='invitations')
    op.drop_index(op.f('ix_invitations_workspace_id'), table_name='invitations')
    op.drop_table('invitations')
    op.drop_index(op.f('ix_workspaces_invite_code'), table_name='workspaces')
    op.drop_column('workspaces', 'invite_code')
    op.drop_column('workspaces', 'image_url')
    op.drop_column('workspaces', 'icon_name')
    op.drop_column('workspaces', 'icon_kind')
