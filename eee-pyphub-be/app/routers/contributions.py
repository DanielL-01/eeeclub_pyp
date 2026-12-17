"""Contributions: students submit past year papers; admins review and publish them.

Students:  POST /contributions/uploads/presign   (PDF, direct-to-R2)
           POST /contributions
           GET  /contributions/mine
Admins:    GET    /admin/contributions?status=pending|approved|rejected
           GET    /admin/contributions/{id}/view
           POST   /admin/contributions/{id}/approve   → creates the Paper
           POST   /admin/contributions/{id}/reject    {note}
           DELETE /admin/contributions/{id}           (not for approved ones)
"""

import logging
import re
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import current_user, require_admin
from app.config import get_settings
from app.db import get_db
from app.models import Contribution, Course, Paper, User
from app.r2 import presign_get, presign_put, r2_delete
from app.schemas import (
    AdminContributionOut,
    ContributionApproveOut,
    ContributionCreate,
    ContributionPresignIn,
    ContributionPresignOut,
    ContributionRejectIn,
    MyContributionOut,
)

settings = get_settings()
router = APIRouter(tags=["contributions"])
log = logging.getLogger(__name__)

RATE_LIMIT_COUNT = 5                    # max submissions per user…
RATE_LIMIT_WINDOW = timedelta(hours=1)  # …per hour
# Only keys minted by the presign endpoint below may be submitted.
_KEY_RE = re.compile(r"^contributions/[0-9a-f-]{36}\.pdf$")
_CODE_RE = re.compile(r"^[A-Z]{1,4}\d{3,4}[A-Z]?$")   # e.g. EE2101, IE2104, MA1508E


# ── Students ─────────────────────────────────────────────────────────────────

@router.post("/contributions/uploads/presign", response_model=ContributionPresignOut)
def presign_contribution(
    payload: ContributionPresignIn,
    _user: User = Depends(current_user),
):
    if not payload.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "Only PDF files are allowed")
    if payload.file_size > settings.max_upload_bytes:
        raise HTTPException(413, f"File too large (max {settings.max_upload_bytes // (1024 * 1024)} MB)")
    key = f"contributions/{uuid.uuid4()}.pdf"
    return ContributionPresignOut(upload_url=presign_put(key), r2_key=key)


