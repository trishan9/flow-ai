"""add account_label to oauth_accounts (Connected-as parity for GitHub/Drive)

Revision ID: d0e1f2a3b4c5
Revises: c9d0e1f2a3b4
Create Date: 2026-07-16 17:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd0e1f2a3b4c5'
down_revision: Union[str, None] = 'c9d0e1f2a3b4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('oauth_accounts', sa.Column('account_label', sa.String(length=200), nullable=True))


def downgrade() -> None:
    op.drop_column('oauth_accounts', 'account_label')
