"""add documents.share_token (publish to web)

Revision ID: e9f0a1b2c3d4
Revises: d8e9f0a1b2c3
Create Date: 2026-07-22 03:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e9f0a1b2c3d4'
down_revision: Union[str, None] = 'd8e9f0a1b2c3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('documents', sa.Column('share_token', sa.String(length=48), nullable=True))
    op.create_index('ix_documents_share_token', 'documents', ['share_token'], unique=True)


def downgrade() -> None:
    op.drop_index('ix_documents_share_token', table_name='documents')
    op.drop_column('documents', 'share_token')
