Team Task Manager Frontend

This is a static frontend for the FastAPI backend.

Run locally
1. Start the backend from the backend folder:
   .\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
2. Start this frontend from the frontend folder:
   python -m http.server 5173
3. Open:
   http://localhost:5173

Notes
- The login screen has an API URL field. The default is http://127.0.0.1:8000.
- If Windows blocks port 8000, run the backend on port 8001 and enter http://127.0.0.1:8001 in the API URL field.
- The first user who signs up becomes the team leader.
- Later users become team members.
- Team leaders can create projects, view members, assign tasks, and read replies.
- Team members can view assigned tasks, update status, and send replies.
