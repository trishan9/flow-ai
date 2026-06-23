"""add payment kind + credits (credit packs / overage)

Revision ID: f8a9b0c1d2e3
Revises: e7f8a9b0c1d2
Create Date: 2026-07-19 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f8a9b0c1d2e3'
down_revision: Union[str, None] = 'e7f8a9b0c1d2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'payments',
        sa.Column('kind', sa.String(length=20), server_default='subscription', nullable=False),
    )
    op.add_column(
        'payments',
        sa.Column('credits', sa.Integer(), server_default='0', nullable=False),
    )


def downgrade() -> None:
    op.drop_column('payments', 'credits')
    op.drop_column('payments', 'kind')