@router.post("/contributions", response_model=MyContributionOut, status_code=201)
def create_contribution(
    payload: ContributionCreate,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    if not _KEY_RE.match(payload.r2_key):
        raise HTTPException(400, "Invalid upload")
    if payload.file_size > settings.max_upload_bytes:
        raise HTTPException(413, "File too large")
    code = payload.course_code.strip().upper().replace(" ", "")
    if not _CODE_RE.match(code):
        raise HTTPException(422, "Course code should look like EE2101")

    since = datetime.now(timezone.utc) - RATE_LIMIT_WINDOW
    recent = (
        db.query(func.count(Contribution.id))
        .filter(Contribution.user_id == user.id, Contribution.created_at >= since)
        .scalar()
        or 0
    )
    if recent >= RATE_LIMIT_COUNT:
        raise HTTPException(429, "You've submitted a lot in the last hour. Please try again later.")

    # Use the existing course's title when the code is already known.
    existing = db.query(Course).filter(Course.code.ilike(code)).one_or_none()
    credit = (payload.credit_name or "").strip() or None

    c = Contribution(
        user_id=user.id,
        course_code=existing.code if existing else code,
        course_title=existing.title if existing else payload.course_title.strip(),
        academic_year=payload.academic_year,
        semester=payload.semester,
        exam_type=payload.exam_type,
        has_solution=payload.has_solution,
        # A name is only ever shown as "Solved by", so it only applies to solutions.
        credit_name=credit if payload.has_solution else None,
        notes=(payload.notes or "").strip() or None,
        r2_key=payload.r2_key,
        file_size=payload.file_size,
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return _mine(c)


@router.get("/contributions/mine", response_model=list[MyContributionOut])
def my_contributions(
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Contribution)
        .filter(Contribution.user_id == user.id)
        .order_by(Contribution.created_at.desc())
        .all()
    )
    return [_mine(c) for c in rows]


def _mine(c: Contribution) -> MyContributionOut:
    return MyContributionOut(
        id=c.id,
        course_code=c.course_code,
        academic_year=c.academic_year,
        semester=c.semester,
        exam_type=c.exam_type,
        has_solution=c.has_solution,
        status=c.status,
        review_note=c.review_note,
        paper_id=c.paper_id,
        created_at=c.created_at,
    )


# ── Admins ───────────────────────────────────────────────────────────────────

def _admin_out(c: Contribution, u: User) -> AdminContributionOut:
    return AdminContributionOut(
        **_mine(c).model_dump(),
        course_title=c.course_title,
        credit_name=c.credit_name,
        notes=c.notes,
        file_size=c.file_size,
        submitter_name=u.name,
        submitter_email=u.email,
        reviewed_at=c.reviewed_at,
    )


def _get(db: Session, contribution_id: str) -> tuple[Contribution, User]:
    row = (
        db.query(Contribution, User)
        .join(User, User.id == Contribution.user_id)
        .filter(Contribution.id == contribution_id)
        .one_or_none()
    )
    if row is None:
        raise HTTPException(404, "Contribution not found")
    return row


@router.get("/admin/contributions", response_model=list[AdminContributionOut])
def list_contributions(
    status: str | None = Query(default=None, pattern="^(pending|approved|rejected)$"),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(Contribution, User).join(User, User.id == Contribution.user_id)
    if status:
        q = q.filter(Contribution.status == status)
    return [_admin_out(c, u) for c, u in q.order_by(Contribution.created_at.desc()).all()]


@router.get("/admin/contributions/{contribution_id}/view")
def view_contribution(
    contribution_id: str,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    c, _ = _get(db, contribution_id)
    filename = f"{c.course_code}-{c.academic_year}-submission.pdf".replace("/", "-")
    return {"view_url": presign_get(c.r2_key, filename=filename)}


@router.post("/admin/contributions/{contribution_id}/approve", response_model=ContributionApproveOut)
def approve_contribution(
    contribution_id: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Publish the submission as a Paper (same rules as an admin upload)."""
    c, _ = _get(db, contribution_id)
    if c.status == "approved" and c.paper_id:
        raise HTTPException(409, "Already approved")

    course = db.query(Course).filter(Course.code.ilike(c.course_code)).one_or_none()
    if course is None:
        course = Course(code=c.course_code.upper(), title=c.course_title, created_by=admin.id)
        db.add(course)
        db.flush()

    paper = Paper(
        course_id=course.id,
        academic_year=c.academic_year,
        semester=c.semester,
        exam_type=c.exam_type,
        # Same automatic title format as POST /admin/papers.
        title=f"{course.code.upper()} {c.exam_type} — {c.semester} {c.academic_year}",
        solved_by=c.credit_name if c.has_solution else None,
        r2_key=c.r2_key,   # reuse the uploaded file; nothing is copied
        file_size=c.file_size,
        uploaded_by=c.user_id,
    )
    db.add(paper)
    db.flush()

    c.status = "approved"
    c.paper_id = paper.id
    c.review_note = None
    c.reviewed_by = admin.id
    c.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    return ContributionApproveOut(paper_id=paper.id)


@router.post("/admin/contributions/{contribution_id}/reject", response_model=AdminContributionOut)
def reject_contribution(
    contribution_id: str,
    payload: ContributionRejectIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    c, u = _get(db, contribution_id)
    if c.status == "approved":
        raise HTTPException(409, "Already published. Delete the paper from All papers instead.")
    c.status = "rejected"
    c.review_note = (payload.note or "").strip() or None
    c.reviewed_by = admin.id
    c.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(c)
    return _admin_out(c, u)


@router.delete("/admin/contributions/{contribution_id}", status_code=204)
def delete_contribution(
    contribution_id: str,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    c, _ = _get(db, contribution_id)
    if c.status == "approved" and c.paper_id:
        # The file now belongs to a published paper.
        raise HTTPException(409, "Already published. Delete the paper from All papers instead.")
    key = c.r2_key
    db.delete(c)
    db.commit()
    try:
        r2_delete(key)
    except Exception as exc:  # noqa: BLE001 — orphaned object is acceptable
        log.warning("R2 delete failed for %s: %s", key, exc)
