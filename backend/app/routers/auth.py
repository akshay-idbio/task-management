from fastapi import APIRouter, HTTPException
from ..schemas import LoginIn
from ..database import users
from ..security import verify_password, create_token

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login")
async def login(body: LoginIn):
    user = await users.find_one({"email": body.email.lower(), "is_active": True})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return {
        "access_token": create_token(str(user["_id"])),
        "token_type": "bearer",
    }
