import uuid
from datetime import datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Numeric,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)

from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(255))
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    course: Mapped[str | None] = mapped_column(Text, nullable=True)
    year_of_study: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Course(Base):
    __tablename__ = "courses"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=_uuid)
    code: Mapped[str] = mapped_column(String(32), unique=True, index=True)   # e.g. EE2001
    title: Mapped[str] = mapped_column(String(255))
    created_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    # Course summary (all optional; admins fill these in)
    au: Mapped[float | None] = mapped_column(Numeric(3, 1), nullable=True)          # academic units, e.g. 3 or 1.5
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    topics: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)            # ["Thevenin & Norton", ...]
    assessment: Mapped[str | None] = mapped_column(Text, nullable=True)              # "Final 60% · Quizzes 20% · Lab 20%"
    semesters_offered: Mapped[list[str] | None] = mapped_column(JSON, nullable=True) # ["Sem 1", "Sem 2"]
    prereq_note: Mapped[str | None] = mapped_column(Text, nullable=True)             # e.g. "Any one of the above"

    papers: Mapped[list["Paper"]] = relationship(back_populates="course")


class Tag(Base):
    __tablename__ = "tags"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(64), unique=True, index=True)


class Paper(Base):
    __tablename__ = "papers"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=_uuid)
    course_id: Mapped[str] = mapped_column(ForeignKey("courses.id"), index=True)
    academic_year: Mapped[str] = mapped_column(String(16))   # e.g. 2023/2024
    semester: Mapped[str] = mapped_column(String(16))        # Sem 1 / Sem 2 / Special
    exam_type: Mapped[str] = mapped_column(String(32), default="Final")
    title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    solved_by: Mapped[str | None] = mapped_column(String(255), nullable=True)   # credit; None = anonymous
    r2_key: Mapped[str] = mapped_column(String(255), unique=True)
    file_size: Mapped[int] = mapped_column(Integer)
    uploaded_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    course: Mapped["Course"] = relationship(back_populates="papers")
    tags: Mapped[list["Tag"]] = relationship(secondary="paper_tags")


class PaperTag(Base):
    __tablename__ = "paper_tags"

    paper_id: Mapped[str] = mapped_column(ForeignKey("papers.id", ondelete="CASCADE"), primary_key=True)
    tag_id: Mapped[str] = mapped_column(ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True)


class PinnedCourse(Base):
    """A course a user has starred; shown at the top of their course lists."""

    __tablename__ = "pinned_courses"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    course_id: Mapped[str] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Comment(Base):
    __tablename__ = "comments"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=_uuid)
    paper_id: Mapped[str] = mapped_column(ForeignKey("papers.id", ondelete="CASCADE"), index=True)
    # 2-level threading: top-level comments have parent_comment_id = NULL,
    # replies point at a top-level comment. The API rejects replies-to-replies.
    parent_comment_id: Mapped[str | None] = mapped_column(
        ForeignKey("comments.id", ondelete="CASCADE"), nullable=True, index=True
    )
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))   # always stored, even if anonymous
    is_anonymous: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    body: Mapped[str] = mapped_column(Text)
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (UniqueConstraint("id", name="uq_comments_id"),)


class OtpCode(Base):
    """Temporary OTP codes, consumed on successful verification."""

    __tablename__ = "otp_codes"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(255), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))   # SHA-256 hex of the 6-digit code
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Correction(Base):
    """A student's report of a wrong answer / typo / problem in a paper."""

    __tablename__ = "corrections"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=_uuid)
    paper_id: Mapped[str] = mapped_column(ForeignKey("papers.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))   # always stored, even if anonymous
    is_anonymous: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    issue_type: Mapped[str] = mapped_column(String(32))   # see schemas.ISSUE_TYPES
    page: Mapped[int | None] = mapped_column(Integer, nullable=True)
    question: Mapped[str | None] = mapped_column(String(64), nullable=True)   # e.g. "Q2(b)"
    description: Mapped[str] = mapped_column(Text)
    suggested_fix: Mapped[str | None] = mapped_column(Text, nullable=True)
    attachment_key: Mapped[str | None] = mapped_column(String(255), nullable=True)   # R2 key, corrections/...
    status: Mapped[str] = mapped_column(String(16), default="open", nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    resolved_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)


class Contribution(Base):
    """A past year paper submitted by a student, waiting for an admin to review it."""

    __tablename__ = "contributions"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)   # always visible to admins
    course_code: Mapped[str] = mapped_column(String(32))
    course_title: Mapped[str] = mapped_column(String(255))
    academic_year: Mapped[str] = mapped_column(String(16))
    semester: Mapped[str] = mapped_column(String(16))
    exam_type: Mapped[str] = mapped_column(String(32))
    has_solution: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    credit_name: Mapped[str | None] = mapped_column(String(255), nullable=True)   # None = don't show a name
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    r2_key: Mapped[str] = mapped_column(String(255), unique=True)
    file_size: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(16), default="pending", nullable=False, index=True)
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    paper_id: Mapped[str | None] = mapped_column(ForeignKey("papers.id", ondelete="SET NULL"), nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CourseRelation(Base):
    """Prerequisite / co-requisite / mutually exclusive module, stored by code.

    Storing the code (not a FK) lets admins list modules that aren't in the app yet;
    they become links automatically once a course with that code exists.
    """

    __tablename__ = "course_relations"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=_uuid)
    course_id: Mapped[str] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(16))   # prereq | coreq | exclusive
    related_code: Mapped[str] = mapped_column(String(32))
    position: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    __table_args__ = (UniqueConstraint("course_id", "kind", "related_code", name="uq_course_relation"),)


class CrashCourse(Base):
    """One crash course session for a course (holds several materials)."""

    __tablename__ = "crash_courses"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=_uuid)
    course_id: Mapped[str] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(255))                          # "Final exam crash course"
    academic_year: Mapped[str | None] = mapped_column(String(16), nullable=True)
    semester: Mapped[str | None] = mapped_column(String(16), nullable=True)
    held_on: Mapped[datetime | None] = mapped_column(Date, nullable=True)
    presenter: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    materials: Mapped[list["CrashMaterial"]] = relationship(
        back_populates="session", order_by="CrashMaterial.position", cascade="all, delete-orphan"
    )


class CrashMaterial(Base):
    """A PDF (stored in R2), a recording link, or another link, inside a crash course session."""

    __tablename__ = "crash_materials"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=_uuid)
    session_id: Mapped[str] = mapped_column(ForeignKey("crash_courses.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(16))   # pdf | recording | link
    title: Mapped[str] = mapped_column(String(255))
    r2_key: Mapped[str | None] = mapped_column(String(255), nullable=True, unique=True)
    file_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    url: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    position: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    session: Mapped["CrashCourse"] = relationship(back_populates="materials")
