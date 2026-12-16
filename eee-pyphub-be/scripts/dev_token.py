"""Mint a local session token WITHOUT going through the OTP flow.

For local development only. Lets you exercise every endpoint (courses, papers,
comments, admin) with curl or the Swagger UI without needing a real NTU email.
The token is signed with the same APP_JWT_SECRET the API validates against.

Usage:
    python -m scripts.dev_token --email you@e.ntu.edu.sg --admin
    # copy the printed token, then in http://localhost:8000/docs click
    # "Authorize" and paste:  Bearer <token>
"""

import argparse

from app.auth import mint_session_token
from app.db import SessionLocal
from app.models import User


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--email", required=True)
    parser.add_argument("--admin", action="store_true", help="make this user an admin")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        email = args.email.lower()
        user = db.query(User).filter(User.email == email).one_or_none()
        if user is None:
            user = User(email=email, name=email, is_admin=args.admin)
            db.add(user)
        elif args.admin:
            user.is_admin = True
        db.commit()
        db.refresh(user)

        token = mint_session_token(user.id)
        print(f"\nuser_id : {user.id}")
        print(f"admin   : {user.is_admin}")
        print(f"\nAuthorization: Bearer {token}\n")
    finally:
        db.close()


if __name__ == "__main__":
    main()
