"""Course summary fields, course relations, crash course sessions and materials.

Revision ID: 006
Revises: 005
Create Date: 2026-12-17
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "006"
down_revision = "005"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=False)


def upgrade() -> None:
    op.add_column("courses", sa.Column("au", sa.Numeric(3, 1), nullable=True))
    op.add_column("courses", sa.Column("description", sa.Text(), nullable=True))
    op.add_column("courses", sa.Column("topics", sa.JSON(), nullable=True))
    op.add_column("courses", sa.Column("assessment", sa.Text(), nullable=True))
    op.add_column("courses", sa.Column("semesters_offered", sa.JSON(), nullable=True))
    op.add_column("courses", sa.Column("prereq_note", sa.Text(), nullable=True))

    op.create_table(
        "course_relations",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("course_id", UUID, sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("related_code", sa.String(32), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        sa.UniqueConstraint("course_id", "kind", "related_code", name="uq_course_relation"),
    )
    op.create_index("ix_course_relations_course_id", "course_relations", ["course_id"])

    op.create_table(
        "crash_courses",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("course_id", UUID, sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("academic_year", sa.String(16), nullable=True),
        sa.Column("semester", sa.String(16), nullable=True),
        sa.Column("held_on", sa.Date(), nullable=True),
        sa.Column("presenter", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_crash_courses_course_id", "crash_courses", ["course_id"])

    op.create_table(
        "crash_materials",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("session_id", UUID, sa.ForeignKey("crash_courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("r2_key", sa.String(255), nullable=True, unique=True),
        sa.Column("file_size", sa.Integer(), nullable=True),
        sa.Column("url", sa.String(2048), nullable=True),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_crash_materials_session_id", "crash_materials", ["session_id"])


def downgrade() -> None:
    op.drop_index("ix_crash_materials_session_id", table_name="crash_materials")
    op.drop_table("crash_materials")
    op.drop_index("ix_crash_courses_course_id", table_name="crash_courses")
    op.drop_table("crash_courses")
    op.drop_index("ix_course_relations_course_id", table_name="course_relations")
    op.drop_table("course_relations")
    for col in ("prereq_note", "semesters_offered", "assessment", "topics", "description", "au"):
        op.drop_column("courses", col)
