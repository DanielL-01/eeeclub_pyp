"""Admin: course summary details, relations, crash course sessions and materials."""

import logging
import re
import uuid
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.config import get_settings
from app.db import get_db
from app.models import Course, CourseRelation, CrashCourse, CrashMaterial, Paper, User
from app.r2 import presign_put, r2_delete
from app.routers.courses import get_course_details
from app.schemas import (
    CourseDetailOut,
    CourseUpsertIn,
    CrashCourseIn,
    CrashMaterialIn,
    CrashMaterialOut,
    CrashMaterialPresignIn,
    CrashMaterialPresignOut,
)

settings = get_settings()
router = APIRouter(prefix="/admin", tags=["admin-courses"])
log = logging.getLogger(__name__)

_CODE_RE = re.compile(r"^[A-Z]{1,4}\d{3,4}[A-Z]?$")
_KEY_RE = re.compile(r"^crash/[0-9a-f-]{36}\.pdf$")


def _norm_code(raw: str) -> str:
    code = raw.strip().upper().replace(" ", "")
    if not _CODE_RE.match(code):
        raise HTTPException(422, f"'{raw}' doesn't look like a course code (e.g. EE2101)")
    return code


def _course(db: Session, code: str) -> Course:
    c = db.query(Course).filter(Course.code.ilike(code)).one_or_none()
    if c is None:
        raise HTTPException(404, "Course not found")
    return c


def _clean(s: str | None) -> str | None:
    s = (s or "").strip()
    return s or None


def _safe_delete(keys: list[str]) -> None:
    for k in keys:
        try:
            r2_delete(k)
        except Exception as exc:  # noqa: BLE001 — orphaned object is acceptable
            log.warning("R2 delete failed for %s: %s", k, exc)


# ── Courses ──────────────────────────────────────────────────────────────────

def _apply(db: Session, course: Course, payload: CourseUpsertIn) -> None:
    course.title = payload.title.strip()
    course.au = payload.au
    course.description = _clean(payload.description)
    topics = [t.strip() for t in payload.topics if t.strip()]
    course.topics = list(dict.fromkeys(topics)) or None   # de-dupe, keep order
    course.assessment = _clean(payload.assessment)
    course.semesters_offered = sorted(set(payload.semesters_offered)) or None
    course.prereq_note = _clean(payload.prereq_note)

    db.query(CourseRelation).filter(CourseRelation.course_id == course.id).delete()
    for kind, codes in (
        ("prereq", payload.prerequisites),
        ("coreq", payload.corequisites),
        ("exclusive", payload.exclusives),
    ):
        seen: list[str] = []
        for raw in codes:
            code = _norm_code(raw)
            if code == course.code.upper() or code in seen:
                continue
            seen.append(code)
            db.add(CourseRelation(course_id=course.id, kind=kind, related_code=code, position=len(seen)))


