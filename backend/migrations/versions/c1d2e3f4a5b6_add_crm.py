"""add CRM (contacts, deals, deal activities)

Revision ID: c1d2e3f4a5b6
Revises: b0c1d2e3f4a5
Create Date: 2026-07-21 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID


revision: str = 'c1d2e3f4a5b6'
down_revision: Union[str, None] = 'b0c1d2e3f4a5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _ts():
    return (
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def upgrade() -> None:
    op.create_table(
        'crm_contacts',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('workspace_id', UUID(as_uuid=True), sa.ForeignKey('workspaces.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(length=200), nullable=False),
        sa.Column('email', sa.String(length=255), nullable=True),
        sa.Column('phone', sa.String(length=60), nullable=True),
        sa.Column('company', sa.String(length=200), nullable=True),
        sa.Column('title', sa.String(length=120), nullable=True),
        sa.Column('website', sa.String(length=300), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('tags', JSONB(), nullable=False, server_default='[]'),
        sa.Column('owner_id', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_by', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        *_ts(),
    )
    op.create_index('ix_crm_contacts_workspace_id', 'crm_contacts', ['workspace_id'])

    op.create_table(
        'crm_deals',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('workspace_id', UUID(as_uuid=True), sa.ForeignKey('workspaces.id', ondelete='CASCADE'), nullable=False),
        sa.Column('title', sa.String(length=300), nullable=False),
        sa.Column('contact_id', UUID(as_uuid=True), sa.ForeignKey('crm_contacts.id', ondelete='SET NULL'), nullable=True),
        sa.Column('value', sa.Numeric(14, 2), nullable=False, server_default='0'),
        sa.Column('currency', sa.String(length=8), nullable=False, server_default='USD'),
        sa.Column('stage', sa.String(length=30), nullable=False, server_default='lead'),
        sa.Column('position', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('probability', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('expected_close', sa.Date(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('tags', JSONB(), nullable=False, server_default='[]'),
        sa.Column('owner_id', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_by', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        *_ts(),
    )
    op.create_index('ix_crm_deals_workspace_id', 'crm_deals', ['workspace_id'])
    op.create_index('ix_crm_deals_stage', 'crm_deals', ['stage'])

    op.create_table(
        'crm_deal_activities',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('deal_id', UUID(as_uuid=True), sa.ForeignKey('crm_deals.id', ondelete='CASCADE'), nullable=False),
        sa.Column('workspace_id', UUID(as_uuid=True), sa.ForeignKey('workspaces.id', ondelete='CASCADE'), nullable=False),
        sa.Column('kind', sa.String(length=20), nullable=False, server_default='note'),
        sa.Column('body', sa.Text(), nullable=False, server_default=''),
        sa.Column('actor_id', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        *_ts(),
    )
    op.create_index('ix_crm_deal_activities_deal_id', 'crm_deal_activities', ['deal_id'])
    op.create_index('ix_crm_deal_activities_workspace_id', 'crm_deal_activities', ['workspace_id'])


def downgrade() -> None:
    op.drop_table('crm_deal_activities')
    op.drop_table('crm_deals')
    op.drop_table('crm_contacts')
