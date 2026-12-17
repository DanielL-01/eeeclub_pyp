"""Auth endpoints — email OTP flow.

POST /auth/otp/request  — send a 6-digit code to the user's NTU email
POST /auth/otp/verify   — verify the code; return a session or registration token
POST /auth/register     — complete new-user profile; return a session token
"""

import hashlib
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone

import resend
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import mint_session_token, mint_registration_token, validate_registration_token
from app.config import get_settings
from app.db import get_db
from app.models import OtpCode, User
from app.schemas import OtpRequestIn, OtpVerifyIn, OtpVerifyOut, RegisterIn, SessionOut

logger = logging.getLogger(__name__)
settings = get_settings()
router = APIRouter(prefix="/auth", tags=["auth"])

# Set the Resend API key once at module load (avoids per-request global mutation).
resend.api_key = settings.resend_api_key

_OTP_RATE_LIMIT_SECONDS = 60   # minimum gap between OTP requests for the same email


@router.post("/otp/request", status_code=204)
def request_otp(payload: OtpRequestIn, db: Session = Depends(get_db)):
    """Send a 6-digit OTP to the given @e.ntu.edu.sg address."""
    email = payload.email.lower().strip()

    if not email.endswith("@" + settings.allowed_email_domain):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            f"Only @{settings.allowed_email_domain} addresses are allowed.",
        )

    # Rate limit: one OTP request per 60 s per email.
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=_OTP_RATE_LIMIT_SECONDS)
    recent = (
        db.query(OtpCode)
        .filter(OtpCode.email == email, OtpCode.created_at > cutoff)
        .first()
    )
    if recent:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Please wait before requesting another code.",
        )

    # Generate, hash, and stage the OTP (flush but don't commit yet — if the
    # email send fails we roll back so the rate-limit row is never persisted).
    code = str(secrets.randbelow(1_000_000)).zfill(6)
    code_hash = hashlib.sha256(code.encode()).hexdigest()
    expires_at = datetime.now(timezone.utc) + timedelta(seconds=settings.otp_ttl)

    otp = OtpCode(email=email, code_hash=code_hash, expires_at=expires_at)
    db.add(otp)
    db.flush()   # assign DB-generated fields but hold the transaction open

    # Send via Resend — commit only after a successful send.
    try:
        resend.Emails.send({
            "from": settings.resend_from_email,
            "to": [email],
            "subject": "Your EEE PYP Hub sign-in code",
            "html": (
                "<p>Use this code to sign in to <strong>EEE PYP Hub</strong>:</p>"
                f"<p style='font-size:32px;letter-spacing:6px;font-weight:bold'>{code}</p>"
                f"<p>It expires in {settings.otp_ttl // 60} minutes. Do not share it.</p>"
            ),
        })
    except Exception as exc:
        logger.error("Resend delivery failed for %s: %s", email, exc)
        db.rollback()   # discard the OTP row so the 60 s rate limit doesn't fire on retry
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Failed to send email — please try again shortly.",
        ) from exc
    db.commit()


@router.post("/otp/verify", response_model=OtpVerifyOut)
def verify_otp(payload: OtpVerifyIn, db: Session = Depends(get_db)):
    """Verify the OTP code.

    Returns a 30-day session token for existing users, or a 15-min registration
    token for new users (to be exchanged at POST /auth/register after profile
    completion).
    """
    email = payload.email.lower().strip()
    now = datetime.now(timezone.utc)

    # Find the most recent valid, unexhausted OTP for this email.
    record = (
        db.query(OtpCode)
        .filter(
            OtpCode.email == email,
            OtpCode.expires_at > now,
            OtpCode.attempts < 5,
        )
        .order_by(OtpCode.created_at.desc())
        .first()
    )
    if record is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "No valid code — request a new one.",
        )

    # Check the code FIRST so a correct answer always succeeds, even on the 5th try.
    # Use hmac.compare_digest for timing-safe comparison.
    submitted_hash = hashlib.sha256(payload.code.encode()).hexdigest()

    if hmac.compare_digest(submitted_hash, record.code_hash):
        # Correct: consume the record.
        db.delete(record)
        db.commit()

        user = db.query(User).filter(User.email == email).first()
        if user is not None:
            return OtpVerifyOut(is_new_user=False, token=mint_session_token(user.id))
        return OtpVerifyOut(
            is_new_user=True,
            registration_token=mint_registration_token(email),
        )

    # Wrong code: increment attempts, then check if exhausted.
    record.attempts += 1
    if record.attempts >= 5:
        record.expires_at = now   # invalidate immediately
        db.commit()
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Too many incorrect attempts. Please request a new code.",
        )
    db.commit()
    remaining = 5 - record.attempts
    raise HTTPException(
        status.HTTP_400_BAD_REQUEST,
        f"Incorrect code. {remaining} attempt{'s' if remaining != 1 else ''} remaining.",
    )


@router.post("/register", response_model=SessionOut)
def register(payload: RegisterIn, db: Session = Depends(get_db)):
    """Complete a new user's profile and issue a session token.

    Requires the registration_token returned by POST /auth/otp/verify when
    is_new_user is True. Idempotent: if the user was already created (e.g. by a
    double-submit), returns a session token for the existing account.
    """
    email = validate_registration_token(payload.registration_token)

    # Guard against double-submit: if the user exists, just mint a session.
    existing = db.query(User).filter(User.email == email).first()
    if existing is not None:
        return SessionOut(token=mint_session_token(existing.id))

    user = User(
        email=email,
        name=payload.name,
        course=payload.course,
        year_of_study=payload.year_of_study,
        is_admin=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return SessionOut(token=mint_session_token(user.id))
