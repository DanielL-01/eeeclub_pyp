"""Authentication helpers.

Identity is verified once at POST /auth/otp/verify (email OTP challenge). After
that the app uses its own session JWT (HS256, APP_JWT_SECRET, sub=user_id, 30 days).
New users also receive a short-lived registration JWT (sub=email, type=registration)
that gates profile completion at POST /auth/register.

`current_user` validates our session JWT locally (no external service) and loads
the user from the DB so `is_admin` is always fresh — admin revocation takes effect
on the next request.
"""

from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import User

settings = get_settings()


# ---------------------------------------------------------------------------
# Session token (sub = user_id, 30 days)
# ---------------------------------------------------------------------------

def mint_session_token(user_id: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "type": "session",
        "iat": now,
        "exp": now + timedelta(seconds=settings.app_jwt_ttl),
    }
    return jwt.encode(payload, settings.app_jwt_secret, algorithm="HS256")


def current_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    """Validate our session token (local, no external service) and load the user."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing bearer token")

    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, settings.app_jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, f"Invalid session: {exc}") from exc

    # Registration tokens must never be accepted as session tokens.
    if payload.get("type") == "registration":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token is not a session token")

    user = db.get(User, payload.get("sub"))
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User no longer exists")
    return user


def require_admin(user: User = Depends(current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin only")
    return user


# ---------------------------------------------------------------------------
# Registration token (sub = email, type = "registration", 15 min)
# Gating step between OTP verification and profile completion for new users.
# ---------------------------------------------------------------------------

def mint_registration_token(email: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": email,
        "type": "registration",
        "iat": now,
        "exp": now + timedelta(seconds=settings.registration_token_ttl),
    }
    return jwt.encode(payload, settings.app_jwt_secret, algorithm="HS256")


def validate_registration_token(token: str) -> str:
    """Decode and validate a registration token. Returns the email on success."""
    try:
        payload = jwt.decode(token, settings.app_jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, f"Invalid or expired registration token: {exc}"
        ) from exc

    if payload.get("type") != "registration":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token is not a registration token")

    email = payload.get("sub")
    if not email:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token payload")
    return email
