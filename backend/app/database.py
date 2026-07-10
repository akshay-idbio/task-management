from motor.motor_asyncio import AsyncIOMotorClient
from .config import settings


client = AsyncIOMotorClient(settings.MONGO_URL)
db = client[settings.DB_NAME]


users = db["users"]
tasks = db["tasks"]
daily_updates = db["daily_updates"]
notifications = db["notifications"]


async def create_indexes():
    await users.create_index("email", unique=True)
    await users.create_index("hierarchy_path")
    await users.create_index("reports_to")

    await tasks.create_index([("assigned_to", 1), ("status", 1)])
    await tasks.create_index("assigned_by")
    await tasks.create_index("deadline")

    await daily_updates.create_index([("user_id", 1), ("date", -1)])
    await daily_updates.create_index([("task_id", 1), ("created_at", -1)])

    await notifications.create_index(
        [("user_id", 1), ("is_read", 1), ("created_at", -1)]
    )