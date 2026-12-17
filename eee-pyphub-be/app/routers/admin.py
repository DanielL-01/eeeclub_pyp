import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.config import get_settings
from app.db import get_db
from app.models import Comment, Contribution, Correction, Course, Paper, PaperTag, Tag, User
from app.r2 import presign_put, r2_delete
from app.schemas import (
    AdminPaperOut,
    AdminStatsOut,
    CreatePaperRequest,
    PaperOut,
    PresignUploadRequest,
    PresignUploadResponse,
    TagOut,
)

settings = get_settings()
router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/stats", response_model=AdminStatsOut)
def admin_stats(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Aggregate counts for the admin dashboard."""
    return AdminStatsOut(
        total_students=db.query(func.count(User.id)).filter(User.is_admin == False).scalar() or 0,  # noqa: E712
        total_courses=db.query(func.count(Course.id)).scalar() or 0,
        total_papers=db.query(func.count(Paper.id)).scalar() or 0,
        total_comments=db.query(func.count(Comment.id)).filter(Comment.is_deleted == False).scalar() or 0,  # noqa: E712
        open_corrections=db.query(func.count(Correction.id)).filter(Correction.status == "open").scalar() or 0,
        pending_contributions=db.query(func.count(Contribution.id)).filter(Contribution.status == "pending").scalar() or 0,
    )


@router.post("/uploads/presign", response_model=PresignUploadResponse)
def presign_upload(
    payload: PresignUploadRequest,
    _admin: User = Depends(require_admin),
):
    """Step 1 of upload: mint a presigned PUT URL for direct-to-R2 upload."""
    if not payload.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "Only PDF files are allowed")
    if payload.file_size > settings.max_upload_bytes:
        raise HTTPException(
            413, f"File too large (max {settings.max_upload_bytes // (1024 * 1024)} MB)"
        )
    key = f"papers/{uuid.uuid4()}.pdf"
    return PresignUploadResponse(upload_url=presign_put(key), r2_key=key)


@router.post("/papers", response_model=PaperOut)
def create_paper(
    payload: CreatePaperRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Step 2 of upload: after the browser PUT succeeds, record the paper.

    Creates the course on the fly if it doesn't exist, and reuses/creates tags.
    """
    if payload.file_size > settings.max_upload_bytes:
        raise HTTPException(413, "File too large")

    # Course: find-or-create by code.
    course = db.query(Course).filter(Course.code.ilike(payload.course_code)).one_or_none()
    if course is None:
        course = Course(
            code=payload.course_code.upper(),
            title=payload.course_title,
            created_by=admin.id,
        )
        db.add(course)
        db.flush()

    # Auto-generate a title from the paper's metadata if the caller didn't supply one.
    paper_title = payload.title or (
        f"{payload.course_code.upper()} {payload.exam_type}"
        f" — {payload.semester} {payload.academic_year}"
    )

    paper = Paper(
        course_id=course.id,
        academic_year=payload.academic_year,
        semester=payload.semester,
        exam_type=payload.exam_type,
        title=paper_title,
        solved_by=payload.solved_by or None,
        r2_key=payload.r2_key,
        file_size=payload.file_size,
        uploaded_by=admin.id,
    )
    db.add(paper)
    db.flush()

    # Tags: preserve the admin's casing; match case-insensitively to avoid duplicates.
    for raw in {t.strip() for t in payload.tags if t.strip()}:
        tag = db.query(Tag).filter(func.lower(Tag.name) == raw.lower()).one_or_none()
        if tag is None:
            tag = Tag(name=raw)
            db.add(tag)
            db.flush()
        db.add(PaperTag(paper_id=paper.id, tag_id=tag.id))

    db.commit()
    db.refresh(paper)
    return PaperOut(
        id=paper.id,
        course_id=paper.course_id,
        academic_year=paper.academic_year,
        semester=paper.semester,
        exam_type=paper.exam_type,
        title=paper.title,
        solved_by=paper.solved_by,
        file_size=paper.file_size,
        uploaded_at=paper.uploaded_at,
        tags=[TagOut(id=t.id, name=t.name) for t in paper.tags],
    )


@router.get("/papers", response_model=list[AdminPaperOut])
def list_all_papers(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """All papers across all courses, newest first. Admin-only view."""
    rows = (
        db.query(Paper, Course)
        .join(Course, Course.id == Paper.course_id)
        .order_by(Paper.uploaded_at.desc())
        .all()
    )
    return [
        AdminPaperOut(
            id=p.id,
            course_id=p.course_id,
            course_code=c.code,
            academic_year=p.academic_year,
            semester=p.semester,
            exam_type=p.exam_type,
            title=p.title,
            solved_by=p.solved_by,
            file_size=p.file_size,
            uploaded_at=p.uploaded_at,
            tags=[TagOut(id=t.id, name=t.name) for t in p.tags],
        )
        for p, c in rows
    ]


@router.delete("/papers/{paper_id}", status_code=204)
def delete_paper(
    paper_id: str,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    paper = db.get(Paper, paper_id)
    if paper is None:
        raise HTTPException(404, "Paper not found")
    r2_key = paper.r2_key
    # Correction rows go with the paper (ON DELETE CASCADE); their photos need removing from R2 too.
    photo_keys = [
        k for (k,) in db.query(Correction.attachment_key)
        .filter(Correction.paper_id == paper_id, Correction.attachment_key.isnot(None))
        .all()
    ]
    db.delete(paper)
    db.commit()
    for key in photo_keys:
        try:
            r2_delete(key)
        except Exception as exc:  # noqa: BLE001
            logging.getLogger(__name__).warning("R2 delete failed for %s: %s", key, exc)
    # Delete the file from R2 after the DB commit so the DB is always consistent.
    # If R2 deletion fails the object becomes orphaned — acceptable; log and continue.
    try:
        r2_delete(r2_key)
    except Exception as exc:  # noqa: BLE001
        logging.getLogger(__name__).warning("R2 delete failed for %s: %s", r2_key, exc)
