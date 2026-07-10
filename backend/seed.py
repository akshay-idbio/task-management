"""Creates the first admin user. Run once: python seed.py"""
import asyncio
from datetime import datetime, timezone
from app.database import users
from app.security import hash_password

ADMIN_EMAIL = "admin@company.com"
ADMIN_PASSWORD = "admin123"  # change after first login


async def main():
    existing = await users.find_one({"email": ADMIN_EMAIL})
    if existing:
        print(f"Admin already exists: {ADMIN_EMAIL}")
        return
    await users.insert_one({
        "name": "Admin",
        "email": ADMIN_EMAIL,
        "password_hash": hash_password(ADMIN_PASSWORD),
        "title": "Administrator",
        "reports_to": None,
        "hierarchy_path": [],
        "is_admin": True,
        "is_active": True,
        "created_at": datetime.now(timezone.utc),
    })
    print(f"Admin created -> email: {ADMIN_EMAIL}  password: {ADMIN_PASSWORD}")

asyncio.run(main())
