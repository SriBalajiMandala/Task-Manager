from datetime import date, datetime

from pydantic import BaseModel, Field

from models.task import TaskStatus


class TaskCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=150)
    description: str = Field(default="", max_length=1500)
    assigned_to: str
    project_id: str
    due_date: date


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=150)
    description: str | None = Field(default=None, max_length=1500)
    status: TaskStatus | None = None
    assigned_to: str | None = None
    project_id: str | None = None
    due_date: date | None = None


class TaskStatusUpdate(BaseModel):
    status: TaskStatus


class TaskCommentCreate(BaseModel):
    message: str = Field(..., min_length=2, max_length=1000)


class TaskCommentResponse(BaseModel):
    id: str
    author_id: str
    author_name: str
    author_role: str
    message: str
    created_at: datetime


class TaskResponse(BaseModel):
    id: str
    title: str
    description: str
    status: TaskStatus
    assigned_to: str
    project_id: str
    due_date: date
    comments: list[TaskCommentResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
