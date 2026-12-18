from datetime import date, datetime

from typing import Literal

from pydantic import BaseModel, Field


# ---- Auth — OTP flow ----

class OtpRequestIn(BaseModel):
    email: str


class OtpVerifyIn(BaseModel):
    email: str
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class OtpVerifyOut(BaseModel):
    """
    Returned by POST /auth/otp/verify.

    Exactly one of `token` or `registration_token` is set:
    - Existing user: is_new_user=False, token=<30-day session JWT>, registration_token=None
    - New user:      is_new_user=True,  token=None, registration_token=<15-min JWT>
    """
    is_new_user: bool
    token: str | None = None                # 30-day session JWT (existing users)
    registration_token: str | None = None   # 15-min registration JWT (new users)


class RegisterIn(BaseModel):
    registration_token: str
    name: str = Field(min_length=1, max_length=255)
    course: str = Field(min_length=1, max_length=255)
    year_of_study: str = Field(min_length=1, max_length=32)


class SessionOut(BaseModel):
    token: str   # 30-day session JWT


# ---- Users ----

class UserOut(BaseModel):
    id: str
    email: str
    name: str
    is_admin: bool
    course: str | None
    year_of_study: str | None

    class Config:
        from_attributes = True


# ---- Courses ----

class CourseOut(BaseModel):
    id: str
    code: str
    title: str
    paper_count: int = 0
    au: float | None = None
    has_summary: bool = False         # description filled in
    pinned: bool = False              # starred by the current user
    crash_course_count: int = 0

    class Config:
        from_attributes = True


# ---- Tags ----

class TagOut(BaseModel):
    id: str
    name: str

    class Config:
        from_attributes = True


# ---- Papers ----

class PaperOut(BaseModel):
    id: str
    course_id: str
    course_code: str | None = None   # populated by single-paper GET; None in list responses
    academic_year: str
    semester: str
    exam_type: str
    title: str | None
    solved_by: str | None = None
    file_size: int
    uploaded_at: datetime
    tags: list[TagOut] = []

    class Config:
        from_attributes = True


# ---- Admin paper list ----

class AdminPaperOut(PaperOut):
    """PaperOut enriched with course_code — used in the admin paper list."""

    course_code: str


# ---- Admin stats dashboard ----

class AdminStatsOut(BaseModel):
    total_students: int
    total_courses: int
    total_papers: int
    total_comments: int
    open_corrections: int = 0
    pending_contributions: int = 0


# ---- Upload (admin) ----

class PresignUploadRequest(BaseModel):
    filename: str
    file_size: int = Field(gt=0)


class PresignUploadResponse(BaseModel):
    upload_url: str
    r2_key: str


class CreatePaperRequest(BaseModel):
    r2_key: str
    file_size: int = Field(gt=0)
    course_code: str
    course_title: str            # used to create the course if it doesn't exist
    academic_year: str
    semester: str
    exam_type: str = "Final"
    title: str | None = None
    solved_by: str | None = None # credit; None = anonymous
    tags: list[str] = []


# ---- View ----

class PaperViewResponse(BaseModel):
    view_url: str


# ---- Comments ----

class CommentCreate(BaseModel):
    body: str = Field(min_length=1, max_length=5000)
    parent_comment_id: str | None = None
    is_anonymous: bool = False


class CommentOut(BaseModel):
    id: str
    parent_comment_id: str | None
    body: str
    is_anonymous: bool
    is_deleted: bool
    author_name: str | None       # None when anonymous (peers can't see it)
    is_own: bool                  # whether the requesting user wrote it
    created_at: datetime
    replies: list["CommentOut"] = []


# ---- Corrections ----

IssueType = Literal["wrong_answer", "typo", "missing_step", "unclear", "page_issue", "other"]
AttachmentType = Literal["image/jpeg", "image/png", "image/webp"]
CorrectionStatus = Literal["open", "resolved"]


class CorrectionAttachmentPresignIn(BaseModel):
    content_type: AttachmentType
    file_size: int = Field(gt=0)


class CorrectionAttachmentPresignOut(BaseModel):
    upload_url: str
    attachment_key: str


class CorrectionCreate(BaseModel):
    paper_id: str
    issue_type: IssueType
    page: int | None = Field(default=None, ge=1, le=5000)
    question: str | None = Field(default=None, max_length=64)
    description: str = Field(min_length=1, max_length=5000)
    suggested_fix: str | None = Field(default=None, max_length=5000)
    attachment_key: str | None = None
    is_anonymous: bool = False


class CorrectionOut(BaseModel):
    """What the student gets back after submitting."""

    id: str
    status: CorrectionStatus
    created_at: datetime


