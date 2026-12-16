from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.models import Course, Paper, PaperTag, Tag, User
from app.r2 import presign_get
from app.schemas import PaperOut, PaperViewResponse, TagOut

router = APIRouter(prefix="/papers", tags=["papers"])


@router.get("", response_model=list[PaperOut])
def list_papers(
    course_code: str = Query(...),
    tags: list[str] | None = Query(default=None, description="AND filter"),
    _user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    course = db.query(Course).filter(Course.code.ilike(course_code)).one_or_none()
    if course is None:
        raise HTTPException(404, "Course not found")

    stmt = select(Paper).where(Paper.course_id == course.id)

    # AND-filter on tags: paper must have every requested tag.
    if tags:
        for tag_name in tags:
            sub = (
                select(PaperTag.paper_id)
                .join(Tag, Tag.id == PaperTag.tag_id)
                # Tags keep the admin's original casing ("Year 1"), so match
                # case-insensitively (same rule the upload endpoint uses).
                .where(func.lower(Tag.name) == tag_name.lower())
            )
            stmt = stmt.where(Paper.id.in_(sub))

    stmt = stmt.order_by(Paper.academic_year.desc(), Paper.semester.desc())
    papers = db.execute(stmt).scalars().all()

    return [
        PaperOut(
            id=p.id,
            course_id=p.course_id,
            academic_year=p.academic_year,
            semester=p.semester,
            exam_type=p.exam_type,
            title=p.title,
            solved_by=p.solved_by,
            file_size=p.file_size,
            uploaded_at=p.uploaded_at,
            tags=[TagOut(id=t.id, name=t.name) for t in p.tags],
        )
        for p in papers
    ]


@router.get("/tags", response_model=list[TagOut])
def list_tags(
    course_code: str | None = Query(default=None, description="Scope tags to a specific course"),
    _user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Tags that exist, optionally scoped to one course (for the filter UI)."""
    stmt = (
        select(Tag)
        .join(PaperTag, PaperTag.tag_id == Tag.id)
        .join(Paper, Paper.id == PaperTag.paper_id)
    )
    if course_code:
        stmt = stmt.join(Course, Course.id == Paper.course_id).where(
            Course.code.ilike(course_code)
        )
    stmt = stmt.distinct().order_by(Tag.name)
    return db.execute(stmt).scalars().all()


@router.get("/{paper_id}", response_model=PaperOut)
def get_paper(
    paper_id: str,
    _user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Single paper — used by the viewer page to fetch metadata."""
    row = (
        db.query(Paper, Course)
        .join(Course, Course.id == Paper.course_id)
        .filter(Paper.id == paper_id)
        .one_or_none()
    )
    if row is None:
        raise HTTPException(404, "Paper not found")
    paper, course = row
    return PaperOut(
        id=paper.id,
        course_id=paper.course_id,
        course_code=course.code,
        academic_year=paper.academic_year,
        semester=paper.semester,
        exam_type=paper.exam_type,
        title=paper.title,
        solved_by=paper.solved_by,
        file_size=paper.file_size,
        uploaded_at=paper.uploaded_at,
        tags=[TagOut(id=t.id, name=t.name) for t in paper.tags],
    )


@router.get("/{paper_id}/view", response_model=PaperViewResponse)
def view_paper(
    paper_id: str,
    _user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Mint a short-lived presigned GET URL. Any logged-in NTU student may view."""
    paper = db.get(Paper, paper_id)
    if paper is None:
        raise HTTPException(404, "Paper not found")
    filename = f"{paper.course.code}-{paper.academic_year}.pdf".replace("/", "-")
    return PaperViewResponse(view_url=presign_get(paper.r2_key, filename=filename))
