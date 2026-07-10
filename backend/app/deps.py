from bson import ObjectId
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from .security import decode_token
from .database import users

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def oid(id_str: str) -> ObjectId:
    try:
        return ObjectId(id_str)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid id")


async def get_current_user(token: str = Depends(oauth2_scheme)) -> dict:
    user_id = decode_token(token)
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    user = await users.find_one({"_id": ObjectId(user_id), "is_active": True})
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


def is_above(me: dict, target: dict) -> bool:
    """True if `me` is an ancestor of `target` in the org tree, or admin."""
    if me.get("is_admin"):
        return True
    return str(me["_id"]) in target.get("hierarchy_path", [])


async def require_target_below(me: dict, target_id: str) -> dict:
    target = await users.find_one({"_id": oid(target_id)})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    if not is_above(me, target):
        raise HTTPException(status_code=403, detail="Not allowed: user is not under you")
    return target
