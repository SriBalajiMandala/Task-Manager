const app = document.querySelector("#app");
const authTemplate = document.querySelector("#auth-template");
const dashboardTemplate = document.querySelector("#dashboard-template");

const API_BASE_CANDIDATES = [
  "http://127.0.0.1:8000",
  "http://localhost:8000",
  "http://127.0.0.1:8001",
  "http://localhost:8001",
];

const state = {
  apiBase: localStorage.getItem("task_api_base") || API_BASE_CANDIDATES[0],
  token: localStorage.getItem("task_token") || "",
  user: JSON.parse(localStorage.getItem("task_user") || "null"),
  view: "overview",
  dashboard: null,
  users: [],
  projects: [],
  tasks: [],
  selectedTaskId: "",
};

const statusClass = {
  Pending: "pending",
  "In Progress": "progress",
  Completed: "done",
};

function endpoint(base, path) {
  return `${base.replace(/\/$/, "")}${path}`;
}

async function api(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  const bases = [...new Set([state.apiBase, ...API_BASE_CANDIDATES].filter(Boolean))];
  let networkError;

  for (const base of bases) {
    try {
      const response = await fetch(endpoint(base, path), {
        ...options,
        headers,
      });

      if (response.status === 204) {
        state.apiBase = base;
        localStorage.setItem("task_api_base", base);
        return null;
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.detail || "Request failed. Please try again.");
      }

      state.apiBase = base;
      localStorage.setItem("task_api_base", base);
      return data;
    } catch (error) {
      if (error.message !== "Failed to fetch") {
        throw error;
      }
      networkError = error;
    }
  }

  throw networkError || new Error("Cannot reach the backend.");
}

function saveSession(payload) {
  state.token = payload.access_token;
  state.user = payload.user;
  localStorage.setItem("task_token", state.token);
  localStorage.setItem("task_user", JSON.stringify(state.user));
  localStorage.setItem("task_api_base", state.apiBase);
}

function clearSession() {
  state.token = "";
  state.user = null;
  state.dashboard = null;
  state.users = [];
  state.projects = [];
  state.tasks = [];
  state.selectedTaskId = "";
  localStorage.removeItem("task_token");
  localStorage.removeItem("task_user");
}

function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("") || "TM";
}

