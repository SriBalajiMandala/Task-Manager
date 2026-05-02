from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from database import close_database, db, ping_database
from models.project import PROJECT_COLLECTION
from models.task import TASK_COLLECTION
from models.user import USER_COLLECTION
from routers import auth, dashboard, projects, tasks, users


@asynccontextmanager
async def lifespan(app: FastAPI):
    await ping_database()
    await db[USER_COLLECTION].create_index("email", unique=True)
    await db[PROJECT_COLLECTION].create_index("members")
    await db[TASK_COLLECTION].create_index("assigned_to")
    await db[TASK_COLLECTION].create_index("project_id")
    yield
    await close_database()


app = FastAPI(title=settings.app_name, version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(projects.router)
app.include_router(tasks.router)
app.include_router(dashboard.router)


@app.get("/", tags=["Health"])
async def health_check():
    return {"status": "ok", "app": settings.app_name}
