from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status

from database import db
from models.project import PROJECT_COLLECTION
from models.user import UserRole
from schemas.project import ProjectCreate, ProjectResponse, ProjectUpdate
from services.projects import create_project_record, delete_project_and_tasks, get_project_by_id
from services.users import get_user_by_id
from utils.dependencies import get_current_user, require_admin
from utils.serializers import serialize_project


router = APIRouter(prefix="/projects", tags=["Projects"])


async def ensure_project_access(project: dict, current_user: dict) -> None:
    if current_user["role"] == UserRole.ADMIN.value:
        return
    if current_user["_id"] in project["members"]:
        return
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You cannot access this project")


async def ensure_members_exist(member_ids: list[str]) -> None:
    for member_id in set(member_ids):
        if not await get_user_by_id(member_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"User '{member_id}' was not found",
            )


@router.post("/", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def create_project(payload: ProjectCreate, current_user: dict = Depends(require_admin)):
    await ensure_members_exist(payload.members)
    project = await create_project_record(
        name=payload.name,
        description=payload.description,
        created_by=current_user["_id"],
        members=payload.members,
    )
    return serialize_project(project)


@router.get("/", response_model=list[ProjectResponse])
async def list_projects(current_user: dict = Depends(get_current_user)):
    if current_user["role"] == UserRole.ADMIN.value:
        cursor = db[PROJECT_COLLECTION].find({})
    else:
        cursor = db[PROJECT_COLLECTION].find({"members": current_user["_id"]})

    projects = await cursor.sort("created_at", -1).to_list(length=100)
    return [serialize_project(project) for project in projects]


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(project_id: str, current_user: dict = Depends(get_current_user)):
    project = await get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    await ensure_project_access(project, current_user)
    return serialize_project(project)


@router.put("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: str,
    payload: ProjectUpdate,
    current_user: dict = Depends(require_admin),
):
    project = await get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return serialize_project(project)

    updates["updated_at"] = datetime.now(UTC)
    await db[PROJECT_COLLECTION].update_one({"_id": project_id}, {"$set": updates})
    updated_project = await get_project_by_id(project_id)
    return serialize_project(updated_project)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(project_id: str, current_user: dict = Depends(require_admin)):
    project = await get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    await delete_project_and_tasks(project_id)


@router.post("/{project_id}/members/{user_id}", response_model=ProjectResponse)
async def add_project_member(
    project_id: str,
    user_id: str,
    current_user: dict = Depends(require_admin),
):
    project = await get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    if not await get_user_by_id(user_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    await db[PROJECT_COLLECTION].update_one(
        {"_id": project_id},
        {"$addToSet": {"members": user_id}, "$set": {"updated_at": datetime.now(UTC)}},
    )
    updated_project = await get_project_by_id(project_id)
    return serialize_project(updated_project)


@router.delete("/{project_id}/members/{user_id}", response_model=ProjectResponse)
async def remove_project_member(
    project_id: str,
    user_id: str,
    current_user: dict = Depends(require_admin),
):
    project = await get_project_by_id(project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    if user_id == project["created_by"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Project creator cannot be removed from the project",
        )

    await db[PROJECT_COLLECTION].update_one(
        {"_id": project_id},
        {"$pull": {"members": user_id}, "$set": {"updated_at": datetime.now(UTC)}},
    )
    updated_project = await get_project_by_id(project_id)
    return serialize_project(updated_project)
