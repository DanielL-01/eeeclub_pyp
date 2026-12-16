from datetime import datetime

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
    - Existing user: is_new_user=False, token=<7-day session JWT>, registration_token=None
    - New user:      is_new_user=True,  token=None, registration_token=<15-min JWT>
    """
    is_new_user: bool
    token: str | None = None                # 7-day session JWT (existing users)
    registration_token: str | None = None   # 15-min registration JWT (new users)


class RegisterIn(BaseModel):
    registration_token: str
    name: str = Field(min_length=1, max_length=255)
    course: str = Field(min_length=1, max_length=255)
    year_of_study: str = Field(min_length=1, max_length=32)


class SessionOut(BaseModel):
    token: str   # 7-day session JWT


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
