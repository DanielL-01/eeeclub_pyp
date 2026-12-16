"""Add solved_by column to papers.

Revision ID: 003
Revises: 002
Create Date: 2026-09-02
"""
import sqlalchemy as sa
from alembic import op

revision = "003"
down_revision = "002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "papers",
        sa.Column("solved_by", sa.String(255), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("papers", "solved_by")
