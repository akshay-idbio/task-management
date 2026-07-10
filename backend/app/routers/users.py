from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from ..database import users
from ..deps import get_current_user, oid, is_above
from ..schemas import UserCreate, ReportsToUpdate
from ..security import hash_password

router = APIRouter(prefix="/users", tags=["users"])


def public_user(u: dict) -> dict:
    return {
        "id": str(u["_id"]),
        "name": u["name"],
        "email": u["email"],
        "title": u.get("title", ""),
        "reports_to": u.get("reports_to"),
        "hierarchy_path": u.get("hierarchy_path", []),
        "is_admin": u.get("is_admin", False),
    }


@router.get("/me")
async def me(current=Depends(get_current_user)):
    direct_reports = await users.count_documents({"reports_to": str(current["_id"]), "is_active": True})
    subtree = await users.count_documents({"hierarchy_path": str(current["_id"]), "is_active": True})
    data = public_user(current)
    data["direct_reports"] = direct_reports
    data["subtree_size"] = subtree
    return data


@router.get("/subtree")
async def subtree(current=Depends(get_current_user)):
    """Everyone under me in the org tree (for assignment dropdowns and org page)."""
    query = {"is_active": True}
    if not current.get("is_admin"):
        query["hierarchy_path"] = str(current["_id"])
    cursor = users.find(query).sort("name", 1)
    return [public_user(u) async for u in cursor]


@router.post("", status_code=201)
async def create_user(body: UserCreate, current=Depends(get_current_user)):
    # Only admins or people with authority can create users under themselves
    manager_id = body.reports_to
    hierarchy_path: list[str] = []

    if manager_id:
        manager = await users.find_one({"_id": oid(manager_id), "is_active": True})
        if not manager:
            raise HTTPException(status_code=404, detail="Manager not found")
        # You can only place a new user under yourself or under someone below you
        if str(manager["_id"]) != str(current["_id"]) and not is_above(current, manager):
            raise HTTPException(status_code=403, detail="You can only add users under your own subtree")
        hierarchy_path = manager.get("hierarchy_path", []) + [str(manager["_id"])]
    else:
        if not current.get("is_admin"):
            raise HTTPException(status_code=403, detail="Only admins can create top-level users")

    if body.is_admin and not current.get("is_admin"):
        raise HTTPException(status_code=403, detail="Only admins can create admins")

    existing = await users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(status_code=409, detail="Email already exists")

    doc = {
        "name": body.name,
        "email": body.email.lower(),
        "password_hash": hash_password(body.password),
        "title": body.title,
        "reports_to": manager_id,
        "hierarchy_path": hierarchy_path,
        "is_admin": body.is_admin,
        "is_active": True,
        "created_at": datetime.now(timezone.utc),
    }
    result = await users.insert_one(doc)
    doc["_id"] = result.inserted_id
    return public_user(doc)


async def _recalculate_subtree_paths(user_id: str):
    """After a user's manager changes, fix hierarchy_path for them and everyone below."""
    user = await users.find_one({"_id": oid(user_id)})
    new_path: list[str] = []
    if user.get("reports_to"):
        manager = await users.find_one({"_id": oid(user["reports_to"])})
        new_path = manager.get("hierarchy_path", []) + [str(manager["_id"])]
    await users.update_one({"_id": user["_id"]}, {"$set": {"hierarchy_path": new_path}})
    # Recurse into direct reports
    async for child in users.find({"reports_to": str(user["_id"])}):
        await _recalculate_subtree_paths(str(child["_id"]))


@router.patch("/{user_id}/reports_to")
async def change_manager(user_id: str, body: ReportsToUpdate, current=Depends(get_current_user)):
    target = await users.find_one({"_id": oid(user_id)})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    if not is_above(current, target):
        raise HTTPException(status_code=403, detail="Not allowed")

    if body.reports_to:
        new_manager = await users.find_one({"_id": oid(body.reports_to), "is_active": True})
        if not new_manager:
            raise HTTPException(status_code=404, detail="New manager not found")
        # Prevent cycles: new manager can't be in target's own subtree
        if user_id in new_manager.get("hierarchy_path", []) or body.reports_to == user_id:
            raise HTTPException(status_code=400, detail="Would create a cycle in the org tree")
    elif not current.get("is_admin"):
        raise HTTPException(status_code=403, detail="Only admins can make users top-level")

    await users.update_one({"_id": target["_id"]}, {"$set": {"reports_to": body.reports_to}})
    await _recalculate_subtree_paths(user_id)
    updated = await users.find_one({"_id": target["_id"]})
    return public_user(updated)
