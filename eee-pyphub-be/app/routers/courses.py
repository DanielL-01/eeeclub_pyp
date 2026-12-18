from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.models import Course, CourseRelation, CrashCourse, CrashMaterial, Paper, PinnedCourse, User
from app.r2 import presign_get
from app.schemas import (
    CourseDetailOut,
    CourseOut,
    CrashCourseOut,
    CrashMaterialOut,
    PinOut,
    RelationOut,
)

router = APIRouter(prefix="/courses", tags=["courses"])


def _is_pinned(db: Session, user: User, course: Course) -> bool:
    return db.get(PinnedCourse, (user.id, course.id)) is not None


def _course_out(course: Course, paper_count: int, crash_count: int, pinned: bool = False) -> CourseOut:
    return CourseOut(
        id=course.id,
        code=course.code,
        title=course.title,
        paper_count=paper_count,
        au=float(course.au) if course.au is not None else None,
        has_summary=bool((course.description or "").strip()),
        crash_course_count=crash_count,
        pinned=pinned,
    )


@router.get("", response_model=list[CourseOut])
def list_courses(
    q: str | None = Query(default=None, description="search by code or title"),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Free browse + simple Postgres ILIKE search over course code / title."""
    papers_sq = (
        select(Paper.course_id, func.count(Paper.id).label("cnt")).group_by(Paper.course_id).subquery()
    )
    crash_sq = (
        select(CrashCourse.course_id, func.count(CrashCourse.id).label("cnt"))
        .group_by(CrashCourse.course_id)
        .subquery()
    )
    pins_sq = select(PinnedCourse.course_id).where(PinnedCourse.user_id == user.id).subquery()
    stmt = (
        select(
            Course,
            func.coalesce(papers_sq.c.cnt, 0),
            func.coalesce(crash_sq.c.cnt, 0),
            pins_sq.c.course_id.is_not(None),
        )
        .outerjoin(papers_sq, Course.id == papers_sq.c.course_id)
        .outerjoin(crash_sq, Course.id == crash_sq.c.course_id)
        .outerjoin(pins_sq, Course.id == pins_sq.c.course_id)
    )
    if q:
        like = f"%{q}%"
        stmt = stmt.where(Course.code.ilike(like) | Course.title.ilike(like))
    stmt = stmt.order_by(Course.code)
    return [_course_out(c, pc, cc, bool(pinned)) for c, pc, cc, pinned in db.execute(stmt).all()]


@router.get("/{code}", response_model=CourseOut)
def get_course(
    code: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    course = db.query(Course).filter(Course.code.ilike(code)).one_or_none()
    if course is None:
        raise HTTPException(404, "Course not found")
    pc = db.query(func.count(Paper.id)).filter(Paper.course_id == course.id).scalar() or 0
    cc = db.query(func.count(CrashCourse.id)).filter(CrashCourse.course_id == course.id).scalar() or 0
    return _course_out(course, pc, cc, _is_pinned(db, user, course))


@router.put("/{code}/pin", response_model=PinOut)
def pin_course(code: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Star a course for the current user (idempotent)."""
    course = db.query(Course).filter(Course.code.ilike(code)).one_or_none()
    if course is None:
        raise HTTPException(404, "Course not found")
    if not _is_pinned(db, user, course):
        db.add(PinnedCourse(user_id=user.id, course_id=course.id))
        db.commit()
    return PinOut(code=course.code, pinned=True)


@router.delete("/{code}/pin", response_model=PinOut)
def unpin_course(code: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Remove the star (idempotent)."""
    course = db.query(Course).filter(Course.code.ilike(code)).one_or_none()
    if course is None:
        raise HTTPException(404, "Course not found")
    db.query(PinnedCourse).filter(PinnedCourse.user_id == user.id, PinnedCourse.course_id == course.id).delete()
    db.commit()
    return PinOut(code=course.code, pinned=False)


@router.get("/{code}/details", response_model=CourseDetailOut)
def get_course_details(
    code: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Everything the Course Summary page shows."""
    course = db.query(Course).filter(Course.code.ilike(code)).one_or_none()
    if course is None:
        raise HTTPException(404, "Course not found")

    relations = (
        db.query(CourseRelation)
        .filter(CourseRelation.course_id == course.id)
        .order_by(CourseRelation.kind, CourseRelation.position)
        .all()
    )
    codes = {r.related_code.upper() for r in relations}
    titles = {
        c.code.upper(): c.title
        for c in (db.query(Course).filter(func.upper(Course.code).in_(codes)).all() if codes else [])
    }

    def rel(kind: str) -> list[RelationOut]:
        return [
            RelationOut(
                code=r.related_code.upper(),
                title=titles.get(r.related_code.upper()),
                exists=r.related_code.upper() in titles,
            )
            for r in relations
            if r.kind == kind
        ]

    # Reverse lookup: courses that list this one as a prerequisite.
    required_for = [
        RelationOut(code=c_code.upper(), title=c_title, exists=True)
        for c_code, c_title in (
            db.query(Course.code, Course.title)
            .join(CourseRelation, CourseRelation.course_id == Course.id)
            .filter(CourseRelation.kind == "prereq", func.upper(CourseRelation.related_code) == course.code.upper())
            .order_by(Course.code)
            .distinct()
            .all()
        )
    ]

    sessions = (
        db.query(CrashCourse)
        .filter(CrashCourse.course_id == course.id)
        .order_by(
            CrashCourse.academic_year.desc().nullslast(),
            CrashCourse.held_on.desc().nullslast(),
            CrashCourse.created_at.desc(),
        )
        .all()
    )
    paper_count = db.query(func.count(Paper.id)).filter(Paper.course_id == course.id).scalar() or 0

    return CourseDetailOut(
        id=course.id,
        code=course.code,
        title=course.title,
        au=float(course.au) if course.au is not None else None,
        description=course.description,
        topics=list(course.topics or []),
        assessment=course.assessment,
        semesters_offered=list(course.semesters_offered or []),
        prereq_note=course.prereq_note,
        prerequisites=rel("prereq"),
        corequisites=rel("coreq"),
        exclusives=rel("exclusive"),
        required_for=required_for,
        pinned=_is_pinned(db, user, course),
        paper_count=paper_count,
        crash_courses=[
            CrashCourseOut(
                id=s.id,
                title=s.title,
                academic_year=s.academic_year,
                semester=s.semester,
                held_on=s.held_on,
                presenter=s.presenter,
                materials=[
                    CrashMaterialOut(id=m.id, kind=m.kind, title=m.title, url=m.url, file_size=m.file_size)
                    for m in s.materials
                ],
            )
            for s in sessions
        ],
    )


# Crash course PDFs open in the in-app viewer, same as papers.
materials_router = APIRouter(prefix="/crash-materials", tags=["courses"])


@materials_router.get("/{material_id}")
def get_material(
    material_id: str,
    _user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Metadata for the material viewer page (title, course, session)."""
    m = db.get(CrashMaterial, material_id)
    if m is None:
        raise HTTPException(404, "Material not found")
    s = m.session
    course = db.get(Course, s.course_id)
    return {
        "id": m.id,
        "kind": m.kind,
        "title": m.title,
        "file_size": m.file_size,
        "url": m.url,
        "course_code": course.code if course else None,
        "course_title": course.title if course else None,
        "session_title": s.title,
        "academic_year": s.academic_year,
        "semester": s.semester,
    }


@materials_router.get("/{material_id}/view")
def view_material(
    material_id: str,
    _user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    m = db.get(CrashMaterial, material_id)
    if m is None or m.kind != "pdf" or not m.r2_key:
        raise HTTPException(404, "No PDF for this material")
    safe = "".join(ch if ch.isalnum() or ch in "-_ " else "-" for ch in m.title).strip() or "material"
    return {"view_url": presign_get(m.r2_key, filename=f"{safe}.pdf")}
