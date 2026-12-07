import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.security import hash_password
from app.database.session import Base, SessionLocal, engine
from app.models.entities import SkinProfile, User


def main() -> None:
    parser = argparse.ArgumentParser(description="Create or promote a DermaScan AI administrator account.")
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", default="Platform Admin")
    parser.add_argument("--password", required=True)
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)
    email = args.email.strip().lower()
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).first()
        if user:
            user.role = "admin"
            user.status = "active"
            user.password_hash = hash_password(args.password)
            db.commit()
            print(f"Updated existing user {email} as admin.")
            return
        admin = User(
            name=args.name.strip(),
            email=email,
            password_hash=hash_password(args.password),
            role="admin",
            status="active",
        )
        db.add(admin)
        db.flush()
        db.add(SkinProfile(user_id=admin.id, selected_skin_type="normal"))
        db.commit()
        print(f"Created admin account {email}.")


if __name__ == "__main__":
    main()
