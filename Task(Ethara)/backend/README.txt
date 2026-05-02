Team Task Manager - FastAPI Backend

Tech Stack
- FastAPI
- MongoDB with Motor
- JWT authentication
- bcrypt password hashing
- Pydantic validation

Features
- Signup and login
- JWT-protected routes
- Role-based access control
- Admin project CRUD
- Admin task CRUD
- Member assigned-task viewing
- Member task status updates
- Dashboard task statistics

Setup
1. Create and activate a Python virtual environment.
2. Install dependencies:
   pip install -r requirements.txt
3. Copy .env.example to .env and update values:
   MONGODB_URI
   MONGODB_DB_NAME
   JWT_SECRET_KEY
4. Start MongoDB locally or use MongoDB Atlas.
5. Run the API:
   .\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
6. Open Swagger docs:
   http://127.0.0.1:8000/docs

Important Auth Note
- The first registered user becomes admin.
- Every later user becomes member.
- Use the admin account to create projects, add members, and create tasks.

API Endpoints

Auth
- POST /auth/signup
- POST /auth/login
- GET /auth/me

Users
- GET /users/                      Admin only, lists team members

Projects
- POST /projects/                  Admin only
- GET /projects/                   Admin sees all, members see joined projects
- GET /projects/{project_id}        Admin or project member
- PUT /projects/{project_id}        Admin only
- DELETE /projects/{project_id}     Admin only
- POST /projects/{project_id}/members/{user_id}      Admin only
- DELETE /projects/{project_id}/members/{user_id}    Admin only

Tasks
- POST /tasks/                      Admin only
- GET /tasks/                       Admin sees all, members see assigned tasks
- GET /tasks/{task_id}              Admin or assigned member
- PUT /tasks/{task_id}              Admin only
- PATCH /tasks/{task_id}/status     Admin or assigned member
- POST /tasks/{task_id}/comments    Admin or assigned member
- DELETE /tasks/{task_id}           Admin only

Dashboard
- GET /dashboard/

Railway Deployment
1. Push the project to GitHub.
2. Create a new Railway project from the GitHub repository.
3. Set the root directory to backend if Railway asks for it.
4. Add environment variables from .env.example.
5. Use MongoDB Atlas or a Railway MongoDB plugin and set MONGODB_URI.
6. Set the start command:
   uvicorn main:app --host 0.0.0.0 --port $PORT
7. Deploy and open:
   https://your-railway-app-url/docs
