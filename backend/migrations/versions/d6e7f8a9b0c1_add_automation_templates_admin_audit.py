"""add automation templates and admin audit log

Revision ID: d6e7f8a9b0c1
Revises: c5d6e7f8a9b0
Create Date: 2026-07-18 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'd6e7f8a9b0c1'
down_revision: Union[str, None] = 'c5d6e7f8a9b0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'automation_templates',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('name', sa.String(length=200), nullable=False),
        sa.Column('description', sa.String(length=500), nullable=True),
        sa.Column('category', sa.String(length=40), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False),
        sa.Column('nodes', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('edges', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_table(
        'admin_audit_logs',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('actor_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('actor_email', sa.String(length=255), nullable=True),
        sa.Column('action', sa.String(length=60), nullable=False),
        sa.Column('target_type', sa.String(length=40), nullable=False),
        sa.Column('target_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('summary', sa.String(length=400), nullable=False),
        sa.Column('meta', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['actor_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_admin_audit_logs_action', 'admin_audit_logs', ['action'])

    # ── Seed the starter template catalogue ─────────────────────────────────
    # Every node type here executes for real in automation_runner (triggers,
    # AI, filter, task, email) - no template depends on an external connection.
    templates = sa.table(
        'automation_templates',
        sa.column('id', postgresql.UUID(as_uuid=True)),
        sa.column('name', sa.String),
        sa.column('description', sa.String),
        sa.column('category', sa.String),
        sa.column('is_active', sa.Boolean),
        sa.column('position', sa.Integer),
        sa.column('nodes', postgresql.JSONB),
        sa.column('edges', postgresql.JSONB),
    )

    def t(id_, name, description, category, position, nodes, edges):
        return {
            'id': id_, 'name': name, 'description': description,
            'category': category, 'is_active': True, 'position': position,
            'nodes': nodes, 'edges': edges,
        }

    op.bulk_insert(templates, [
        t(
            '5f0d2a1e-0001-4a00-9000-000000000001',
            'Incident triage',
            'Webhook receives a bug report, AI classifies severity, high-severity reports become tasks and notify the owner.',
            'Support', 0,
            [
                {'id': 'n1', 'type': 'webhook', 'x': 80, 'y': 220, 'sub': 'Incoming bug report', 'status': 'ok', 'data': {}},
                {'id': 'n2', 'type': 'claude', 'x': 360, 'y': 220, 'sub': 'AI · Triage severity', 'status': 'ok',
                 'data': {'userPrompt': 'Classify this bug report. Reply with just one word - high, medium or low: {{trigger.body}}'}},
                {'id': 'n3', 'type': 'filter', 'x': 620, 'y': 220, 'sub': 'If severity is high', 'status': 'ok',
                 'data': {'field': 'priority', 'op': 'equals', 'value': 'high', 'noMatch': 'stop'}},
                {'id': 'n4', 'type': 'task', 'x': 880, 'y': 140, 'sub': 'Auto-create in FlowAI', 'status': 'ok',
                 'data': {'name': 'Triage: {{trigger.title}}', 'description': '{{ai.output}}'}},
                {'id': 'n5', 'type': 'email', 'x': 880, 'y': 300, 'sub': 'Notify the owner', 'status': 'ok',
                 'data': {'subject': 'High-severity report: {{trigger.title}}'}},
            ],
            [{'from': 'n1', 'to': 'n2'}, {'from': 'n2', 'to': 'n3'}, {'from': 'n3', 'to': 'n4'}, {'from': 'n3', 'to': 'n5'}],
        ),
        t(
            '5f0d2a1e-0002-4a00-9000-000000000002',
            'Daily AI digest',
            'On a schedule, AI writes a short status digest from the trigger payload and delivers it to your inbox.',
            'Productivity', 1,
            [
                {'id': 'n1', 'type': 'schedule', 'x': 80, 'y': 220, 'sub': 'Every weekday 09:00', 'status': 'ok', 'data': {'cron': '0 9 * * 1-5'}},
                {'id': 'n2', 'type': 'claude', 'x': 360, 'y': 220, 'sub': 'AI · Write the digest', 'status': 'ok',
                 'data': {'userPrompt': 'Write a concise morning digest (3 bullet points max) from this data: {{trigger}}'}},
                {'id': 'n3', 'type': 'email', 'x': 640, 'y': 220, 'sub': 'Deliver to inbox', 'status': 'ok',
                 'data': {'subject': 'Your morning digest', 'body': '{{ai.output}}'}},
            ],
            [{'from': 'n1', 'to': 'n2'}, {'from': 'n2', 'to': 'n3'}],
        ),
        t(
            '5f0d2a1e-0003-4a00-9000-000000000003',
            'Payment follow-up',
            'A payment webhook fires, successful payments create an onboarding task and notify the owner.',
            'Billing', 2,
            [
                {'id': 'n1', 'type': 'stripe', 'x': 80, 'y': 220, 'sub': 'Payment webhook', 'status': 'ok', 'data': {}},
                {'id': 'n2', 'type': 'filter', 'x': 360, 'y': 220, 'sub': 'If status is paid', 'status': 'ok',
                 'data': {'field': 'status', 'op': 'equals', 'value': 'paid', 'noMatch': 'stop'}},
                {'id': 'n3', 'type': 'task', 'x': 640, 'y': 140, 'sub': 'Start onboarding', 'status': 'ok',
                 'data': {'name': 'Onboard customer: {{trigger.customer}}', 'priority': 'High'}},
                {'id': 'n4', 'type': 'email', 'x': 640, 'y': 300, 'sub': 'Notify the owner', 'status': 'ok',
                 'data': {'subject': 'Payment received from {{trigger.customer}}'}},
            ],
            [{'from': 'n1', 'to': 'n2'}, {'from': 'n2', 'to': 'n3'}, {'from': 'n2', 'to': 'n4'}],
        ),
        t(
            '5f0d2a1e-0004-4a00-9000-000000000004',
            'Lead qualification',
            'A form submission is qualified by AI; qualified leads become follow-up tasks with an inbox alert.',
            'Sales', 3,
            [
                {'id': 'n1', 'type': 'form', 'x': 80, 'y': 220, 'sub': 'Contact form submitted', 'status': 'ok', 'data': {}},
                {'id': 'n2', 'type': 'claude', 'x': 360, 'y': 220, 'sub': 'AI · Qualify the lead', 'status': 'ok',
                 'data': {'userPrompt': 'Is this a qualified sales lead? Reply with just one word - yes or no: {{trigger}}'}},
                {'id': 'n3', 'type': 'filter', 'x': 620, 'y': 220, 'sub': 'If qualified', 'status': 'ok',
                 'data': {'field': 'ai.output', 'op': 'equals', 'value': 'yes', 'noMatch': 'stop'}},
                {'id': 'n4', 'type': 'task', 'x': 880, 'y': 140, 'sub': 'Follow up', 'status': 'ok',
                 'data': {'name': 'Follow up: {{trigger.name}}', 'description': '{{ai.output}}'}},
                {'id': 'n5', 'type': 'email', 'x': 880, 'y': 300, 'sub': 'Alert the owner', 'status': 'ok',
                 'data': {'subject': 'New qualified lead: {{trigger.name}}'}},
            ],
            [{'from': 'n1', 'to': 'n2'}, {'from': 'n2', 'to': 'n3'}, {'from': 'n3', 'to': 'n4'}, {'from': 'n3', 'to': 'n5'}],
        ),
    ])


def downgrade() -> None:
    op.drop_index('ix_admin_audit_logs_action', table_name='admin_audit_logs')
    op.drop_table('admin_audit_logs')
    op.drop_table('automation_templates')
