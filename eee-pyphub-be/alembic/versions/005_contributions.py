"""Add contributions table (student-submitted papers awaiting review).

Revision ID: 005
Revises: 004
Create Date: 2026-12-17
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "005"
down_revision = "004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "contributions",
        sa.Column("id", postgresql.UUID(as_uuid=False), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("course_code", sa.String(32), nullable=False),
        sa.Column("course_title", sa.String(255), nullable=False),
        sa.Column("academic_year", sa.String(16), nullable=False),
        sa.Column("semester", sa.String(16), nullable=False),
        sa.Column("exam_type", sa.String(32), nullable=False),
        sa.Column("has_solution", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("credit_name", sa.String(255), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("r2_key", sa.String(255), nullable=False, unique=True),
        sa.Column("file_size", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("review_note", sa.Text(), nullable=True),
        sa.Column(
            "paper_id",
            postgresql.UUID(as_uuid=False),
            sa.ForeignKey("papers.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("reviewed_by", postgresql.UUID(as_uuid=False), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_contributions_user_id", "contributions", ["user_id"])
    op.create_index("ix_contributions_status", "contributions", ["status"])


def downgrade() -> None:
    op.drop_index("ix_contributions_status", table_name="contributions")
    op.drop_index("ix_contributions_user_id", table_name="contributions")
    op.drop_table("contributions")
