// ---------- Storage (replaces the MySQL database) ----------
const STORAGE_KEY = "buildsphere-data";
let state = load();          // { projects: [...], tasks: [...] }
let editingTaskId = null;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.projects) && Array.isArray(saved.tasks)) return saved;
  } catch (e) { /* fall through to starter data */ }
  // Starter data so the page is not empty on first visit
  return {
    projects: [{ id: "p1", name: "Website redesign", category: "Design" }],
    tasks: [
      { id: "t1", title: "Sketch the homepage", projectId: "p1", priority: "High", status: "In Progress", due: "" },
      { id: "t2", title: "Pick a colour palette", projectId: "p1", priority: "Low", status: "Done", due: "" }
    ]
  };
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- Helpers ----------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const projectName = (id) => (state.projects.find((p) => p.id === id) || {}).name || "Unknown";

// Today's date as YYYY-MM-DD in the user's local time
const today = () => {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};
const formatDate = (iso) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// ---------- Rendering ----------
function render() {
  renderStats();
  renderProjects();
  renderProjectSelect();
  renderTasks();
}

function renderStats() {
  const done = state.tasks.filter((t) => t.status === "Done").length;
  $("statProjects").textContent = state.projects.length;
  $("statTasks").textContent = state.tasks.length;
  $("statDone").textContent = done;
  $("statPending").textContent = state.tasks.length - done;
}

function renderProjects() {
  if (!state.projects.length) {
    $("projectList").innerHTML = '<p class="empty">No projects yet. Add one above.</p>';
    return;
  }
  $("projectList").innerHTML = state.projects.map((p) => {
    const tasks = state.tasks.filter((t) => t.projectId === p.id);
    const done = tasks.filter((t) => t.status === "Done").length;
    const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
    return `
      <div class="project">
        <div class="project-head">
          <div><strong>${esc(p.name)}</strong><small>${esc(p.category || "No category")}</small></div>
          <button class="btn-danger small" data-del-project="${p.id}">Delete</button>
        </div>
        <div class="bar"><i style="width:${pct}%"></i></div>
        <span class="pct">${done} of ${tasks.length} tasks done (${pct}%)</span>
      </div>`;
  }).join("");
}

function renderProjectSelect() {
  const select = $("taskProject");
  const current = select.value;
  select.innerHTML = state.projects.map((p) =>
    `<option value="${p.id}">${esc(p.name)}</option>`).join("");
  if (state.projects.some((p) => p.id === current)) select.value = current;
}

function renderTasks() {
  const q = $("search").value.trim().toLowerCase();
  const status = $("filterStatus").value;
  const list = state.tasks.filter((t) =>
    (status === "All" || t.status === status) &&
    (!q || t.title.toLowerCase().includes(q) || projectName(t.projectId).toLowerCase().includes(q)));

  if (!list.length) {
    $("taskList").innerHTML = '<p class="empty">No tasks match. Add a task or change the filters.</p>';
    return;
  }
  $("taskList").innerHTML = list.map((t) => {
    const overdue = t.due && t.status !== "Done" && t.due < today();
    const dueText = t.due
      ? ` &middot; <span class="${overdue ? "overdue" : ""}">${overdue ? "Overdue: " : "Due "}${formatDate(t.due)}</span>`
      : "";
    return `
      <div class="task ${t.priority} ${t.status === "Done" ? "Done" : ""}">
        <div>
          <div class="title">${esc(t.title)}</div>
          <div class="meta">${esc(projectName(t.projectId))} &middot; ${t.priority} priority${dueText}</div>
        </div>
        <div class="task-actions">
          <select data-status="${t.id}" aria-label="Status for ${esc(t.title)}">
            ${["To Do", "In Progress", "Done"].map((s) =>
              `<option${s === t.status ? " selected" : ""}>${s}</option>`).join("")}
          </select>
          <button class="btn-ghost small" data-edit="${t.id}">Edit</button>
          <button class="btn-danger small" data-del-task="${t.id}">Delete</button>
        </div>
      </div>`;
  }).join("");
}

