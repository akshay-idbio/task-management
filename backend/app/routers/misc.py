from datetime import date, datetime, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException

from ..auth import get_current_user, is_above, subtree_filter
from ..database import daily_updates, notifications, tasks, users
from ..schemas import DailyUpdateCreate, oid

updates_router = APIRouter(prefix="/updates", tags=["updates"])
team_router = APIRouter(prefix="/team", tags=["team"])
notif_router = APIRouter(prefix="/notifications", tags=["notifications"])


# ---------- Daily updates ----------

@updates_router.post("", status_code=201)
async def log_update(body: DailyUpdateCreate, current=Depends(get_current_user)):
    doc = {
        "user_id": str(current["_id"]),
        "user_name": current["name"],
        "date": body.date or date.today().isoformat(),
        "summary_text": body.summary_text,
        "blockers": body.blockers,
        "linked_task_ids": body.linked_task_ids,
        "created_at": datetime.now(timezone.utc),
    }
    res = await daily_updates.insert_one(doc)
    doc["_id"] = res.inserted_id
    return oid(doc)


@updates_router.get("/me")
async def my_updates(limit: int = 30, current=Depends(get_current_user)):
    cursor = daily_updates.find({"user_id": str(current["_id"])}).sort("date", -1).limit(limit)
    return [oid(u) async for u in cursor]


# ---------- Team overview (single aggregated call) ----------

@team_router.get("/overview")
async def team_overview(current=Depends(get_current_user)):
    """Everyone below me + task counts + last update, in ONE aggregation."""
    now = datetime.now(timezone.utc)
    pipeline = [
        {"$match": subtree_filter(current)},
        {"$addFields": {"uid": {"$toString": "$_id"}}},
        {"$lookup": {
            "from": "tasks",
            "let": {"uid": "$uid"},
            "pipeline": [
                {"$match": {"$expr": {"$eq": ["$assigned_to", "$$uid"]}}},
                {"$group": {"_id": "$status", "count": {"$sum": 1},
                            "overdue": {"$sum": {"$cond": [
                                {"$and": [
                                    {"$in": ["$status", ["in_progress", "pending_acceptance", "blocked"]]},
                                    {"$ne": ["$deadline", None]},
                                    {"$lt": ["$deadline", now]},
                                ]}, 1, 0]}}}},
            ],
            "as": "task_stats",
        }},
        {"$lookup": {
            "from": "daily_updates",
            "let": {"uid": "$uid"},
            "pipeline": [
                {"$match": {"$expr": {"$eq": ["$user_id", "$$uid"]}}},
                {"$sort": {"created_at": -1}},
                {"$limit": 1},
                {"$project": {"_id": 0, "date": 1, "created_at": 1, "summary_text": 1}},
            ],
            "as": "last_update",
        }},
        {"$project": {"password_hash": 0}},
        {"$sort": {"name": 1}},
    ]
    out = []
    async for u in users.aggregate(pipeline):
        raw_stats = u.pop("task_stats", []) or []
        stats = {s["_id"]: s["count"] for s in raw_stats}
        overdue = sum(s.get("overdue", 0) for s in raw_stats)
        u_stats = {"done": stats.get("done", 0),
                   "in_progress": stats.get("in_progress", 0),
                   "pending_acceptance": stats.get("pending_acceptance", 0),
                   "blocked": stats.get("blocked", 0)}
        last = (u.pop("last_update", []) or [None])[0]
        row = oid(u)
        row.pop("uid", None)
        row["stats"] = u_stats
        row["overdue"] = overdue
        row["last_update"] = last
        out.append(row)
    return out


@team_router.get("/{user_id}/detail")
async def team_member_detail(user_id: str, current=Depends(get_current_user)):
    target = await users.find_one({"_id": ObjectId(user_id), "is_active": True})
    if not target:
        raise HTTPException(404, "User not found")
    if str(target["_id"]) != str(current["_id"]) and not is_above(current, target):
        raise HTTPException(403, "You can only view people below you")
    t_cursor = tasks.find({"assigned_to": user_id}).sort("created_at", -1)
    u_cursor = daily_updates.find({"user_id": user_id}).sort("date", -1).limit(30)
    return {
        "user": oid(target),
        "tasks": [oid(t) async for t in t_cursor],
        "updates": [oid(u) async for u in u_cursor],
    }


# ---------- Notifications ----------

@notif_router.get("")
async def list_notifications(current=Depends(get_current_user)):
    cursor = notifications.find({"user_id": str(current["_id"])}).sort("created_at", -1).limit(30)
    return [oid(n) async for n in cursor]


@notif_router.patch("/{notif_id}/read")
async def mark_read(notif_id: str, current=Depends(get_current_user)):
    res = await notifications.update_one(
        {"_id": ObjectId(notif_id), "user_id": str(current["_id"])},
        {"$set": {"is_read": True}})
    if res.matched_count == 0:
        raise HTTPException(404, "Notification not found")
    return {"ok": True}
