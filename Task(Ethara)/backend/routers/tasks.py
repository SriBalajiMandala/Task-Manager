from datetime import UTC, datetime
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status

from database import db
from models.task import TASK_COLLECTION
from models.user import UserRole
from schemas.task import TaskCommentCreate, TaskCreate, TaskResponse, TaskStatusUpdate, TaskUpdate
from services.projects import get_project_by_id
from services.tasks import create_task_record, get_task_by_id
from services.users import get_user_by_id
from utils.dependencies import get_current_user, require_admin
from utils.serializers import serialize_task


router = APIRouter(prefix="/tasks", tags=["Tasks"])


async def ensure_task_access(task: dict, current_user: dict) -> None:
    if current_user["role"] == UserRole.ADMIN.value:
        return
    if task["assigned_to"] == current_user["_id"]:
        return
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You cannot access this task")


async def ensure_task_relations(project_id: str, assigned_to: str) -> None:
    project = await get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    user = await get_user_by_id(assigned_to)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assigned user not found")
    if assigned_to not in project["members"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Assigned user must be a member of the project",
        )


@router.post("/", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
async def create_task(payload: TaskCreate, current_user: dict = Depends(require_admin)):
    await ensure_task_relations(payload.project_id, payload.assigned_to)
    task = await create_task_record(
        title=payload.title,
        description=payload.description,
        assigned_to=payload.assigned_to,
        project_id=payload.project_id,
        due_date=payload.due_date.isoformat(),
    )
    return serialize_task(task)


@router.get("/", response_model=list[TaskResponse])
async def list_tasks(
    project_id: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
):
    query = {}
    if project_id:
        query["project_id"] = project_id
    if current_user["role"] != UserRole.ADMIN.value:
        query["assigned_to"] = current_user["_id"]

    tasks = await db[TASK_COLLECTION].find(query).sort("due_date", 1).to_list(length=200)
    return [serialize_task(task) for task in tasks]


@router.get("/{task_id}", response_model=TaskResponse)
async def get_task(task_id: str, current_user: dict = Depends(get_current_user)):
    task = await get_task_by_id(task_id)
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    await ensure_task_access(task, current_user)
    return serialize_task(task)


@router.put("/{task_id}", response_model=TaskResponse)
async def update_task(task_id: str, payload: TaskUpdate, current_user: dict = Depends(require_admin)):
    task = await get_task_by_id(task_id)
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    updates = payload.model_dump(exclude_unset=True)
    if "due_date" in updates and updates["due_date"] is not None:
        updates["due_date"] = updates["due_date"].isoformat()

    next_project_id = updates.get("project_id", task["project_id"])
    next_assigned_to = updates.get("assigned_to", task["assigned_to"])
    await ensure_task_relations(next_project_id, next_assigned_to)

    if not updates:
        return serialize_task(task)

    updates["updated_at"] = datetime.now(UTC)
    await db[TASK_COLLECTION].update_one({"_id": task_id}, {"$set": updates})
    updated_task = await get_task_by_id(task_id)
    return serialize_task(updated_task)


@router.patch("/{task_id}/status", response_model=TaskResponse)
async def update_task_status(
    task_id: str,
    payload: TaskStatusUpdate,
    current_user: dict = Depends(get_current_user),
):
    task = await get_task_by_id(task_id)
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    await ensure_task_access(task, current_user)

    await db[TASK_COLLECTION].update_one(
        {"_id": task_id},
        {"$set": {"status": payload.status.value, "updated_at": datetime.now(UTC)}},
    )
    updated_task = await get_task_by_id(task_id)
    return serialize_task(updated_task)


@router.post("/{task_id}/comments", response_model=TaskResponse)
async def add_task_comment(
    task_id: str,
    payload: TaskCommentCreate,
    current_user: dict = Depends(get_current_user),
):
    task = await get_task_by_id(task_id)
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    await ensure_task_access(task, current_user)

    comment = {
        "id": str(uuid4()),
        "author_id": current_user["_id"],
        "author_name": current_user["name"],
        "author_role": current_user["role"],
        "message": payload.message,
        "created_at": datetime.now(UTC),
    }

    await db[TASK_COLLECTION].update_one(
        {"_id": task_id},
        {"$push": {"comments": comment}, "$set": {"updated_at": datetime.now(UTC)}},
    )
    updated_task = await get_task_by_id(task_id)
    return serialize_task(updated_task)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_task(task_id: str, current_user: dict = Depends(require_admin)):
    task = await get_task_by_id(task_id)
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    await db[TASK_COLLECTION].delete_one({"_id": task_id})
