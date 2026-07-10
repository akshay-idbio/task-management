from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from ..database import tasks, notifications, users
from ..deps import get_current_user, oid, require_target_below
from ..schemas import TaskCreate, TaskReject, TaskStatusUpdate

router = APIRouter(prefix="/tasks", tags=["tasks"])


def task_out(t: dict) -> dict:
    return {
        "id": str(t["_id"]),
        "title": t["title"],
        "description": t.get("description", ""),
        "assigned_by": t["assigned_by"],
        "assigned_by_name": t.get("assigned_by_name", ""),
        "assigned_to": t["assigned_to"],
        "assigned_to_name": t.get("assigned_to_name", ""),
        "status": t["status"],
        "priority": t.get("priority", "medium"),
        "deadline": t.get("deadline").isoformat() if t.get("deadline") else None,
        "rejection_reason": t.get("rejection_reason"),
        "created_at": t["created_at"].isoformat(),
        "accepted_at": t.get("accepted_at").isoformat() if t.get("accepted_at") else None,
        "completed_at": t.get("completed_at").isoformat() if t.get("completed_at") else None,
    }


async def notify(user_id: str, ntype: str, task_id, text: str):
    await notifications.insert_one({
        "user_id": user_id,
        "type": ntype,
        "related_task_id": str(task_id),
        "text": text,
        "is_read": False,
        "created_at": datetime.now(timezone.utc),
    })


@router.post("", status_code=201)
async def create_task(body: TaskCreate, current=Depends(get_current_user)):
    target = await require_target_below(current, body.assigned_to)
    doc = {
        "title": body.title,
        "description": body.description,
        "assigned_by": str(current["_id"]),
        "assigned_by_name": current["name"],
        "assigned_to": body.assigned_to,
        "assigned_to_name": target["name"],
        "status": "pending_acceptance",
        "priority": body.priority,
        "deadline": body.deadline,
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
    }
    result = await tasks.insert_one(doc)
    doc["_id"] = result.inserted_id
    await notify(body.assigned_to, "task_assigned", result.inserted_id,
                 f"{current['name']} assigned you: {body.title}")
    return task_out(doc)


@router.get("/me")
async def my_tasks(status: str | None = Query(default=None), current=Depends(get_current_user)):
    query: dict = {"assigned_to": str(current["_id"])}
    if status:
        query["status"] = status
    cursor = tasks.find(query).sort("created_at", -1)
    return [task_out(t) async for t in cursor]


@router.get("/assigned-by-me")
async def assigned_by_me(current=Depends(get_current_user)):
    cursor = tasks.find({"assigned_by": str(current["_id"])}).sort("created_at", -1)
    return [task_out(t) async for t in cursor]


async def _get_own_task(task_id: str, current) -> dict:
    t = await tasks.find_one({"_id": oid(task_id)})
    if not t:
        raise HTTPException(status_code=404, detail="Task not found")
    if t["assigned_to"] != str(current["_id"]):
        raise HTTPException(status_code=403, detail="Not your task")
    return t


@router.patch("/{task_id}/accept")
async def accept_task(task_id: str, current=Depends(get_current_user)):
    t = await _get_own_task(task_id, current)
    if t["status"] != "pending_acceptance":
        raise HTTPException(status_code=400, detail="Task is not pending acceptance")
    now = datetime.now(timezone.utc)
    await tasks.update_one({"_id": t["_id"]}, {"$set": {
        "status": "in_progress", "accepted_at": now, "updated_at": now}})
    await notify(t["assigned_by"], "task_accepted", t["_id"],
                 f"{current['name']} accepted: {t['title']}")
    updated = await tasks.find_one({"_id": t["_id"]})
    return task_out(updated)


@router.patch("/{task_id}/reject")
async def reject_task(task_id: str, body: TaskReject, current=Depends(get_current_user)):
    t = await _get_own_task(task_id, current)
    if t["status"] != "pending_acceptance":
        raise HTTPException(status_code=400, detail="Task is not pending acceptance")
    now = datetime.now(timezone.utc)
    await tasks.update_one({"_id": t["_id"]}, {"$set": {
        "status": "rejected", "rejection_reason": body.reason, "updated_at": now}})
    await notify(t["assigned_by"], "task_rejected", t["_id"],
                 f"{current['name']} rejected: {t['title']} — {body.reason}")
    updated = await tasks.find_one({"_id": t["_id"]})
    return task_out(updated)


@router.patch("/{task_id}/status")
async def update_status(task_id: str, body: TaskStatusUpdate, current=Depends(get_current_user)):
    t = await _get_own_task(task_id, current)
    if t["status"] in ("pending_acceptance", "rejected"):
        raise HTTPException(status_code=400, detail="Accept the task first")
    now = datetime.now(timezone.utc)
    update = {"status": body.status, "updated_at": now}
    if body.status == "done":
        update["completed_at"] = now
    await tasks.update_one({"_id": t["_id"]}, {"$set": update})
    updated = await tasks.find_one({"_id": t["_id"]})
    return task_out(updated)
