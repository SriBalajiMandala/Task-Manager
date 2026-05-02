from fastapi import APIRouter, Depends

from database import db
from models.user import USER_COLLECTION, UserRole
from schemas.user import UserResponse
from utils.dependencies import require_admin
from utils.serializers import serialize_user


router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/", response_model=list[UserResponse])
async def list_users(current_user: dict = Depends(require_admin)):
    users = await db[USER_COLLECTION].find({"role": UserRole.MEMBER.value}).sort("name", 1).to_list(length=200)
    return [serialize_user(user) for user in users]