function formatDate(value) {
  if (!value) return "No date";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

function isOverdue(task) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${task.due_date}T00:00:00`);
  return due < today && task.status !== "Completed";
}

function nameForUser(id) {
  if (state.user?.id === id) return state.user.name;
  return state.users.find((user) => user.id === id)?.name || "Team member";
}

function nameForProject(id) {
  return state.projects.find((project) => project.id === id)?.name || "Project";
}

function setAlert(message, type = "info") {
  const alerts = document.querySelector("#alerts");
  if (!alerts) return;
  alerts.innerHTML = message ? `<div class="alert ${type === "error" ? "error" : ""}">${escapeHtml(message)}</div>` : "";
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderAuth() {
  app.innerHTML = "";
  app.appendChild(authTemplate.content.cloneNode(true));

  const form = document.querySelector("#auth-form");
  const tabs = document.querySelectorAll("[data-auth-mode]");
  const nameField = document.querySelector(".signup-only");
  const title = document.querySelector("#auth-title");
  const subtitle = document.querySelector("#auth-subtitle");
  const message = document.querySelector("#auth-message");
  const submitButton = form.querySelector("button[type='submit']");
  form.apiBase.value = state.apiBase;

  let mode = "login";

  function setMode(nextMode) {
    mode = nextMode;
    tabs.forEach((tab) => tab.classList.toggle("is-active", tab.dataset.authMode === mode));
    nameField.classList.toggle("is-hidden", mode !== "signup");
    form.name.required = mode === "signup";
    title.textContent = mode === "signup" ? "Create your account" : "Welcome back";
    subtitle.textContent = mode === "signup" ? "Join the workspace with your role assigned automatically." : "Sign in with your team account.";
    submitButton.textContent = mode === "signup" ? "Create account" : "Sign in";
    message.textContent = "";
  }

  tabs.forEach((tab) => tab.addEventListener("click", () => setMode(tab.dataset.authMode)));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    state.apiBase = form.apiBase.value.trim() || API_BASE_CANDIDATES[0];
    localStorage.setItem("task_api_base", state.apiBase);
    submitButton.disabled = true;
    message.textContent = "Connecting...";

    try {
      if (mode === "signup") {
        await api("/auth/signup", {
          method: "POST",
          body: JSON.stringify({
            name: form.name.value.trim(),
            email: form.email.value.trim(),
            password: form.password.value,
          }),
        });
      }

      const payload = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: form.email.value.trim(),
          password: form.password.value,
        }),
      });

      saveSession(payload);
      await loadWorkspace();
      renderDashboard();
    } catch (error) {
      message.textContent = error.message === "Failed to fetch"
        ? `Cannot reach the backend at ${state.apiBase}. Start FastAPI and MongoDB, then try again.`
        : error.message;
    } finally {
      submitButton.disabled = false;
    }
  });
}

async function loadWorkspace() {
  const loaders = [api("/dashboard/"), api("/projects/"), api("/tasks/")];
  if (state.user?.role === "admin") {
    loaders.push(api("/users/"));
  }

  const [dashboard, projects, tasks, users = []] = await Promise.all(loaders);
  state.dashboard = dashboard;
  state.projects = projects;
  state.tasks = tasks;
  state.users = users;
  state.selectedTaskId = state.selectedTaskId || tasks[0]?.id || "";
}

async function refreshWorkspace(message) {
  try {
    await loadWorkspace();
    renderView();
    if (message) setAlert(message);
  } catch (error) {
    setAlert(error.message, "error");
  }
}

function renderDashboard() {
  app.innerHTML = "";
  app.appendChild(dashboardTemplate.content.cloneNode(true));

  document.querySelector("#current-role").textContent = state.user.role === "admin" ? "Team leader" : "Team member";
  document.querySelector("#user-initials").textContent = initials(state.user.name);
  document.querySelector("#user-name").textContent = state.user.name;
  document.querySelector("#user-email").textContent = state.user.email;
  document.querySelector("#logout-button").addEventListener("click", () => {
    clearSession();
    renderAuth();
  });
  document.querySelector("#refresh-button").addEventListener("click", async () => {
    await refreshWorkspace("Workspace refreshed.");
  });

  document.querySelectorAll(".leader-only").forEach((node) => node.classList.toggle("is-hidden", state.user.role !== "admin"));
  document.querySelectorAll(".member-only").forEach((node) => node.classList.toggle("is-hidden", state.user.role !== "member"));

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
      state.view = button.dataset.view;
      state.selectedTaskId = state.tasks[0]?.id || "";
      renderView();
    });
  });

  renderView();
}

function setActiveNav() {
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === state.view);
  });
}

function renderView() {
  setActiveNav();
  setAlert("");

  if (state.user.role !== "admin" && ["assign", "team"].includes(state.view)) {
    state.view = "overview";
  }

  const titles = {
    overview: "Overview",
    assign: "Assign task",
    team: "Team members",
    mytasks: "My tasks",
  };

  document.querySelector("#workspace-title").textContent = titles[state.view];
  document.querySelector("#workspace-label").textContent = state.user.role === "admin" ? "Team leader portal" : "Member workspace";

  if (state.view === "assign") renderAssignView();
  else if (state.view === "team") renderTeamView();
  else if (state.view === "mytasks") renderMemberTasksView();
  else renderOverviewView();
}

function statsMarkup() {
  const stats = state.dashboard || {};
  return `
    <section class="stats-grid">
      <article class="stat-card"><span>Total tasks</span><strong>${stats.total_tasks ?? 0}</strong></article>
      <article class="stat-card"><span>Pending</span><strong>${stats.pending_tasks ?? 0}</strong></article>
      <article class="stat-card"><span>Completed</span><strong>${stats.completed_tasks ?? 0}</strong></article>
      <article class="stat-card"><span>Overdue</span><strong>${stats.overdue_tasks ?? 0}</strong></article>
    </section>
  `;
}

function renderOverviewView() {
  const root = document.querySelector("#view-root");
  const recentTasks = [...state.tasks].slice(0, 6);
  root.innerHTML = `
    ${statsMarkup()}
    <section class="content-grid">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2>${state.user.role === "admin" ? "Recent assigned work" : "Your active work"}</h2>
            <p>${state.user.role === "admin" ? "Track tasks across the team and read member replies." : "Update progress and send a reply when you need support."}</p>
          </div>
        </div>
        ${taskListMarkup(recentTasks)}
      </div>
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2>${state.user.role === "admin" ? "Selected task" : "Task detail"}</h2>
            <p>${state.user.role === "admin" ? "Review member replies, status, and due dates from one panel." : "Select a task to reply or change status."}</p>
          </div>
        </div>
        ${taskDetailMarkup(selectedTask())}
      </div>
    </section>
  `;
  wireTaskSelection();
  wireTaskDetail();
}

function leaderSummaryMarkup() {
  return `
    <div class="task-list">
      <article class="member-card">
        <strong>${state.projects.length} projects</strong>
        <p>Create a project first, then add members and assign individual tasks.</p>
      </article>
      <article class="member-card">
        <strong>${state.users.length} team members</strong>
        <p>Members appear here after they sign up. Use the team page to copy their IDs when needed.</p>
      </article>
      <article class="member-card">
        <strong>${state.tasks.filter((task) => task.comments?.length).length} tasks with replies</strong>
        <p>Open a task card to review updates, doubts, or completion notes.</p>
      </article>
    </div>
  `;
}

function renderAssignView() {
  const root = document.querySelector("#view-root");
  root.innerHTML = `
    <section class="content-grid">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2>Create project</h2>
            <p>Add members to a project so tasks can be assigned to them individually.</p>
          </div>
        </div>
        <form id="project-form" class="form-grid">
          <label class="field">
            <span>Project name</span>
            <input name="name" placeholder="Mobile app sprint" required />
          </label>
          <label class="field">
            <span>Members</span>
            <select name="members" multiple size="4">${memberOptionsMarkup()}</select>
          </label>
          <label class="field span-2">
            <span>Description</span>
            <textarea name="description" placeholder="Project goal, deadline, or scope"></textarea>
          </label>
          <button class="primary-button" type="submit">Create project</button>
        </form>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div>
            <h2>Assign individual task</h2>
            <p>Pick one member and one project for every assignment.</p>
          </div>
        </div>
        <form id="task-form" class="form-grid">
          <label class="field span-2">
            <span>Title</span>
            <input name="title" placeholder="Prepare QA report" required />
          </label>
          <label class="field">
            <span>Project</span>
            <select name="project_id" required>${projectOptionsMarkup()}</select>
          </label>
          <label class="field">
            <span>Assign to</span>
            <select name="assigned_to" required>${memberOptionsMarkup()}</select>
          </label>
          <label class="field">
            <span>Due date</span>
            <input name="due_date" type="date" required />
          </label>
          <label class="field span-2">
            <span>Description</span>
            <textarea name="description" placeholder="What should be done, and what does success look like?"></textarea>
          </label>
          <button class="primary-button" type="submit">Assign task</button>
        </form>
      </div>
    </section>
    <section class="panel">
      <div class="panel-header">
        <div>
          <h2>All tasks</h2>
          <p>Current assignments across the team.</p>
        </div>
      </div>
      ${taskListMarkup(state.tasks)}
    </section>
  `;

  document.querySelector("#project-form").addEventListener("submit", handleProjectCreate);
  document.querySelector("#task-form").addEventListener("submit", handleTaskCreate);
  wireTaskSelection();
}

function renderTeamView() {
  const root = document.querySelector("#view-root");
  root.innerHTML = `
    <section class="content-grid">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2>Team members</h2>
            <p>Members are created through sign up and can be added to projects.</p>
          </div>
        </div>
        <div class="member-list">
          ${state.users.length ? state.users.map(memberCardMarkup).join("") : emptyMarkup("No team members yet", "Ask members to sign up, then refresh the workspace.")}
        </div>
      </div>
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2>Projects</h2>
            <p>Each project keeps its own group of members and assigned work.</p>
          </div>
        </div>
        <div class="member-list">
          ${state.projects.length ? state.projects.map(projectCardMarkup).join("") : emptyMarkup("No projects yet", "Create a project from the assign task view.")}
        </div>
      </div>
    </section>
  `;
}

function renderMemberTasksView() {
  const root = document.querySelector("#view-root");
  root.innerHTML = `
    <section class="content-grid">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2>Assigned to you</h2>
            <p>Work sent by your team leader.</p>
          </div>
        </div>
        ${taskListMarkup(state.tasks)}
      </div>
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2>Reply to leader</h2>
            <p>Mark progress, confirm completion, or explain doubts and blockers.</p>
          </div>
        </div>
        ${taskDetailMarkup(selectedTask())}
      </div>
    </section>
  `;
  wireTaskSelection();
  wireTaskDetail();
}

function selectedTask() {
  return state.tasks.find((task) => task.id === state.selectedTaskId) || state.tasks[0];
}

function memberOptionsMarkup() {
  if (!state.users.length) {
    return `<option value="">No members available</option>`;
  }
  return state.users.map((user) => `<option value="${user.id}">${escapeHtml(user.name)} - ${escapeHtml(user.email)}</option>`).join("");
}

function projectOptionsMarkup() {
  if (!state.projects.length) {
    return `<option value="">No projects available</option>`;
  }
  return state.projects.map((project) => `<option value="${project.id}">${escapeHtml(project.name)}</option>`).join("");
}

function taskListMarkup(tasks) {
  if (!tasks.length) {
    return emptyMarkup("No tasks yet", state.user.role === "admin" ? "Create a project and assign the first task." : "Your leader has not assigned work yet.");
  }

  return `
    <div class="task-list">
      ${tasks.map(taskCardMarkup).join("")}
    </div>
  `;
}

function taskCardMarkup(task) {
  return `
    <article class="task-card ${task.id === state.selectedTaskId ? "is-selected" : ""}" data-task-id="${task.id}">
      <div class="task-title-row">
        <h3>${escapeHtml(task.title)}</h3>
        <span class="badge ${statusClass[task.status]}">${escapeHtml(task.status)}</span>
      </div>
      <p>${escapeHtml(task.description || "No description added.")}</p>
      <div class="meta-row">
        <span class="badge">${escapeHtml(nameForProject(task.project_id))}</span>
        <span class="badge">${escapeHtml(nameForUser(task.assigned_to))}</span>
        <span class="badge ${isOverdue(task) ? "overdue" : ""}">Due ${formatDate(task.due_date)}</span>
        <span class="badge">${task.comments?.length || 0} replies</span>
      </div>
    </article>
  `;
}

function taskDetailMarkup(task) {
  if (!task) {
    return emptyMarkup("Select a task", "Task details and replies will appear here.");
  }

  return `
    <div class="task-list">
      <article class="task-card">
        <div class="task-title-row">
          <h3>${escapeHtml(task.title)}</h3>
          <span class="badge ${statusClass[task.status]}">${escapeHtml(task.status)}</span>
        </div>
        <p>${escapeHtml(task.description || "No description added.")}</p>
        <div class="meta-row">
          <span class="badge">${escapeHtml(nameForProject(task.project_id))}</span>
          <span class="badge">Assigned to ${escapeHtml(nameForUser(task.assigned_to))}</span>
          <span class="badge ${isOverdue(task) ? "overdue" : ""}">Due ${formatDate(task.due_date)}</span>
        </div>
      </article>

      <form id="task-detail-form" class="stack" data-task-id="${task.id}">
        <label class="field">
          <span>Status</span>
          <select name="status">
            ${["Pending", "In Progress", "Completed"].map((status) => `<option ${task.status === status ? "selected" : ""}>${status}</option>`).join("")}
          </select>
        </label>
        <label class="field">
          <span>Reply</span>
          <textarea name="message" placeholder="Write completed work, doubts, blockers, or next steps"></textarea>
        </label>
        <div class="detail-actions">
          <button class="secondary-button" type="submit">Send update</button>
        </div>
      </form>

      <div class="comment-list">
        ${task.comments?.length ? task.comments.map(commentMarkup).join("") : emptyMarkup("No replies yet", "Member updates and leader notes will appear here.")}
      </div>
    </div>
  `;
}

function commentMarkup(comment) {
  return `
    <article class="comment">
      <div class="comment-head">
        <span>${escapeHtml(comment.author_name)} - ${escapeHtml(comment.author_role)}</span>
        <span>${formatDate(comment.created_at)}</span>
      </div>
      <p>${escapeHtml(comment.message)}</p>
    </article>
  `;
}

function memberCardMarkup(user) {
  const count = state.tasks.filter((task) => task.assigned_to === user.id).length;
  return `
    <article class="member-card">
      <strong>${escapeHtml(user.name)}</strong>
      <p>${escapeHtml(user.email)}</p>
      <div class="meta-row">
        <span class="badge">${count} assigned</span>
        <span class="badge">${escapeHtml(user.id)}</span>
      </div>
    </article>
  `;
}

function projectCardMarkup(project) {
  return `
    <article class="member-card">
      <strong>${escapeHtml(project.name)}</strong>
      <p>${escapeHtml(project.description || "No description added.")}</p>
      <div class="meta-row">
        <span class="badge">${project.members.length} members</span>
        <span class="badge">${state.tasks.filter((task) => task.project_id === project.id).length} tasks</span>
      </div>
    </article>
  `;
}

function emptyMarkup(title, description) {
  return `
    <div class="empty-state">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(description)}</p>
    </div>
  `;
}

function wireTaskSelection() {
  document.querySelectorAll("[data-task-id]").forEach((card) => {
    card.addEventListener("click", () => {
      state.selectedTaskId = card.dataset.taskId;
      renderView();
    });
  });
}

function wireTaskDetail() {
  const form = document.querySelector("#task-detail-form");
  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const taskId = form.dataset.taskId;
    const message = form.message.value.trim();

    try {
      await api(`/tasks/${taskId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: form.status.value }),
      });

      if (message) {
        await api(`/tasks/${taskId}/comments`, {
          method: "POST",
          body: JSON.stringify({ message }),
        });
      }

      await refreshWorkspace("Task update sent.");
    } catch (error) {
      setAlert(error.message, "error");
    }
  });
}

async function handleProjectCreate(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const members = Array.from(form.members.selectedOptions).map((option) => option.value).filter(Boolean);

  try {
    await api("/projects/", {
      method: "POST",
      body: JSON.stringify({
        name: form.name.value.trim(),
        description: form.description.value.trim(),
        members,
      }),
    });
    form.reset();
    await refreshWorkspace("Project created.");
  } catch (error) {
    setAlert(error.message, "error");
  }
}

async function handleTaskCreate(event) {
  event.preventDefault();
  const form = event.currentTarget;

  try {
    await api("/tasks/", {
      method: "POST",
      body: JSON.stringify({
        title: form.title.value.trim(),
        description: form.description.value.trim(),
        project_id: form.project_id.value,
        assigned_to: form.assigned_to.value,
        due_date: form.due_date.value,
      }),
    });
    form.reset();
    await refreshWorkspace("Task assigned.");
  } catch (error) {
    setAlert(error.message, "error");
  }
}

async function boot() {
  if (!state.token) {
    renderAuth();
    return;
  }

  try {
    await loadWorkspace();
    renderDashboard();
  } catch (error) {
    clearSession();
    renderAuth();
  }
}

boot();