@router.post("/courses", response_model=CourseDetailOut, status_code=201)
def create_course(
    payload: CourseUpsertIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if not payload.code:
        raise HTTPException(422, "Course code is required")
    code = _norm_code(payload.code)
    if db.query(Course).filter(Course.code.ilike(code)).one_or_none():
        raise HTTPException(409, f"{code} already exists")
    course = Course(code=code, title=payload.title.strip(), created_by=admin.id)
    db.add(course)
    db.flush()
    _apply(db, course, payload)
    db.commit()
    return get_course_details(code, admin, db)


@router.put("/courses/{code}", response_model=CourseDetailOut)
def update_course(
    code: str,
    payload: CourseUpsertIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    course = _course(db, code)
    _apply(db, course, payload)
    db.commit()
    return get_course_details(course.code, admin, db)


@router.delete("/courses/{code}", status_code=204)
def delete_course(
    code: str,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    course = _course(db, code)
    if db.query(func.count(Paper.id)).filter(Paper.course_id == course.id).scalar():
        raise HTTPException(409, "This course still has papers. Delete them from All papers first.")
    keys = [
        k
        for (k,) in db.query(CrashMaterial.r2_key)
        .join(CrashCourse, CrashCourse.id == CrashMaterial.session_id)
        .filter(CrashCourse.course_id == course.id, CrashMaterial.r2_key.isnot(None))
        .all()
    ]
    db.delete(course)   # relations, sessions and materials cascade in the database
    db.commit()
    _safe_delete(keys)


# ── Crash course sessions ────────────────────────────────────────────────────

@router.post("/courses/{code}/crash-courses", status_code=201)
def create_session(
    code: str,
    payload: CrashCourseIn,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    course = _course(db, code)
    s = CrashCourse(
        course_id=course.id,
        title=payload.title.strip(),
        academic_year=payload.academic_year,
        semester=payload.semester,
        held_on=payload.held_on,
        presenter=_clean(payload.presenter),
    )
    db.add(s)
    db.commit()
    return {"id": s.id}


@router.put("/crash-courses/{session_id}", status_code=204)
def update_session(
    session_id: str,
    payload: CrashCourseIn,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    s = db.get(CrashCourse, session_id)
    if s is None:
        raise HTTPException(404, "Crash course not found")
    s.title = payload.title.strip()
    s.academic_year = payload.academic_year
    s.semester = payload.semester
    s.held_on = payload.held_on
    s.presenter = _clean(payload.presenter)
    db.commit()


@router.delete("/crash-courses/{session_id}", status_code=204)
def delete_session(
    session_id: str,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    s = db.get(CrashCourse, session_id)
    if s is None:
        raise HTTPException(404, "Crash course not found")
    keys = [m.r2_key for m in s.materials if m.r2_key]
    db.delete(s)
    db.commit()
    _safe_delete(keys)


# ── Materials ────────────────────────────────────────────────────────────────

@router.post("/crash-materials/presign", response_model=CrashMaterialPresignOut)
def presign_material(
    payload: CrashMaterialPresignIn,
    _admin: User = Depends(require_admin),
):
    if not payload.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "Only PDF files are allowed")
    if payload.file_size > settings.max_upload_bytes:
        raise HTTPException(413, f"File too large (max {settings.max_upload_bytes // (1024 * 1024)} MB)")
    key = f"crash/{uuid.uuid4()}.pdf"
    return CrashMaterialPresignOut(upload_url=presign_put(key), r2_key=key)


@router.post("/crash-courses/{session_id}/materials", response_model=CrashMaterialOut, status_code=201)
def add_material(
    session_id: str,
    payload: CrashMaterialIn,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    s = db.get(CrashCourse, session_id)
    if s is None:
        raise HTTPException(404, "Crash course not found")

    if payload.kind == "pdf":
        if not payload.r2_key or not _KEY_RE.match(payload.r2_key) or not payload.file_size:
            raise HTTPException(400, "Upload the PDF first")
        if payload.file_size > settings.max_upload_bytes:
            raise HTTPException(413, "File too large")
        url = None
    else:
        url = (payload.url or "").strip()
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise HTTPException(422, "Enter a full link starting with https://")

    position = (db.query(func.max(CrashMaterial.position)).filter(CrashMaterial.session_id == s.id).scalar() or 0) + 1
    m = CrashMaterial(
        session_id=s.id,
        kind=payload.kind,
        title=payload.title.strip(),
        r2_key=payload.r2_key if payload.kind == "pdf" else None,
        file_size=payload.file_size if payload.kind == "pdf" else None,
        url=url,
        position=position,
    )
    db.add(m)
    db.commit()
    return CrashMaterialOut(id=m.id, kind=m.kind, title=m.title, url=m.url, file_size=m.file_size)


@router.delete("/crash-materials/{material_id}", status_code=204)
def delete_material(
    material_id: str,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    m = db.get(CrashMaterial, material_id)
    if m is None:
        raise HTTPException(404, "Material not found")
    key = m.r2_key
    db.delete(m)
    db.commit()
    if key:
        _safe_delete([key])
