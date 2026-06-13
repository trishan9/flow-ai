"""enrich decisions for AI extraction (excerpt, alternatives, confidence, dedupe)

Revision ID: a1b2c3d4e5f6
Revises: f0a1b2c3d4e5
Create Date: 2026-07-22 06:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID


revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, None] = 'f0a1b2c3d4e5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('decisions', sa.Column('excerpt', sa.Text(), nullable=True))
    op.add_column('decisions', sa.Column('alternatives', JSONB(), nullable=False, server_default='[]'))
    op.add_column('decisions', sa.Column('confidence', sa.Float(), nullable=False, server_default='1.0'))
    op.add_column('decisions', sa.Column('dedupe_key', sa.String(length=80), nullable=True))
    op.add_column('decisions', sa.Column('decided_by', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True))
    op.create_index('ix_decisions_dedupe_key', 'decisions', ['dedupe_key'])


def downgrade() -> None:
    op.drop_index('ix_decisions_dedupe_key', table_name='decisions')
    for col in ('decided_by', 'dedupe_key', 'confidence', 'alternatives', 'excerpt'):
        op.drop_column('decisions', col)