// ---------- Projects: add / delete ----------
$("projectForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("projectName").value.trim();
  const category = $("projectCategory").value.trim();
  if (!name) { $("projectError").textContent = "Enter a project name."; return; }
  if (state.projects.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    $("projectError").textContent = "A project with this name already exists."; return;
  }
  state.projects.push({ id: newId(), name, category });
  save();
  $("projectError").textContent = "";
  e.target.reset();
  render();
});

$("projectList").addEventListener("click", (e) => {
  const id = e.target.dataset.delProject;
  if (!id) return;
  if (state.tasks.some((t) => t.projectId === id)) {
    alert("This project still has tasks. Delete its tasks first.");
    return;
  }
  if (!confirm("Delete this project?")) return;
  state.projects = state.projects.filter((p) => p.id !== id);
  save(); render();
});

// ---------- Tasks: add / edit / delete / status ----------
function resetTaskForm() {
  editingTaskId = null;
  $("taskForm").reset();
  $("taskFormTitle").textContent = "New task";
  $("taskSubmit").textContent = "Add task";
  $("taskCancel").hidden = true;
  $("taskError").textContent = "";
}

$("taskForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = $("taskTitle").value.trim();
  const projectId = $("taskProject").value;
  if (!state.projects.length) { $("taskError").textContent = "Create a project first."; return; }
  if (!title) { $("taskError").textContent = "Enter a task title."; return; }

  const data = {
    title, projectId,
    priority: $("taskPriority").value,
    status: $("taskStatus").value,
    due: $("taskDue").value          // "" when no date is chosen
  };
  if (editingTaskId) {
    Object.assign(state.tasks.find((t) => t.id === editingTaskId), data);
  } else {
    state.tasks.push({ id: newId(), ...data });
  }
  save(); resetTaskForm(); render();
});

$("taskCancel").addEventListener("click", resetTaskForm);

$("taskList").addEventListener("click", (e) => {
  const editId = e.target.dataset.edit;
  const delId = e.target.dataset.delTask;
  if (editId) {
    const t = state.tasks.find((x) => x.id === editId);
    editingTaskId = editId;
    $("taskTitle").value = t.title;
    $("taskProject").value = t.projectId;
    $("taskPriority").value = t.priority;
    $("taskStatus").value = t.status;
    $("taskDue").value = t.due || "";
    $("taskFormTitle").textContent = "Edit task";
    $("taskSubmit").textContent = "Save changes";
    $("taskCancel").hidden = false;
    $("taskTitle").focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (delId && confirm("Delete this task?")) {
    state.tasks = state.tasks.filter((t) => t.id !== delId);
    if (editingTaskId === delId) resetTaskForm();
    save(); render();
  }
});

$("taskList").addEventListener("change", (e) => {
  const id = e.target.dataset.status;
  if (!id) return;
  state.tasks.find((t) => t.id === id).status = e.target.value;
  save(); render();
});

// ---------- Search & filter ----------
$("search").addEventListener("input", renderTasks);
$("filterStatus").addEventListener("change", renderTasks);

// ---------- Backup: export / import ----------
$("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "buildsphere-backup-" + today() + ".json";
  link.click();
  URL.revokeObjectURL(link.href);
});

$("importBtn").addEventListener("click", () => $("importFile").click());

$("importFile").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!isValidBackup(data)) throw new Error("bad shape");
      if (!confirm("Replace your current data with this backup?")) return;
      state = data;
      save(); resetTaskForm(); render();
      $("backupError").textContent = "";
    } catch (err) {
      $("backupError").textContent = "That file is not a valid BuildSphere backup.";
    }
  };
  reader.readAsText(file);
  e.target.value = "";   // lets you pick the same file again later
});

// Check the file before trusting it
function isValidBackup(d) {
  const okId = (id) => typeof id === "string" && /^[a-z0-9]+$/i.test(id);
  return d && Array.isArray(d.projects) && Array.isArray(d.tasks) &&
    d.projects.every((p) => okId(p.id) && typeof p.name === "string") &&
    d.tasks.every((t) => okId(t.id) && okId(t.projectId) && typeof t.title === "string" &&
      ["High", "Medium", "Low"].includes(t.priority) &&
      ["To Do", "In Progress", "Done"].includes(t.status));
}

render();