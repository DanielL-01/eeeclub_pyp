"""Add otp_codes table and profile columns on users.

Revision ID: 002
Revises: 001
Create Date: 2026-08-10

NOTE: If you used scripts/init_db.py + create_all() to bootstrap, run
  alembic stamp 001
first to tell Alembic the existing schema is at revision 001, then run
  alembic upgrade head
to apply only this migration.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "002"
down_revision: Union[str, None] = "001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add profile columns to users (nullable — existing admin rows have no profile).
    op.add_column("users", sa.Column("course", sa.Text(), nullable=True))
    op.add_column("users", sa.Column("year_of_study", sa.Text(), nullable=True))

    # New table for temporary OTP codes.
    op.create_table(
        "otp_codes",
        sa.Column("id", postgresql.UUID(as_uuid=False), primary_key=True),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("code_hash", sa.String(64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "attempts",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    )
    op.create_index("ix_otp_codes_email", "otp_codes", ["email"])


def downgrade() -> None:
    op.drop_index("ix_otp_codes_email", table_name="otp_codes")
    op.drop_table("otp_codes")
    op.drop_column("users", "year_of_study")
    op.drop_column("users", "course")
