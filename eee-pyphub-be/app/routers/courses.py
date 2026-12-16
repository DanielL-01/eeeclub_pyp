from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.models import Course, Paper, User
from app.schemas import CourseOut

router = APIRouter(prefix="/courses", tags=["courses"])


@router.get("", response_model=list[CourseOut])
def list_courses(
    q: str | None = Query(default=None, description="search by code or title"),
    _user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Free browse + simple Postgres ILIKE search over course code / title."""
    count_sq = (
        select(Paper.course_id, func.count(Paper.id).label("cnt"))
        .group_by(Paper.course_id)
        .subquery()
    )
    stmt = select(Course, func.coalesce(count_sq.c.cnt, 0)).outerjoin(
        count_sq, Course.id == count_sq.c.course_id
    )
    if q:
        like = f"%{q}%"
        stmt = stmt.where(Course.code.ilike(like) | Course.title.ilike(like))
    stmt = stmt.order_by(Course.code)

    out: list[CourseOut] = []
    for course, cnt in db.execute(stmt).all():
        out.append(
            CourseOut(id=course.id, code=course.code, title=course.title, paper_count=cnt)
        )
    return out


@router.get("/{code}", response_model=CourseOut)
def get_course(
    code: str,
    _user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    from fastapi import HTTPException

    course = db.query(Course).filter(Course.code.ilike(code)).one_or_none()
    if course is None:
        raise HTTPException(404, "Course not found")
    cnt = db.query(func.count(Paper.id)).filter(Paper.course_id == course.id).scalar() or 0
    return CourseOut(id=course.id, code=course.code, title=course.title, paper_count=cnt)
