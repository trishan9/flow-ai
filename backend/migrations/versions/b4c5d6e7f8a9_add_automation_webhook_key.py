"""add webhook_key to automations (public trigger endpoint)

Revision ID: b4c5d6e7f8a9
Revises: a3b4c5d6e7f8
Create Date: 2026-07-17 02:00:00.000000

"""
import uuid
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b4c5d6e7f8a9'
down_revision: Union[str, None] = 'a3b4c5d6e7f8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('automations', sa.Column('webhook_key', sa.String(length=64), nullable=True))
    # Backfill unique keys for existing rows, then require the column.
    conn = op.get_bind()
    for (row_id,) in conn.execute(sa.text("SELECT id FROM automations")):
        conn.execute(
            sa.text("UPDATE automations SET webhook_key = :k WHERE id = :i"),
            {"k": uuid.uuid4().hex, "i": row_id},
        )
    op.alter_column('automations', 'webhook_key', nullable=False)
    op.create_index('ix_automations_webhook_key', 'automations', ['webhook_key'], unique=True)


def downgrade() -> None:
    op.drop_index('ix_automations_webhook_key', table_name='automations')
    op.drop_column('automations', 'webhook_key')
