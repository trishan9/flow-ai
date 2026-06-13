"""add meeting scheduling fields (agenda, scheduled_at, room_name)

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
Create Date: 2026-06-20 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f6a7b8c9d0e1'
down_revision: Union[str, None] = 'e5f6a7b8c9d0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('meetings', sa.Column('agenda', sa.Text(), nullable=True))
    op.add_column('meetings', sa.Column('scheduled_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('meetings', sa.Column('room_name', sa.String(length=120), nullable=True))


def downgrade() -> None:
    op.drop_column('meetings', 'room_name')
    op.drop_column('meetings', 'scheduled_at')
    op.drop_column('meetings', 'agenda')
