from datetime import date

from fastapi import APIRouter, Depends

from database import db
from models.task import TASK_COLLECTION, TaskStatus
from models.user import UserRole
from schemas.dashboard import DashboardResponse
from utils.dependencies import get_current_user


router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/", response_model=DashboardResponse)
async def get_dashboard(current_user: dict = Depends(get_current_user)):
    query = {}
    if current_user["role"] != UserRole.ADMIN.value:
        query["assigned_to"] = current_user["_id"]

    tasks = await db[TASK_COLLECTION].find(query).to_list(length=1000)
    today = date.today().isoformat()

    completed_tasks = sum(1 for task in tasks if task["status"] == TaskStatus.COMPLETED.value)
    pending_tasks = sum(1 for task in tasks if task["status"] == TaskStatus.PENDING.value)
    overdue_tasks = sum(
        1
        for task in tasks
        if task["due_date"] < today and task["status"] != TaskStatus.COMPLETED.value
    )

    return {
        "total_tasks": len(tasks),
        "completed_tasks": completed_tasks,
        "pending_tasks": pending_tasks,
        "overdue_tasks": overdue_tasks,
    }
