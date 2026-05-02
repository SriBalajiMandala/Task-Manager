from datetime import UTC, datetime
from uuid import uuid4

from database import db
from models.task import TASK_COLLECTION, TaskStatus


async def create_task_record(
    title: str,
    description: str,
    assigned_to: str,
    project_id: str,
    due_date: str,
) -> dict:
    now = datetime.now(UTC)
    task = {
        "_id": str(uuid4()),
        "title": title,
        "description": description,
        "status": TaskStatus.PENDING.value,
        "assigned_to": assigned_to,
        "project_id": project_id,
        "due_date": due_date,
        "comments": [],
        "created_at": now,
        "updated_at": now,
    }
    await db[TASK_COLLECTION].insert_one(task)
    return task


async def get_task_by_id(task_id: str) -> dict | None:
    return await db[TASK_COLLECTION].find_one({"_id": task_id})
