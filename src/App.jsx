import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowDownWideNarrow, ArrowUpDown, BarChart3, Bell, CalendarDays, Check,
  CheckCheck, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleHelp,
  Clock3, Download, Ellipsis, Flame, FolderKanban, LayoutDashboard, ListTodo,
  LogOut, Menu, Moon, MoreHorizontal, Pencil, Plus, Search, Settings, SlidersHorizontal,
  Sparkles, Sun, Tag, Target, Trash2, Upload, X, Zap
} from "lucide-react";
import "./App.css";

const STORAGE_KEY = "taskly-tasks";
const SETTINGS_KEY = "taskly-settings";
const PROJECTS_KEY = "taskly-projects";
const NAV_ITEMS = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "My Tasks", icon: ListTodo },
  { label: "Today", icon: CheckCircle2 },
  { label: "Upcoming", icon: CalendarDays },
  { label: "Calendar", icon: CalendarDays },
  { label: "Completed", icon: CheckCheck },
  { label: "Projects", icon: FolderKanban },
  { label: "Analytics", icon: BarChart3 },
];
const starterTasks = [
  { id: "welcome-1", title: "Plan the week ahead", description: "Set your priorities and make room for what matters.", dueDate: todayString(), priority: "High", category: "Personal", tags: ["planning"], subtasks: ["Review calendar", "Choose top 3 priorities"], done: false, createdAt: new Date().toISOString(), recurrence: "none" },
  { id: "welcome-2", title: "Finish the product brief", description: "Share the first draft with the team for feedback.", dueDate: addDays(todayString(), 1), priority: "Medium", category: "Work", tags: ["focus"], subtasks: [], done: false, createdAt: new Date().toISOString(), recurrence: "none" },
  { id: "welcome-3", title: "Take a mindful break", description: "", dueDate: todayString(), priority: "Low", category: "Personal", tags: [], subtasks: [], done: true, createdAt: new Date().toISOString(), recurrence: "none" },
];

function todayString() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDays(value, amount) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addRecurrence(value, recurrence) {
  const date = new Date(`${value}T12:00:00`);
  if (recurrence === "daily") date.setDate(date.getDate() + 1);
  else if (recurrence === "weekly") date.setDate(date.getDate() + 7);
  else if (recurrence === "monthly") {
    const originalDay = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + 1);
    date.setDate(Math.min(originalDay, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function readStoredTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return starterTasks;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.some((task) => !task || typeof task.title !== "string" || !task.id)) {
      throw new Error("Saved task data has an unexpected format.");
    }
    return parsed;
  } catch (error) {
    console.error("Could not load saved Taskly data:", error);
    return starterTasks;
  }
}

function readSettings() {
  try {
    const value = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    return { theme: value.theme === "dark" ? "dark" : "light", name: value.name || "Faraz", focusLength: Number(value.focusLength) || 25 };
  } catch (error) {
    console.error("Could not load Taskly settings:", error);
    return { theme: "light", name: "Faraz", focusLength: 25 };
  }
}

function readProjects() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PROJECTS_KEY) || "[]");
    if (!Array.isArray(parsed) || parsed.some((project) => typeof project !== "string")) {
      throw new Error("Saved project data has an unexpected format.");
    }
    return parsed;
  } catch (error) {
    console.error("Could not load saved Taskly projects:", error);
    return [];
  }
}

function dateLabel(date, options = { month: "short", day: "numeric" }) {
  if (!date) return "No date";
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, options);
}

function isOverdue(task) {
  return !task.done && Boolean(task.dueDate) && task.dueDate < todayString();
}

