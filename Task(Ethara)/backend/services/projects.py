from datetime import UTC, datetime
from uuid import uuid4

from database import db
from models.project import PROJECT_COLLECTION
from models.task import TASK_COLLECTION


async def create_project_record(name: str, description: str, created_by: str, members: list[str]) -> dict:
    now = datetime.now(UTC)
    project = {
        "_id": str(uuid4()),
        "name": name,
        "description": description,
        "created_by": created_by,
        "members": sorted(set([created_by, *members])),
        "created_at": now,
        "updated_at": now,
    }
    await db[PROJECT_COLLECTION].insert_one(project)
    return project


async def get_project_by_id(project_id: str) -> dict | None:
    return await db[PROJECT_COLLECTION].find_one({"_id": project_id})


async def delete_project_and_tasks(project_id: str) -> None:
    await db[PROJECT_COLLECTION].delete_one({"_id": project_id})
    await db[TASK_COLLECTION].delete_many({"project_id": project_id})
