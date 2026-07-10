from fastapi import APIRouter, Depends
from ..database import users, tasks, daily_updates
from ..deps import get_current_user, require_target_below
from .tasks import task_out
from .updates import update_out

router = APIRouter(prefix="/team", tags=["team"])


@router.get("/overview")
async def team_overview(current=Depends(get_current_user)):
    """One call powers the whole card grid: subtree users + task counts + last update."""
    me_id = str(current["_id"])
    query = {"is_active": True}
    if not current.get("is_admin"):
        query["hierarchy_path"] = me_id

    members = [u async for u in users.find(query).sort("name", 1)]
    if not members:
        return []
    member_ids = [str(u["_id"]) for u in members]

    # Task counts per person per status — one aggregation
    task_agg = tasks.aggregate([
        {"$match": {"assigned_to": {"$in": member_ids}}},
        {"$group": {"_id": {"user": "$assigned_to", "status": "$status"}, "count": {"$sum": 1}}},
    ])
    counts: dict[str, dict] = {}
    async for row in task_agg:
        uid = row["_id"]["user"]
        counts.setdefault(uid, {})[row["_id"]["status"]] = row["count"]

    # Overdue count — one aggregation
    from datetime import datetime, timezone
    overdue_agg = tasks.aggregate([
        {"$match": {
            "assigned_to": {"$in": member_ids},
            "status": {"$in": ["in_progress", "pending_acceptance", "blocked"]},
            "deadline": {"$lt": datetime.now(timezone.utc)},
        }},
        {"$group": {"_id": "$assigned_to", "count": {"$sum": 1}}},
    ])
    overdue: dict[str, int] = {}
    async for row in overdue_agg:
        overdue[row["_id"]] = row["count"]

    # Latest update per person — one aggregation
    upd_agg = daily_updates.aggregate([
        {"$match": {"user_id": {"$in": member_ids}}},
        {"$sort": {"created_at": -1}},
        {"$group": {"_id": "$user_id", "last": {"$first": "$created_at"}, "date": {"$first": "$date"}}},
    ])
    last_updates: dict[str, dict] = {}
    async for row in upd_agg:
        last_updates[row["_id"]] = {"at": row["last"].isoformat(), "date": row["date"]}

    result = []
    for u in members:
        uid = str(u["_id"])
        c = counts.get(uid, {})
        result.append({
            "id": uid,
            "name": u["name"],
            "title": u.get("title", ""),
            "reports_to": u.get("reports_to"),
            "counts": {
                "pending_acceptance": c.get("pending_acceptance", 0),
                "in_progress": c.get("in_progress", 0),
                "done": c.get("done", 0),
                "blocked": c.get("blocked", 0),
                "overdue": overdue.get(uid, 0),
            },
            "last_update": last_updates.get(uid),
        })
    return result


@router.get("/{user_id}/detail")
async def member_detail(user_id: str, current=Depends(get_current_user)):
    target = await require_target_below(current, user_id)
    t_cursor = tasks.find({"assigned_to": user_id}).sort("created_at", -1).limit(100)
    u_cursor = daily_updates.find({"user_id": user_id}).sort("created_at", -1).limit(30)
    return {
        "user": {"id": user_id, "name": target["name"], "title": target.get("title", "")},
        "tasks": [task_out(t) async for t in t_cursor],
        "updates": [update_out(u) async for u in u_cursor],
    }