function App({ onSignOut, profileName }) {
  const [tasks, setTasks] = useState(readStoredTasks);
  const [projects, setProjects] = useState(readProjects);
  const [settings, setSettings] = useState(() => {
    const storedSettings = readSettings();
    return profileName ? { ...storedSettings, name: profileName } : storedSettings;
  });
  const [now] = useState(() => new Date());
  const [activePage, setActivePage] = useState("Dashboard");
  const [query, setQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("All priorities");
  const [categoryFilter, setCategoryFilter] = useState("All projects");
  const [statusFilter, setStatusFilter] = useState("All tasks");
  const [sortBy, setSortBy] = useState("Due date");
  const [dialogTask, setDialogTask] = useState(null);
  const [dialogDefaults, setDialogDefaults] = useState({});
  const [showTaskDialog, setShowTaskDialog] = useState(false);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [calendarMode, setCalendarMode] = useState("Month");
  const [selectedDate, setSelectedDate] = useState(todayString());
  const [notice, setNotice] = useState("");
  const [focusLength, setFocusLength] = useState(settings.focusLength);
  const [secondsLeft, setSecondsLeft] = useState(settings.focusLength * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [focusSessions, setFocusSessions] = useState(() => Number(localStorage.getItem("taskly-focus-sessions")) || 0);
  const [newProject, setNewProject] = useState("");
  const importRef = useRef(null);

  useEffect(() => {
    const handleStorageError = (event) => setNotice(event.detail);
    window.addEventListener("taskly-storage-error", handleStorageError);
    return () => window.removeEventListener("taskly-storage-error", handleStorageError);
  }, []);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }
    catch (error) { console.error("Could not save Taskly tasks:", error); window.dispatchEvent(new CustomEvent("taskly-storage-error", { detail: "Could not save your changes. Check your browser storage." })); }
  }, [tasks]);

  useEffect(() => {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
    catch (error) { console.error("Could not save Taskly settings:", error); window.dispatchEvent(new CustomEvent("taskly-storage-error", { detail: "Could not save your settings." })); }
    document.documentElement.dataset.theme = settings.theme;
  }, [settings]);

  useEffect(() => {
    try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects)); }
    catch (error) { console.error("Could not save Taskly projects:", error); window.dispatchEvent(new CustomEvent("taskly-storage-error", { detail: "Could not save your projects." })); }
  }, [projects]);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const interval = window.setInterval(() => setSecondsLeft((remaining) => {
      if (remaining <= 1) {
        window.clearInterval(interval);
        setTimerRunning(false);
        setFocusSessions((count) => {
          const next = count + 1;
          try { localStorage.setItem("taskly-focus-sessions", String(next)); }
          catch (error) { console.error("Could not save focus session count:", error); }
          return next;
        });
        setNotice("Focus session complete. Take a short break!");
        return 0;
      }
      return remaining - 1;
    }), 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning]);

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = window.setTimeout(() => setNotice(""), 3800);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const categories = useMemo(() => [...new Set([...projects, ...tasks.map((task) => task.category).filter(Boolean)])].sort(), [projects, tasks]);
  const doneCount = tasks.filter((task) => task.done).length;
  const pendingCount = tasks.length - doneCount;
  const overdueCount = tasks.filter(isOverdue).length;
  const progress = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;
  const filteredTasks = useMemo(() => {
    let result = tasks.filter((task) => {
      const matchesQuery = `${task.title} ${task.description || ""} ${task.category || ""} ${(task.tags || []).join(" ")}`.toLowerCase().includes(query.toLowerCase());
      const matchesPriority = priorityFilter === "All priorities" || task.priority === priorityFilter;
      const matchesCategory = categoryFilter === "All projects" || task.category === categoryFilter;
      const matchesStatus = statusFilter === "All tasks" || (statusFilter === "Completed" ? task.done : !task.done);
      if (activePage === "Today" && task.dueDate !== todayString()) return false;
      if (activePage === "Upcoming" && (task.done || !task.dueDate || task.dueDate <= todayString())) return false;
      if (activePage === "Completed" && !task.done) return false;
      if (activePage === "Projects" && categoryFilter !== "All projects" && task.category !== categoryFilter) return false;
      return matchesQuery && matchesPriority && matchesCategory && matchesStatus;
    });
    result = [...result].sort((a, b) => {
      if (sortBy === "Creation date") return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      if (sortBy === "Priority") return ["High", "Medium", "Low"].indexOf(a.priority) - ["High", "Medium", "Low"].indexOf(b.priority);
      return (a.dueDate || "9999").localeCompare(b.dueDate || "9999");
    });
    return result;
  }, [tasks, query, priorityFilter, categoryFilter, statusFilter, sortBy, activePage]);

  function openTask(task = null, defaults = {}) {
    setDialogTask(task);
    setDialogDefaults(defaults);
    setShowTaskDialog(true);
  }

  function updateFocusLength(value) {
    setFocusLength(value);
    setSecondsLeft(value * 60);
    setTimerRunning(false);
    setSettings((current) => ({ ...current, focusLength: value }));
  }

  function saveTask(taskData) {
    if (dialogTask) setTasks((current) => current.map((task) => task.id === dialogTask.id ? { ...task, ...taskData } : task));
    else setTasks((current) => [{ ...dialogDefaults, ...taskData, id: crypto.randomUUID(), createdAt: new Date().toISOString(), done: false }, ...current]);
    setShowTaskDialog(false);
    setNotice(dialogTask ? "Task updated." : "Task created.");
  }

  function toggleTask(task) {
    const done = !task.done;
    setTasks((current) => {
      const updated = current.map((item) => item.id === task.id ? { ...item, done } : item);
      if (done && task.recurrence && task.recurrence !== "none" && task.dueDate) {
        const nextDue = addRecurrence(task.dueDate, task.recurrence);
        updated.unshift({ ...task, id: crypto.randomUUID(), dueDate: nextDue, done: false, completedAt: undefined, createdAt: new Date().toISOString() });
      }
      return updated.map((item) => item.id === task.id ? { ...item, completedAt: done ? new Date().toISOString() : undefined } : item);
    });
  }

  function deleteTask(id) {
    if (!window.confirm("Delete this task? This cannot be undone.")) return;
    setTasks((current) => current.filter((task) => task.id !== id));
    setNotice("Task deleted.");
  }

  function exportData() {
    const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), tasks, projects, settings }, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `taskly-backup-${todayString()}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    setNotice("Your Taskly backup is ready.");
  }

  function importData(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        const importedTasks = Array.isArray(data) ? data : data.tasks;
        if (!Array.isArray(importedTasks) || importedTasks.some((task) => !task || typeof task.title !== "string" || !task.id)) {
          throw new Error("This file does not contain a valid Taskly task list.");
        }
        if (!Array.isArray(data) && data.projects !== undefined && (!Array.isArray(data.projects) || data.projects.some((project) => typeof project !== "string"))) {
          throw new Error("This file contains an invalid project list.");
        }
        setTasks(importedTasks);
        if (!Array.isArray(data)) {
          if (data.projects) setProjects(data.projects);
          if (data.settings) setSettings((current) => ({ ...current, ...data.settings }));
        }
        setNotice(`Imported ${importedTasks.length} tasks successfully.`);
      } catch (error) {
        console.error("Could not import Taskly data:", error);
        setNotice(error instanceof Error ? error.message : "Could not read that file.");
      } finally { event.target.value = ""; }
    };
    reader.onerror = () => setNotice("Could not read that file.");
    reader.readAsText(file);
  }

  function selectPage(page) {
    setActivePage(page);
    setShowMobileNav(false);
    if (page !== "Projects") setCategoryFilter("All projects");
  }

  function addProject(event) {
    event.preventDefault();
    const project = newProject.trim();
    if (!project) return;
    if (categories.some((category) => category.toLowerCase() === project.toLowerCase())) {
      setNotice("That project already exists.");
      return;
    }
    setProjects((current) => [...current, project]);
    setNewProject("");
    setCategoryFilter(project);
  }

  async function handleSignOut() {
    try {
      await onSignOut();
    } catch (error) {
      console.error("Could not sign out of Taskly:", error);
      setNotice(error instanceof Error ? error.message : "Could not sign out. Please try again.");
    }
  }

  const heading = activePage === "Dashboard" ? "Your productivity, in focus." : activePage === "My Tasks" ? "All your tasks, in one place." : activePage === "Today" ? "Make today count." : activePage === "Upcoming" ? "A clear view of what's next." : activePage === "Calendar" ? "Your time, beautifully planned." : activePage === "Completed" ? "Look how far you've come." : activePage === "Projects" ? "Big things, broken down." : activePage === "Analytics" ? "Small steps add up." : "Make Taskly yours.";
  const timeDisplay = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`;

  return (
    <div className="app-shell">
      {showMobileNav && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setShowMobileNav(false)} />}
      <aside className={`sidebar ${showMobileNav ? "sidebar-open" : ""}`}>
        <div className="brand"><div className="brand-mark"><Check size={19} strokeWidth={3} /></div><span>taskly<span className="brand-dot">.</span></span></div>
        <button className="workspace-switch" onClick={() => selectPage("Projects")}><span className="workspace-avatar">F</span><span className="workspace-copy"><strong>Faraz's space</strong><small>Personal workspace</small></span><ChevronDown size={15} /></button>
        <p className="nav-caption">WORKSPACE</p>
        <nav className="primary-nav" aria-label="Main navigation">
          {NAV_ITEMS.map(({ label, icon: Icon }) => (
            <button key={label} className={`nav-link ${activePage === label ? "active" : ""}`} onClick={() => selectPage(label)}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {label === "My Tasks" && <span className="nav-count">{pendingCount}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-projects">
          <div className="section-label"><span>YOUR PROJECTS</span><button aria-label="Add project" onClick={() => selectPage("Projects")}><Plus size={15} /></button></div>
          {categories.slice(0, 4).map((category, index) => <button key={category} className={`project-link ${categoryFilter === category && activePage === "Projects" ? "project-selected" : ""}`} onClick={() => { setCategoryFilter(category); selectPage("Projects"); }}><span className={`project-dot dot-${index % 4}`} />{category}</button>)}
          {!categories.length && <span className="empty-sidebar">Projects will appear here</span>}
        </div>
        <div className="sidebar-bottom">
          <div className="focus-mini"><div className="focus-mini-icon"><Zap size={16} /></div><div><strong>Need a focus boost?</strong><span>Start a focus session</span></div><button aria-label="Go to focus timer" onClick={() => selectPage("Analytics")}><ChevronRight size={16} /></button></div>
          <button className={`nav-link ${activePage === "Settings" ? "active" : ""}`} onClick={() => selectPage("Settings")}><Settings size={18} /><span>Settings</span></button>
          <button className="nav-link" onClick={handleSignOut}><LogOut size={18} /><span>Sign out</span></button>
          <div className="user-card"><div className="user-avatar">{(settings.name || "F").charAt(0).toUpperCase()}</div><div className="user-copy"><strong>{settings.name || "Your profile"}</strong><span>Personal plan</span></div><button title="Settings" aria-label="Open settings" onClick={() => selectPage("Settings")}><MoreHorizontal size={18} /></button></div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><button className="mobile-menu" aria-label="Open navigation" onClick={() => setShowMobileNav(true)}><Menu size={20} /></button><span>Workspace</span><ChevronRight size={14} /><strong>{activePage}</strong></div>
          <div className="topbar-actions"><label className="global-search"><Search size={16} /><input value={query} onChange={(event) => { setQuery(event.target.value); if (event.target.value) setActivePage("My Tasks"); }} placeholder="Search anything..." /><kbd>⌘ K</kbd></label><button className="icon-button notification-button" aria-label={`${overdueCount} overdue tasks; open task list`} title={`${overdueCount} overdue tasks`} onClick={() => selectPage("My Tasks")}><Bell size={18} />{overdueCount > 0 && <span className="notification-dot" />}</button><div className="top-avatar">{(settings.name || "F").charAt(0).toUpperCase()}</div></div>
        </header>

        <div className="page-content">
        <div className="welcome-row">
          <div><div className="date-kicker"><Sparkles size={14} /> YOUR PRODUCTIVITY SPACE <span>·</span> {now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase()}</div><h1>{activePage === "Dashboard" ? `Good ${now.getHours() < 12 ? "morning" : now.getHours() < 18 ? "afternoon" : "evening"}, ${settings.name}!` : activePage}</h1><p>{heading}</p></div>
            <button className="primary-button" onClick={() => openTask()}><Plus size={17} /> New task</button>
          </div>

          {activePage === "Dashboard" && <Dashboard now={now} tasks={tasks} doneCount={doneCount} pendingCount={pendingCount} overdueCount={overdueCount} progress={progress} onAdd={() => openTask()} onToggle={toggleTask} onEdit={openTask} onView={selectPage} />}
          {activePage === "Calendar" && <CalendarView tasks={tasks} calendarDate={calendarDate} setCalendarDate={setCalendarDate} mode={calendarMode} setMode={setCalendarMode} selectedDate={selectedDate} setSelectedDate={setSelectedDate} onAdd={openTask} onToggle={toggleTask} onEdit={openTask} />}
          {activePage === "Projects" && <ProjectsView categories={categories} tasks={tasks} selected={categoryFilter} setSelected={setCategoryFilter} newProject={newProject} setNewProject={setNewProject} onAdd={addProject} onOpenTasks={() => setActivePage("My Tasks")} />}
          {activePage === "Analytics" && <AnalyticsView tasks={tasks} doneCount={doneCount} focusSessions={focusSessions} secondsLeft={secondsLeft} timeDisplay={timeDisplay} timerRunning={timerRunning} setTimerRunning={setTimerRunning} setSecondsLeft={setSecondsLeft} focusLength={focusLength} setFocusLength={updateFocusLength} />}
          {activePage === "Settings" && <SettingsView settings={settings} setSettings={setSettings} onFocusLength={updateFocusLength} onExport={exportData} onImport={() => importRef.current?.click()} />}
          {["My Tasks", "Today", "Upcoming", "Completed"].includes(activePage) && (
            <TaskListView tasks={filteredTasks} categories={categories} query={query} setQuery={setQuery} priorityFilter={priorityFilter} setPriorityFilter={setPriorityFilter} categoryFilter={categoryFilter} setCategoryFilter={setCategoryFilter} statusFilter={statusFilter} setStatusFilter={setStatusFilter} sortBy={sortBy} setSortBy={setSortBy} onAdd={() => openTask()} onToggle={toggleTask} onEdit={openTask} onDelete={deleteTask} activePage={activePage} />
          )}
          <footer className="page-footer"><span>Made for a more productive you.</span><span>✦</span></footer>
        </div>
      </main>
      <input ref={importRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={importData} />
      {showTaskDialog && <TaskDialog task={dialogTask} defaults={dialogDefaults} categories={categories} onClose={() => setShowTaskDialog(false)} onSave={saveTask} />}
      {notice && <div className="toast" role="status"><CheckCircle2 size={17} />{notice}<button aria-label="Dismiss notification" onClick={() => setNotice("")}><X size={15} /></button></div>}
    </div>
  );
}

function Dashboard({ now, tasks, doneCount, pendingCount, overdueCount, progress, onAdd, onToggle, onEdit, onView }) {
  const today = tasks.filter((task) => task.dueDate === todayString());
  const upcoming = tasks.filter((task) => !task.done && task.dueDate > todayString()).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 3);
  const completedThisWeek = tasks.filter((task) => task.done && task.completedAt && now.getTime() - new Date(task.completedAt).getTime() < 7 * 86400000).length;
  return <>
    <section className="stats-grid">
      <StatCard label="Total tasks" value={tasks.length} icon={ListTodo} tone="violet" helper="Across all your projects" />
      <StatCard label="Completed" value={doneCount} icon={CheckCheck} tone="green" helper={`${progress}% of all tasks`} />
      <StatCard label="In progress" value={pendingCount} icon={Activity} tone="blue" helper="Ready when you are" />
      <StatCard label="Overdue" value={overdueCount} icon={Clock3} tone="orange" helper={overdueCount ? "Needs your attention" : "You're all caught up"} />
    </section>
    <div className="dashboard-grid">
      <section className="panel productivity-panel">
        <div className="panel-title-row"><div><h2>Productivity</h2><p>A little progress goes a long way.</p></div><button className="soft-icon-button" aria-label="View analytics" onClick={() => onView("Analytics")}><ArrowUpDown size={16} /></button></div>
        <div className="progress-content"><div className="progress-ring" style={{ "--progress": `${progress}%` }}><div><strong>{progress}%</strong><span>complete</span></div></div><div className="progress-copy"><strong>{progress >= 75 ? "You're on a roll!" : progress >= 40 ? "Great momentum." : "Every step counts."}</strong><p>{doneCount} of {tasks.length} tasks completed. Keep building your momentum.</p><div className="mini-legend"><span><i className="legend-dot purple-dot" /> Completed <b>{doneCount}</b></span><span><i className="legend-dot gray-dot" /> Remaining <b>{pendingCount}</b></span></div></div></div>
        <div className="progress-bottom"><span><Flame size={15} /> {completedThisWeek} completed this week</span><button onClick={() => onView("Analytics")}>View analytics <ChevronRight size={14} /></button></div>
      </section>
      <section className="panel focus-promo"><div className="focus-orb"><Target size={23} /></div><span className="focus-label">YOUR FOCUS SPACE</span><h2>Make room for<br />deep work.</h2><p>Give one thing your full attention. The rest can wait.</p><button className="focus-button" onClick={() => onView("Analytics")}><Zap size={16} /> Start a focus session</button><div className="focus-decoration focus-decoration-one" /><div className="focus-decoration focus-decoration-two" /></section>
    </div>
    <section className="panel task-overview-panel">
      <div className="panel-title-row"><div><div className="title-with-icon"><div className="title-icon"><CheckCircle2 size={17} /></div><h2>Today's tasks</h2><span className="count-pill">{today.filter((task) => !task.done).length} left</span></div><p>A thoughtful plan for today.</p></div><button className="text-button" onClick={() => onView("Today")}>View all <ChevronRight size={15} /></button></div>
      {today.length ? <div className="dashboard-task-list">{today.slice(0, 4).map((task) => <TaskRow key={task.id} task={task} onToggle={onToggle} onEdit={onEdit} />)}</div> : <EmptyState title="A little breathing room" text="Nothing is scheduled for today. Add a task whenever you're ready." onAction={onAdd} actionLabel="Add a task" />}
      <div className="upcoming-strip"><div className="upcoming-heading"><div className="title-icon blue-tint"><CalendarDays size={16} /></div><div><h3>Coming up</h3><span>Your next deadlines</span></div><button className="text-button" onClick={() => onView("Upcoming")}>See schedule <ChevronRight size={15} /></button></div>
        {upcoming.length ? <div className="upcoming-items">{upcoming.map((task) => <button key={task.id} className="upcoming-item" onClick={() => onEdit(task)}><div className="upcoming-date"><strong>{dateLabel(task.dueDate, { day: "numeric" })}</strong><span>{dateLabel(task.dueDate, { month: "short" })}</span></div><div className="upcoming-task"><strong>{task.title}</strong><span>{task.category || "Personal"}</span></div><span className={`priority-mark priority-${task.priority?.toLowerCase()}`} /></button>)}</div> : <p className="upcoming-empty">Your upcoming deadlines will show up here.</p>}
      </div>
    </section>
  </>;
}

function StatCard({ label, value, icon: Icon, tone, helper }) {
  return <article className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={18} /></div><span className="stat-label">{label}</span><div className="stat-value">{value}</div><span className="stat-helper">{helper}</span><span className={`stat-decoration ${tone}`} /></article>;
}

function TaskRow({ task, onToggle, onEdit, onDelete }) {
  const subtaskCount = task.subtasks?.length || 0;
  const completedSubtasks = (task.subtasks || []).filter((item) => typeof item === "object" && item.done).length;
  return <div className={`task-row ${task.done ? "task-done" : ""}`}>
    <button className={`task-check ${task.done ? "is-checked" : ""}`} aria-label={task.done ? "Mark as incomplete" : "Mark as complete"} onClick={() => onToggle(task)}>{task.done && <Check size={13} strokeWidth={3} />}</button>
    <button className="task-main" onClick={() => onEdit(task)}><span className="task-title">{task.title}</span><span className="task-description">{task.description || (subtaskCount ? `${completedSubtasks} of ${subtaskCount} subtasks complete` : "No description")}</span></button>
    {task.category && <span className="category-chip">{task.category}</span>}
    {task.tags?.length > 0 && <span className="task-tags">{task.tags.slice(0, 2).map((tag) => <span key={tag}>#{tag}</span>)}{task.tags.length > 2 && <span>+{task.tags.length - 2}</span>}</span>}
    <span className={`priority-label priority-${task.priority?.toLowerCase() || "medium"}`}><i />{task.priority || "Medium"}</span>
    {task.dueDate && <span className={`task-due ${isOverdue(task) ? "due-overdue" : ""}`}><CalendarDays size={14} />{dateLabel(task.dueDate)}</span>}
    <div className="row-actions"><button title="Edit task" aria-label="Edit task" onClick={() => onEdit(task)}><Pencil size={15} /></button>{onDelete && <button title="Delete task" aria-label="Delete task" onClick={() => onDelete(task.id)}><Trash2 size={15} /></button>}</div>
  </div>;
}

function EmptyState({ title, text, actionLabel, onAction }) {
  return <div className="empty-state"><div className="empty-icon"><ListTodo size={21} /></div><strong>{title}</strong><p>{text}</p>{onAction && <button className="text-button" onClick={onAction}>{actionLabel} <Plus size={15} /></button>}</div>;
}

function TaskListView({ tasks, categories, query, setQuery, priorityFilter, setPriorityFilter, categoryFilter, setCategoryFilter, statusFilter, setStatusFilter, sortBy, setSortBy, onAdd, onToggle, onEdit, onDelete, activePage }) {
  return <section className="panel task-manager-panel">
    <div className="list-heading"><div><div className="title-with-icon"><div className="title-icon"><ListTodo size={17} /></div><h2>{activePage === "My Tasks" ? "All tasks" : activePage === "Today" ? "Today's plan" : activePage === "Upcoming" ? "Coming up" : "Completed tasks"}</h2><span className="count-pill">{tasks.length}</span></div><p>Stay on top of the things that matter.</p></div></div>
    <div className="filter-toolbar">
      <label className="list-search"><Search size={15} /><input aria-label="Search tasks" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tasks..." /></label>
      <label className="select-filter"><SlidersHorizontal size={14} /><select aria-label="Filter by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}><option>All priorities</option><option>High</option><option>Medium</option><option>Low</option></select></label>
      <label className="select-filter"><Tag size={14} /><select aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option>All projects</option>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
      <label className="select-filter status-select"><select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All tasks</option><option>Completed</option><option>Pending</option></select></label>
      <label className="sort-filter"><ArrowDownWideNarrow size={15} /><select aria-label="Sort tasks" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option>Due date</option><option>Creation date</option><option>Priority</option></select></label>
    </div>
    {tasks.length ? <div className="task-list-container">{tasks.map((task) => <TaskRow key={task.id} task={task} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} />)}</div> : <EmptyState title={query ? "No matching tasks" : "Nothing on your list"} text={query ? "Try a different search or adjust your filters." : "Enjoy the breathing room, or add a new task to get started."} onAction={!query && activePage !== "Completed" ? onAdd : undefined} actionLabel="Create a task" />}
  </section>;
}

function TaskDialog({ task, defaults, categories, onClose, onSave }) {
  const [title, setTitle] = useState(task?.title || "");
  const [description, setDescription] = useState(task?.description || "");
  const [dueDate, setDueDate] = useState(task?.dueDate || defaults.dueDate || "");
  const [priority, setPriority] = useState(task?.priority || "Medium");
  const [category, setCategory] = useState(task?.category || "Personal");
  const [tagsText, setTagsText] = useState((task?.tags || []).join(", "));
  const [subtasks, setSubtasks] = useState((task?.subtasks || []).map((subtask) => typeof subtask === "string" ? { title: subtask, done: false } : { title: subtask.title, done: Boolean(subtask.done) }));
  const [subtaskInput, setSubtaskInput] = useState("");
  const [recurrence, setRecurrence] = useState(task?.recurrence || "none");
  const [error, setError] = useState("");

  function submit(event) {
    event.preventDefault();
    if (!title.trim()) { setError("Give your task a name before saving."); return; }
    onSave({ title: title.trim(), description: description.trim(), dueDate, priority, category: category.trim() || "Personal", tags: tagsText.split(",").map((tag) => tag.trim()).filter(Boolean), subtasks, recurrence });
  }

  function addSubtask(event) {
    event.preventDefault();
    const value = subtaskInput.trim();
    if (!value) return;
    setSubtasks((current) => [...current, { title: value, done: false }]);
    setSubtaskInput("");
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><form className="task-modal" onSubmit={submit}>
    <div className="modal-heading"><div><span className="modal-kicker">{task ? "MAKE IT JUST RIGHT" : "ONE THING AT A TIME"}</span><h2>{task ? "Edit task" : "Create a task"}</h2></div><button type="button" className="modal-close" aria-label="Close dialog" onClick={onClose}><X size={19} /></button></div>
    <label className="field-label">Task name<input autoFocus maxLength="120" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="What needs to get done?" /></label>
    <label className="field-label">Description <span className="field-optional">OPTIONAL</span><textarea rows="3" maxLength="500" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Add a little more context..." /></label>
    <div className="form-grid">
      <label className="field-label">Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
      <label className="field-label">Priority<select value={priority} onChange={(event) => setPriority(event.target.value)}><option>Low</option><option>Medium</option><option>High</option></select></label>
      <label className="field-label">Project<select value={category} onChange={(event) => setCategory(event.target.value)}>{[...new Set(["Personal", "Work", ...categories, category])].map((item) => <option key={item}>{item}</option>)}</select></label>
      <label className="field-label">Repeat<select value={recurrence} onChange={(event) => setRecurrence(event.target.value)}><option value="none">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="monthly">Every month</option></select></label>
    </div>
    <label className="field-label">Tags <span className="field-optional">COMMA SEPARATED</span><input value={tagsText} onChange={(event) => setTagsText(event.target.value)} placeholder="design, focus, personal" /></label>
    <div className="field-label"><span>Subtasks <span className="field-optional">{subtasks.length || "OPTIONAL"}</span></span>{subtasks.map((subtask, index) => <div className="subtask-editor-row" key={`${subtask.title}-${index}`}><button type="button" className={`task-check subtask-check ${subtask.done ? "is-checked" : ""}`} aria-label={subtask.done ? `Mark ${subtask.title} incomplete` : `Complete ${subtask.title}`} onClick={() => setSubtasks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, done: !item.done } : item))}>{subtask.done && <Check size={12} />}</button><span className={subtask.done ? "subtask-done" : ""}>{subtask.title}</span><button type="button" aria-label={`Remove ${subtask.title}`} onClick={() => setSubtasks((current) => current.filter((_, itemIndex) => itemIndex !== index))}><X size={14} /></button></div>)}<div className="subtask-add-row"><input value={subtaskInput} onChange={(event) => setSubtaskInput(event.target.value)} placeholder="Add a subtask..." /><button type="button" aria-label="Add subtask" onClick={addSubtask}><Plus size={16} /></button></div></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Check size={16} />{task ? "Save changes" : "Create task"}</button></div>
  </form></div>;
}

function CalendarView({ tasks, calendarDate, setCalendarDate, mode, setMode, selectedDate, setSelectedDate, onAdd, onToggle, onEdit }) {
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const start = new Date(year, month, 1 - firstDay);
  const days = mode === "Week" ? Array.from({ length: 7 }, (_, index) => { const date = new Date(selectedDate + "T12:00:00"); date.setDate(date.getDate() - date.getDay() + index); return date; }) : Array.from({ length: 42 }, (_, index) => { const date = new Date(start); date.setDate(start.getDate() + index); return date; });
  const selectedTasks = tasks.filter((task) => task.dueDate === selectedDate);
  const moveCalendar = (amount) => {
    if (mode === "Week") {
      const next = new Date(`${selectedDate}T12:00:00`);
      next.setDate(next.getDate() + amount * 7);
      setSelectedDate(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`);
      setCalendarDate(next);
      return;
    }
    setCalendarDate(new Date(year, month + amount, 1));
  };
  const dateValue = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return <div className="calendar-layout"><section className="panel calendar-panel"><div className="calendar-toolbar"><div><h2>{calendarDate.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2><p>Make time for what matters.</p></div><div className="calendar-controls"><button className="secondary-button today-button" onClick={() => { setCalendarDate(new Date()); setSelectedDate(todayString()); }}>Today</button><button className="calendar-arrow" aria-label={`Previous ${mode.toLowerCase()}`} onClick={() => moveCalendar(-1)}><ChevronLeft size={17} /></button><button className="calendar-arrow" aria-label={`Next ${mode.toLowerCase()}`} onClick={() => moveCalendar(1)}><ChevronRight size={17} /></button><div className="segmented-control">{["Week", "Month"].map((item) => <button key={item} className={mode === item ? "selected" : ""} onClick={() => setMode(item)}>{item}</button>)}</div></div></div>
    <div className={`calendar-grid ${mode === "Week" ? "week-mode" : ""}`}>{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div key={day} className="calendar-weekday">{day}</div>)}{days.map((date) => { const key = dateValue(date); const dayTasks = tasks.filter((task) => task.dueDate === key); return <button key={key} className={`calendar-day ${date.getMonth() !== month && mode !== "Week" ? "outside-month" : ""} ${key === todayString() ? "is-today" : ""} ${key === selectedDate ? "is-selected" : ""}`} onClick={() => { setSelectedDate(key); if (mode === "Week") setCalendarDate(date); }}><span className="calendar-day-number">{date.getDate()}</span>{dayTasks.slice(0, 2).map((task) => <span key={task.id} className={`calendar-task-chip ${task.done ? "chip-done" : `chip-${task.priority?.toLowerCase()}`}`}>{task.title}</span>)}{dayTasks.length > 2 && <span className="more-events">+{dayTasks.length - 2} more</span>}</button>; })}</div>
    </section><section className="panel selected-day-panel"><div className="selected-day-heading"><div><span className="modal-kicker">YOUR SCHEDULE</span><h3>{selectedDate === todayString() ? "Today" : dateLabel(selectedDate, { weekday: "long", month: "long", day: "numeric" })}</h3></div><button className="soft-icon-button" aria-label="Add task for selected date" onClick={() => onAdd(null, { dueDate: selectedDate })}><Plus size={17} /></button></div>{selectedTasks.length ? selectedTasks.map((task) => <TaskRow key={task.id} task={task} onToggle={onToggle} onEdit={onEdit} />) : <div className="calendar-empty"><CalendarDays size={20} /><span>A clear day. Make it count.</span><button onClick={() => onAdd(null, { dueDate: selectedDate })}>Add a task for this day</button></div>}</section></div>;
}

function ProjectsView({ categories, tasks, selected, setSelected, newProject, setNewProject, onAdd, onOpenTasks }) {
  return <><form className="project-create panel" onSubmit={onAdd}><div className="project-create-icon"><FolderKanban size={20} /></div><div><strong>Start a new project</strong><p>Give your next big idea a home.</p></div><input value={newProject} onChange={(event) => setNewProject(event.target.value)} placeholder="e.g. Website refresh" aria-label="New project name" /><button type="submit" className="primary-button"><Plus size={16} /> Add project</button></form>
    {categories.length ? <div className="project-grid">{categories.map((category, index) => { const projectTasks = tasks.filter((task) => task.category === category); const complete = projectTasks.filter((task) => task.done).length; const percent = projectTasks.length ? Math.round(complete / projectTasks.length * 100) : 0; return <button key={category} className={`project-card panel ${selected === category ? "project-card-selected" : ""}`} onClick={() => { setSelected(category); onOpenTasks(); }}><div className="project-card-top"><div className={`project-card-icon dot-${index % 4}`}><FolderKanban size={19} /></div><Ellipsis size={18} /></div><h3>{category}</h3><p>{projectTasks.length} {projectTasks.length === 1 ? "task" : "tasks"}</p><div className="project-progress"><span style={{ width: `${percent}%` }} /></div><div className="project-progress-foot"><span>{complete} completed</span><strong>{percent}%</strong></div></button>; })}</div> : <section className="panel"><EmptyState title="A fresh start" text="Create a project to bring related tasks together." /></section>}</>;
}

function AnalyticsView({ tasks, doneCount, focusSessions, secondsLeft, timeDisplay, timerRunning, setTimerRunning, setSecondsLeft, focusLength, setFocusLength }) {
  const dailyData = Array.from({ length: 7 }, (_, index) => { const date = new Date(); date.setDate(date.getDate() - (6 - index)); const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; return { day: date.toLocaleDateString(undefined, { weekday: "short" }), count: tasks.filter((task) => task.done && (task.completedAt || "").slice(0, 10) === key).length }; });
  const max = Math.max(...dailyData.map((item) => item.count), 1);
  return <><div className="analytics-grid"><section className="panel chart-panel"><div className="panel-title-row"><div><h2>Your week, at a glance</h2><p>Tasks completed in the last seven days.</p></div><span className="chart-period"><Activity size={14} /> This week</span></div><div className="bar-chart">{dailyData.map((item) => <div className="bar-column" key={item.day}><span className="bar-count">{item.count || ""}</span><div className="bar-track"><span className={item.count ? "bar-filled" : ""} style={{ height: `${Math.max(8, item.count / max * 100)}%` }} /></div><span className="bar-day">{item.day}</span></div>)}</div></section>
      <section className="panel analytics-summary"><span className="modal-kicker">YOUR MOMENTUM</span><h2>Keep showing up.</h2><p>Progress isn't about perfect days. It's about coming back to what matters.</p><div className="summary-metrics"><div><span>Tasks completed</span><strong>{doneCount}</strong></div><div><span>Focus sessions</span><strong>{focusSessions}</strong></div></div></section></div>
      <section className="panel pomodoro-panel"><div className="pomodoro-info"><div className="pomodoro-icon"><Zap size={20} /></div><span className="modal-kicker">POMODORO TIMER</span><h2>One thing at a time.</h2><p>Choose a focus session length, then give yourself permission to focus on just one thing.</p><label className="duration-select">Session length <select value={focusLength} onChange={(event) => { setFocusLength(Number(event.target.value)); setTimerRunning(false); }}><option value="15">15 minutes</option><option value="25">25 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option></select></label></div><div className="timer-face"><div className="timer-ring"><strong>{timeDisplay}</strong><span>{timerRunning ? "FOCUSING" : secondsLeft === 0 ? "COMPLETE" : "READY WHEN YOU ARE"}</span></div><div className="timer-controls"><button className="primary-button" onClick={() => { if (secondsLeft === 0) setSecondsLeft(focusLength * 60); setTimerRunning(!timerRunning); }}>{timerRunning ? "Pause session" : secondsLeft === 0 ? "Start again" : "Start focusing"}</button>{(timerRunning || secondsLeft !== focusLength * 60) && <button className="secondary-button" onClick={() => { setTimerRunning(false); setSecondsLeft(focusLength * 60); }}>Reset</button>}</div></div></section></>;
}

function SettingsView({ settings, setSettings, onFocusLength, onExport, onImport }) {
  return <div className="settings-layout"><section className="panel settings-panel"><div className="settings-heading"><div className="settings-section-icon"><Settings size={18} /></div><div><h2>Personal preferences</h2><p>A workspace that feels like yours.</p></div></div><label className="settings-field"><span><strong>Your name</strong><small>Personalize your Taskly experience.</small></span><input value={settings.name} maxLength="40" onChange={(event) => setSettings((current) => ({ ...current, name: event.target.value }))} /></label><div className="settings-field"><span><strong>Appearance</strong><small>Choose the look that works for you.</small></span><div className="theme-picker"><button className={settings.theme === "light" ? "theme-selected" : ""} onClick={() => setSettings((current) => ({ ...current, theme: "light" }))}><Sun size={16} /> Light</button><button className={settings.theme === "dark" ? "theme-selected" : ""} onClick={() => setSettings((current) => ({ ...current, theme: "dark" }))}><Moon size={16} /> Dark</button></div></div><div className="settings-field"><span><strong>Focus session</strong><small>Set your default Pomodoro length.</small></span><select value={settings.focusLength} onChange={(event) => onFocusLength(Number(event.target.value))}><option value="15">15 minutes</option><option value="25">25 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option></select></div><div className="settings-field"><span><strong>Password</strong><small>Set or change the password you use to sign in, for example in the home-screen app.</small></span><button className="secondary-button" onClick={() => window.location.assign("/reset-password")}><Pencil size={15} /> Change password</button></div></section>
    <section className="panel settings-panel"><div className="settings-heading"><div className="settings-section-icon lavender"><Activity size={18} /></div><div><h2>Your data</h2><p>Your tasks stay safely on this device.</p></div></div><div className="settings-field"><span><strong>Export your data</strong><small>Download tasks and preferences as a JSON backup.</small></span><button className="secondary-button" onClick={onExport}><Download size={15} /> Export JSON</button></div><div className="settings-field"><span><strong>Import a backup</strong><small>Restore Taskly tasks from a JSON file.</small></span><button className="secondary-button" onClick={onImport}><Upload size={15} /> Import JSON</button></div><div className="privacy-note"><CircleHelp size={15} /><span>Taskly stores your data locally in this browser. Export a backup if you plan to clear browser data.</span></div></section></div>;
}

export default App;
