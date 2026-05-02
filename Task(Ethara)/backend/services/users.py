from datetime import UTC, datetime
from uuid import uuid4

from database import db
from models.user import USER_COLLECTION, UserRole
from utils.security import hash_password


async def get_user_by_email(email: str) -> dict | None:
    return await db[USER_COLLECTION].find_one({"email": email.lower()})


async def get_user_by_id(user_id: str) -> dict | None:
    return await db[USER_COLLECTION].find_one({"_id": user_id})


async def create_user(name: str, email: str, password: str) -> dict:
    now = datetime.now(UTC)
    users_count = await db[USER_COLLECTION].count_documents({})
    role = UserRole.ADMIN if users_count == 0 else UserRole.MEMBER

    user = {
        "_id": str(uuid4()),
        "name": name,
        "email": email.lower(),
        "hashed_password": hash_password(password),
        "role": role.value,
        "created_at": now,
    }
    await db[USER_COLLECTION].insert_one(user)
    return user
