"""add email templates + sent messages

Revision ID: f4a5b6c7d8e9
Revises: e3f4a5b6c7d8
Create Date: 2026-07-21 20:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID


revision: str = 'f4a5b6c7d8e9'
down_revision: Union[str, None] = 'e3f4a5b6c7d8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _ts():
    return (
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def upgrade() -> None:
    op.create_table(
        'email_templates',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('workspace_id', UUID(as_uuid=True), sa.ForeignKey('workspaces.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(length=160), nullable=False),
        sa.Column('subject', sa.String(length=300), nullable=False, server_default=''),
        sa.Column('design', sa.String(length=40), nullable=False, server_default='announcement'),
        sa.Column('accent', sa.String(length=20), nullable=False, server_default='#15803d'),
        sa.Column('category', sa.String(length=40), nullable=False, server_default='general'),
        sa.Column('values', JSONB(), nullable=False, server_default='{}'),
        sa.Column('created_by', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        *_ts(),
    )
    op.create_index('ix_email_templates_workspace_id', 'email_templates', ['workspace_id'])

    op.create_table(
        'email_messages',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('workspace_id', UUID(as_uuid=True), sa.ForeignKey('workspaces.id', ondelete='CASCADE'), nullable=False),
        sa.Column('template_id', UUID(as_uuid=True), sa.ForeignKey('email_templates.id', ondelete='SET NULL'), nullable=True),
        sa.Column('contact_id', UUID(as_uuid=True), sa.ForeignKey('crm_contacts.id', ondelete='SET NULL'), nullable=True),
        sa.Column('to_email', sa.String(length=255), nullable=False),
        sa.Column('to_name', sa.String(length=200), nullable=True),
        sa.Column('subject', sa.String(length=300), nullable=False, server_default=''),
        sa.Column('body_html', sa.Text(), nullable=False, server_default=''),
        sa.Column('design', sa.String(length=40), nullable=False, server_default='announcement'),
        sa.Column('status', sa.String(length=20), nullable=False, server_default='sent'),
        sa.Column('error', sa.Text(), nullable=True),
        sa.Column('sent_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('sent_by', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        *_ts(),
    )
    op.create_index('ix_email_messages_workspace_id', 'email_messages', ['workspace_id'])
    op.create_index('ix_email_messages_status', 'email_messages', ['status'])


def downgrade() -> None:
    op.drop_table('email_messages')
    op.drop_table('email_templates')