class AdminCorrectionOut(BaseModel):
    id: str
    paper_id: str
    course_code: str
    academic_year: str
    semester: str
    exam_type: str
    paper_title: str | None
    issue_type: IssueType
    page: int | None
    question: str | None
    description: str
    suggested_fix: str | None
    has_attachment: bool
    is_anonymous: bool
    reporter_name: str | None    # None when anonymous
    reporter_email: str | None   # None when anonymous
    status: CorrectionStatus
    created_at: datetime
    resolved_at: datetime | None


class CorrectionStatusIn(BaseModel):
    status: CorrectionStatus


class AttachmentViewOut(BaseModel):
    url: str


# ---- Contributions ----

ContributionStatus = Literal["pending", "approved", "rejected"]


class ContributionPresignIn(BaseModel):
    filename: str
    file_size: int = Field(gt=0)


class ContributionPresignOut(BaseModel):
    upload_url: str
    r2_key: str


class ContributionCreate(BaseModel):
    r2_key: str
    file_size: int = Field(gt=0)
    course_code: str = Field(min_length=2, max_length=32)
    course_title: str = Field(min_length=1, max_length=255)
    academic_year: str = Field(pattern=r"^\d{4}/\d{4}$")
    semester: Literal["Sem 1", "Sem 2", "Special"]
    exam_type: Literal["Final", "Mid-term"]
    has_solution: bool = False
    credit_name: str | None = Field(default=None, max_length=255)   # None/blank = don't show a name
    notes: str | None = Field(default=None, max_length=2000)


class MyContributionOut(BaseModel):
    """What the student sees about their own submission."""

    id: str
    course_code: str
    academic_year: str
    semester: str
    exam_type: str
    has_solution: bool
    status: ContributionStatus
    review_note: str | None
    paper_id: str | None
    created_at: datetime


class AdminContributionOut(MyContributionOut):
    course_title: str
    credit_name: str | None
    notes: str | None
    file_size: int
    submitter_name: str
    submitter_email: str
    reviewed_at: datetime | None


class ContributionRejectIn(BaseModel):
    note: str | None = Field(default=None, max_length=1000)


class ContributionApproveOut(BaseModel):
    paper_id: str


# ---- Course summary ----

RelationKind = Literal["prereq", "coreq", "exclusive"]
SemesterName = Literal["Sem 1", "Sem 2", "Special"]
MaterialKind = Literal["pdf", "recording", "link"]


class RelationOut(BaseModel):
    code: str
    title: str | None    # None when the module isn't in the app
    exists: bool


class CrashMaterialOut(BaseModel):
    id: str
    kind: MaterialKind
    title: str
    url: str | None          # recordings / links
    file_size: int | None    # PDFs


class CrashCourseOut(BaseModel):
    id: str
    title: str
    academic_year: str | None
    semester: str | None
    held_on: date | None
    presenter: str | None
    materials: list[CrashMaterialOut]


class CourseDetailOut(BaseModel):
    id: str
    code: str
    title: str
    au: float | None
    description: str | None
    topics: list[str]
    assessment: str | None
    semesters_offered: list[str]
    prereq_note: str | None
    prerequisites: list[RelationOut]
    corequisites: list[RelationOut]
    exclusives: list[RelationOut]
    required_for: list[RelationOut]    # courses that list this one as a prerequisite
    pinned: bool = False
    paper_count: int
    crash_courses: list[CrashCourseOut]


class CourseUpsertIn(BaseModel):
    code: str | None = Field(default=None, max_length=32)   # required when creating
    title: str = Field(min_length=1, max_length=255)
    au: float | None = Field(default=None, ge=0, le=20)
    description: str | None = Field(default=None, max_length=10000)
    topics: list[str] = Field(default_factory=list, max_length=40)
    assessment: str | None = Field(default=None, max_length=2000)
    semesters_offered: list[SemesterName] = Field(default_factory=list)
    prereq_note: str | None = Field(default=None, max_length=1000)
    prerequisites: list[str] = Field(default_factory=list, max_length=20)
    corequisites: list[str] = Field(default_factory=list, max_length=20)
    exclusives: list[str] = Field(default_factory=list, max_length=20)


class CrashCourseIn(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    academic_year: str | None = Field(default=None, pattern=r"^\d{4}/\d{4}$")
    semester: SemesterName | None = None
    held_on: date | None = None
    presenter: str | None = Field(default=None, max_length=255)


class CrashMaterialPresignIn(BaseModel):
    filename: str
    file_size: int = Field(gt=0)


class CrashMaterialPresignOut(BaseModel):
    upload_url: str
    r2_key: str


class CrashMaterialIn(BaseModel):
    kind: MaterialKind
    title: str = Field(min_length=1, max_length=255)
    url: str | None = Field(default=None, max_length=2048)   # recording / link
    r2_key: str | None = None                                # pdf
    file_size: int | None = Field(default=None, gt=0)        # pdf


class PinOut(BaseModel):
    code: str
    pinned: bool
