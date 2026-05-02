def serialize_user(user: dict) -> dict:
    return {
        "id": user["_id"],
        "name": user["name"],
        "email": user["email"],
        "role": user["role"],
        "created_at": user["created_at"],
    }


def serialize_project(project: dict) -> dict:
    return {
        "id": project["_id"],
        "name": project["name"],
        "description": project["description"],
        "created_by": project["created_by"],
        "members": project["members"],
        "created_at": project["created_at"],
        "updated_at": project["updated_at"],
    }


def serialize_task(task: dict) -> dict:
    return {
        "id": task["_id"],
        "title": task["title"],
        "description": task["description"],
        "status": task["status"],
        "assigned_to": task["assigned_to"],
        "project_id": task["project_id"],
        "due_date": task["due_date"],
        "comments": task.get("comments", []),
        "created_at": task["created_at"],
        "updated_at": task["updated_at"],
    }
