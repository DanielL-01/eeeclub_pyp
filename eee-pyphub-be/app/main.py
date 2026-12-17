from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from mangum import Mangum

from app.auth import current_user
from app.config import get_settings
from app.models import User
from app.routers import admin, admin_courses, auth_router, comments, contributions, corrections, courses, papers
from app.schemas import UserOut

settings = get_settings()

app = FastAPI(title="EEE PYP Hub API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router)
app.include_router(courses.router)
app.include_router(courses.materials_router)
app.include_router(papers.router)
app.include_router(comments.router)
app.include_router(corrections.router)
app.include_router(contributions.router)
app.include_router(admin.router)
app.include_router(admin_courses.router)


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    """Returns the current NTU user (also tells the frontend if they're admin)."""
    return user


# AWS Lambda entrypoint (referenced by template.yaml as app.main.handler)
handler = Mangum(app)
