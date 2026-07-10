from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from ..database import daily_updates, tasks
from ..deps import get_current_user, oid
from ..schemas import DailyUpdateCreate


router = APIRouter(prefix="/updates", tags=["updates"])

ACTIVE_UPDATE_STATUSES = {
    "in_progress",
    "on_hold",
    "blocked",
}


def build_summary(update: dict) -> str:
    parts = []

    if update.get("completed_today"):
        parts.append(
            f"Completed: {update['completed_today']}"
        )

    if update.get("currently_working_on"):
        parts.append(
            f"Working on: {update['currently_working_on']}"
        )

    if update.get("next_action"):
        parts.append(
            f"Next: {update['next_action']}"
        )

    return " | ".join(parts)


def update_out(update: dict) -> dict:
    return {
        "id": str(update["_id"]),
        "user_id": update["user_id"],
        "date": update["date"],
        "task_id": update.get("task_id"),
        "task_title": update.get("task_title", ""),
        "task_status": update.get("task_status", ""),
        "completed_today": update.get(
            "completed_today",
            "",
        ),
        "currently_working_on": update.get(
            "currently_working_on",
            "",
        ),
        "next_action": update.get(
            "next_action",
            "",
        ),
        "blockers": update.get(
            "blockers",
            "",
        ),
        "hours_spent": update.get(
            "hours_spent",
            0,
        ),
        "progress_percent": update.get(
            "progress_percent",
            0,
        ),
        "previous_progress_percent": update.get(
            "previous_progress_percent",
            0,
        ),
        "summary_text": (
            update.get("summary_text")
            or build_summary(update)
        ),
        "linked_task_ids": (
            [update.get("task_id")]
            if update.get("task_id")
            else []
        ),
        "created_at": update["created_at"].isoformat(),
    }


def parse_datetime(value):
    if not value:
        return None

    if isinstance(value, datetime):
        return value

    if isinstance(value, str):
        try:
            return datetime.fromisoformat(
                value.replace("Z", "+00:00")
            )
        except ValueError:
            return None

    return None


def was_completed_today(task: dict) -> bool:
    if task.get("status") != "done":
        return False

    completed_at = (
        task.get("completed_at")
        or task.get("done_at")
        or task.get("completion_date")
        or task.get("updated_at")
    )

    completed_datetime = parse_datetime(completed_at)

    if not completed_datetime:
        return False

    if completed_datetime.tzinfo is None:
        completed_datetime = completed_datetime.replace(
            tzinfo=timezone.utc
        )

    return (
        completed_datetime.astimezone(timezone.utc).date()
        == datetime.now(timezone.utc).date()
    )


@router.post("", status_code=201)
async def create_update(
    body: DailyUpdateCreate,
    current=Depends(get_current_user),
):
    task = await tasks.find_one(
        {"_id": oid(body.task_id)}
    )

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Task not found",
        )

    if task.get("assigned_to") != str(current["_id"]):
        raise HTTPException(
            status_code=403,
            detail="You can only update your own task",
        )

    task_status = task.get("status")
    completed_today_task = was_completed_today(task)

    if (
        task_status not in ACTIVE_UPDATE_STATUSES
        and not completed_today_task
    ):
        raise HTTPException(
            status_code=400,
            detail=(
                "Daily updates are allowed only for "
                "in-progress, on-hold, blocked, "
                "or tasks completed today"
            ),
        )

    completed_text = (
        body.completed_today.strip()
        if body.completed_today
        else ""
    )

    working_text = (
        body.currently_working_on.strip()
        if body.currently_working_on
        else ""
    )

    next_text = (
        body.next_action.strip()
        if body.next_action
        else ""
    )

    blockers_text = (
        body.blockers.strip()
        if body.blockers
        else ""
    )

    if not completed_text and not working_text:
        raise HTTPException(
            status_code=400,
            detail=(
                "Enter completed work or current work "
                "before submitting"
            ),
        )

    now = datetime.now(timezone.utc)
    date = body.date or now.strftime("%Y-%m-%d")

    previous_progress = int(
        task.get("progress_percent", 0) or 0
    )

    progress_value = (
        100
        if task_status == "done"
        else int(body.progress_percent)
    )

    existing = await daily_updates.find_one(
        {
            "user_id": str(current["_id"]),
            "task_id": str(task["_id"]),
            "date": date,
        }
    )

    def append_unique(old_value: str, new_value: str) -> str:
        old_value = str(old_value or "").strip()
        new_value = str(new_value or "").strip()

        if not new_value:
            return old_value

        if not old_value:
            return new_value

        existing_lines = {
            line.strip().lower()
            for line in old_value.split("\n")
            if line.strip()
        }

        if new_value.lower() in existing_lines:
            return old_value

        return f"{old_value}\n• {new_value}"

    if existing:
        merged_completed = append_unique(
            existing.get("completed_today", ""),
            completed_text,
        )

        merged_working = append_unique(
            existing.get("currently_working_on", ""),
            working_text,
        )

        merged_next = append_unique(
            existing.get("next_action", ""),
            next_text,
        )

        merged_blockers = append_unique(
            existing.get("blockers", ""),
            blockers_text,
        )

        total_hours = float(
            existing.get("hours_spent", 0) or 0
        ) + float(body.hours_spent or 0)

        update_fields = {
            "task_title": task.get("title", ""),
            "task_status": task_status,
            "completed_today": merged_completed,
            "currently_working_on": merged_working,
            "next_action": merged_next,
            "blockers": merged_blockers,
            "hours_spent": min(total_hours, 24),
            "progress_percent": progress_value,
            "updated_at": now,
        }

        update_fields["summary_text"] = build_summary(
            update_fields
        )

        await daily_updates.update_one(
            {"_id": existing["_id"]},
            {"$set": update_fields},
        )

        doc = await daily_updates.find_one(
            {"_id": existing["_id"]}
        )

    else:
        doc = {
            "user_id": str(current["_id"]),
            "date": date,
            "task_id": str(task["_id"]),
            "task_title": task.get("title", ""),
            "task_status": task_status,
            "completed_today": completed_text,
            "currently_working_on": working_text,
            "next_action": next_text,
            "blockers": blockers_text,
            "hours_spent": body.hours_spent,
            "progress_percent": progress_value,
            "previous_progress_percent": previous_progress,
            "created_at": now,
            "updated_at": now,
        }

        doc["summary_text"] = build_summary(doc)

        result = await daily_updates.insert_one(doc)
        doc["_id"] = result.inserted_id

    await tasks.update_one(
        {"_id": task["_id"]},
        {
            "$set": {
                "progress_percent": progress_value,
                "last_updated_at": now,
                "updated_at": now,
            }
        },
    )

    return update_out(doc)

@router.get("/me")
async def my_updates(
    current=Depends(get_current_user),
):
    cursor = (
        daily_updates.find(
            {
                "user_id": str(current["_id"])
            }
        )
        .sort("created_at", -1)
        .limit(100)
    )

    return [
        update_out(update)
        async for update in cursor
    ]