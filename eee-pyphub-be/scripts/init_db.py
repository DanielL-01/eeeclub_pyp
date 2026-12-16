"""Quick-start schema creation for local dev.

For a fast start this creates all tables directly from the models. For
production/versioned schema changes, use Alembic instead (see alembic/).

Usage:
    python -m scripts.init_db                 # create tables
    python -m scripts.init_db --make-admin you@e.ntu.edu.sg
"""

import argparse

from app.db import Base, SessionLocal, engine
from app import models  # noqa: F401  (registers models on Base.metadata)
from app.models import User


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--make-admin", help="promote this email to admin")
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)
    print("Tables created (or already exist).")

    if args.make_admin:
        db = SessionLocal()
        try:
            user = db.query(User).filter(User.email == args.make_admin.lower()).one_or_none()
            if user is None:
                user = User(email=args.make_admin.lower(), name=args.make_admin, is_admin=True)
                db.add(user)
            else:
                user.is_admin = True
            db.commit()
            print(f"{args.make_admin} is now an admin.")
        finally:
            db.close()


if __name__ == "__main__":
    main()
