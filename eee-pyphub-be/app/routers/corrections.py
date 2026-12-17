"""Corrections: students report wrong answers / typos in a paper; admins triage them.

Students:  POST /corrections/attachments/presign   (optional photo, direct-to-R2)
           POST /corrections
Admins:    GET    /admin/corrections?status=open|resolved
           GET    /admin/corrections/{id}/attachment
           PATCH  /admin/corrections/{id}   {status}
           DELETE /admin/corrections/{id}
"""

import logging
import re
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import current_user, require_admin
from app.db import get_db
from app.models import Correction, Course, Paper, User
from app.r2 import presign_get_attachment, presign_put, r2_delete
from app.schemas import (
    AdminCorrectionOut,
    AttachmentViewOut,
    CorrectionAttachmentPresignIn,
    CorrectionAttachmentPresignOut,
    CorrectionCreate,
    CorrectionOut,
    CorrectionStatusIn,
)

router = APIRouter(tags=["corrections"])
log = logging.getLogger(__name__)

MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024   # 5 MB; the browser downsizes photos before upload
RATE_LIMIT_COUNT = 10                     # max reports per user…
RATE_LIMIT_WINDOW = timedelta(minutes=10) # …per window
_EXT = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
# Only keys minted by the presign endpoint below may be attached (never a paper PDF key).
_KEY_RE = re.compile(r"^corrections/[0-9a-f-]{36}\.(jpg|png|webp)$")


# ── Students ─────────────────────────────────────────────────────────────────

@router.post("/corrections/attachments/presign", response_model=CorrectionAttachmentPresignOut)
def presign_attachment(
    payload: CorrectionAttachmentPresignIn,
    _user: User = Depends(current_user),
):
    if payload.file_size > MAX_ATTACHMENT_BYTES:
        raise HTTPException(413, "Photo too large (max 5 MB)")
    key = f"corrections/{uuid.uuid4()}.{_EXT[payload.content_type]}"
    return CorrectionAttachmentPresignOut(
        upload_url=presign_put(key, content_type=payload.content_type),
        attachment_key=key,
    )


@router.post("/corrections", response_model=CorrectionOut, status_code=201)
def create_correction(
    payload: CorrectionCreate,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    if db.get(Paper, payload.paper_id) is None:
        raise HTTPException(404, "Paper not found")
    if payload.attachment_key is not None and not _KEY_RE.match(payload.attachment_key):
        raise HTTPException(400, "Invalid attachment")

    since = datetime.now(timezone.utc) - RATE_LIMIT_WINDOW
    recent = (
        db.query(func.count(Correction.id))
        .filter(Correction.user_id == user.id, Correction.created_at >= since)
        .scalar()
        or 0
    )
    if recent >= RATE_LIMIT_COUNT:
        raise HTTPException(429, "Too many reports in a short time. Please try again in a few minutes.")

    def clean(s: str | None) -> str | None:
        s = (s or "").strip()
        return s or None

    c = Correction(
        paper_id=payload.paper_id,
        user_id=user.id,
        is_anonymous=payload.is_anonymous,
        issue_type=payload.issue_type,
        page=payload.page,
        question=clean(payload.question),
        description=payload.description.strip(),
        suggested_fix=clean(payload.suggested_fix),
        attachment_key=payload.attachment_key,
    )
    if not c.description:
        raise HTTPException(422, "Describe what's wrong")
    db.add(c)
    db.commit()
    db.refresh(c)
    return CorrectionOut(id=c.id, status=c.status, created_at=c.created_at)


# ── Admins ───────────────────────────────────────────────────────────────────

def _to_admin_out(c: Correction, p: Paper, course: Course, reporter: User) -> AdminCorrectionOut:
    return AdminCorrectionOut(
        id=c.id,
        paper_id=p.id,
        course_code=course.code,
        academic_year=p.academic_year,
        semester=p.semester,
        exam_type=p.exam_type,
        paper_title=p.title,
        issue_type=c.issue_type,
        page=c.page,
        question=c.question,
        description=c.description,
        suggested_fix=c.suggested_fix,
        has_attachment=c.attachment_key is not None,
        is_anonymous=c.is_anonymous,
        reporter_name=None if c.is_anonymous else reporter.name,
        reporter_email=None if c.is_anonymous else reporter.email,
        status=c.status,
        created_at=c.created_at,
        resolved_at=c.resolved_at,
    )


@router.get("/admin/corrections", response_model=list[AdminCorrectionOut])
def list_corrections(
    status: str | None = Query(default=None, pattern="^(open|resolved)$"),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Newest first. Optional status filter."""
    q = (
        db.query(Correction, Paper, Course, User)
        .join(Paper, Paper.id == Correction.paper_id)
        .join(Course, Course.id == Paper.course_id)
        .join(User, User.id == Correction.user_id)
    )
    if status:
        q = q.filter(Correction.status == status)
    rows = q.order_by(Correction.created_at.desc()).all()
    return [_to_admin_out(c, p, course, u) for c, p, course, u in rows]


@router.get("/admin/corrections/{correction_id}/attachment", response_model=AttachmentViewOut)
def view_attachment(
    correction_id: str,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    c = db.get(Correction, correction_id)
    if c is None or not c.attachment_key:
        raise HTTPException(404, "No attachment")
    return AttachmentViewOut(url=presign_get_attachment(c.attachment_key))


@router.patch("/admin/corrections/{correction_id}", response_model=AdminCorrectionOut)
def set_status(
    correction_id: str,
    payload: CorrectionStatusIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = (
        db.query(Correction, Paper, Course, User)
        .join(Paper, Paper.id == Correction.paper_id)
        .join(Course, Course.id == Paper.course_id)
        .join(User, User.id == Correction.user_id)
        .filter(Correction.id == correction_id)
        .one_or_none()
    )
    if row is None:
        raise HTTPException(404, "Correction not found")
    c, p, course, reporter = row
    c.status = payload.status
    if payload.status == "resolved":
        c.resolved_at = datetime.now(timezone.utc)
        c.resolved_by = admin.id
    else:
        c.resolved_at = None
        c.resolved_by = None
    db.commit()
    db.refresh(c)
    return _to_admin_out(c, p, course, reporter)


@router.delete("/admin/corrections/{correction_id}", status_code=204)
def delete_correction(
    correction_id: str,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    c = db.get(Correction, correction_id)
    if c is None:
        raise HTTPException(404, "Correction not found")
    key = c.attachment_key
    db.delete(c)
    db.commit()
    if key:
        try:
            r2_delete(key)
        except Exception as exc:  # noqa: BLE001 — orphaned object is acceptable
            log.warning("R2 delete failed for %s: %s", key, exc)
