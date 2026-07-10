from bson import ObjectId
from fastapi import HTTPException

from .database import users


async def compute_path(reports_to: str | None) -> list[str]:
    """hierarchy_path = manager's path + manager's id (root user -> [])."""
    if reports_to is None:
        return []
    manager = await users.find_one({"_id": ObjectId(reports_to), "is_active": True})
    if not manager:
        raise HTTPException(404, "Manager not found")
    return manager.get("hierarchy_path", []) + [str(manager["_id"])]


async def move_user(user_id: str, new_reports_to: str | None):
    """Change who a user reports to and recompute paths for them + all descendants."""
    uid = str(user_id)
    if new_reports_to == uid:
        raise HTTPException(400, "A user cannot report to themselves")
    new_path = await compute_path(new_reports_to)
    if uid in new_path:
        raise HTTPException(400, "Cannot move a user under their own subordinate")

    await users.update_one(
        {"_id": ObjectId(uid)},
        {"$set": {"reports_to": new_reports_to, "hierarchy_path": new_path}},
    )
    # Recompute every descendant (anyone whose path contains this user).
    descendants = users.find({"hierarchy_path": uid})
    async for d in descendants:
        old = d["hierarchy_path"]
        idx = old.index(uid)
        fixed = new_path + [uid] + old[idx + 1:]
        await users.update_one({"_id": d["_id"]}, {"$set": {"hierarchy_path": fixed}})
