from fastapi import APIRouter, Depends, HTTPException, status

from schemas.user import TokenResponse, UserCreate, UserLogin, UserResponse
from services.users import create_user, get_user_by_email
from utils.dependencies import get_current_user
from utils.security import create_access_token, verify_password
from utils.serializers import serialize_user


router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/signup", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def signup(payload: UserCreate):
    existing_user = await get_user_by_email(payload.email)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    user = await create_user(payload.name, payload.email, payload.password)
    return serialize_user(user)


@router.post("/login", response_model=TokenResponse)
async def login(payload: UserLogin):
    user = await get_user_by_email(payload.email)
    if not user or not verify_password(payload.password, user["hashed_password"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(user["_id"])
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.get("/me", response_model=UserResponse)
async def me(current_user: dict = Depends(get_current_user)):
    return serialize_user(current_user)
