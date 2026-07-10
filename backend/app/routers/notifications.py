from fastapi import APIRouter, Depends, HTTPException
from ..database import notifications
from ..deps import get_current_user, oid

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("")
async def list_notifications(current=Depends(get_current_user)):
    cursor = notifications.find({"user_id": str(current["_id"])}).sort("created_at", -1).limit(30)
    out = []
    async for n in cursor:
        out.append({
            "id": str(n["_id"]),
            "type": n["type"],
            "text": n.get("text", ""),
            "related_task_id": n.get("related_task_id"),
            "is_read": n.get("is_read", False),
            "created_at": n["created_at"].isoformat(),
        })
    return out


@router.patch("/{notif_id}/read")
async def mark_read(notif_id: str, current=Depends(get_current_user)):
    result = await notifications.update_one(
        {"_id": oid(notif_id), "user_id": str(current["_id"])},
        {"$set": {"is_read": True}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"ok": True}
