"""Database setup for production / local dev.

Replaces the old destructive demo seed. This script:

1. Runs Alembic migrations to bring the schema up to date (`alembic upgrade head`).
2. Does NOT drop tables, does NOT insert demo/sample data, does NOT create
   hardcoded builder or customer credentials.

Usage:
    python scripts/setup_db.py        # dev: migrate + (optionally) create a builder
    python scripts/setup_db.py --create-builder  # prompt for builder creds
    alembic upgrade head              # preferred production path

For production, run `alembic upgrade head` as part of your deploy pipeline —
never rely on auto `create_all` (see app/main.py `_ensure_schema`).
"""

import argparse
import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from alembic import command
from alembic.config import Config
from app.core.config import get_settings
from app.core.database import SessionLocal, engine
from app.core.security import hash_password
from app.models import BuilderRole, BuilderUser

settings = get_settings()


def run_migrations() -> None:
    alembic_cfg = Config("alembic.ini")
    alembic_cfg.set_main_option("sqlalchemy.url", settings.database_url)
    command.upgrade(alembic_cfg, "head")
    print("Migrations applied.")


def create_builder_interactive() -> None:
    email = input("Builder email: ").strip()
    name = input("Builder name: ").strip()
    password = getpass.getpass("Builder password: ")
    if not email or not name or not password:
        print("All fields are required.", file=sys.stderr)
        sys.exit(1)
    with SessionLocal() as db:
        existing = db.query(BuilderUser).filter(BuilderUser.email == email).first()
        if existing:
            print(f"Builder already exists: {email}")
            return
        builder = BuilderUser(
            name=name,
            email=email,
            password_hash=hash_password(password),
            role=BuilderRole.BUILDER,
        )
        db.add(builder)
        db.commit()
        print(f"Builder created: {email}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Set up the PropTech database.")
    parser.add_argument(
        "--create-builder",
        action="store_true",
        help="Interactively create a builder account after migrating.",
    )
    args = parser.parse_args()

    run_migrations()
    if args.create_builder:
        create_builder_interactive()
    else:
        print(
            "Database ready. Create a builder with: "
            "python scripts/setup_db.py --create-builder"
        )


if __name__ == "__main__":
    main()
