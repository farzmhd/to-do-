import { lazy, Suspense, useEffect, useState } from "react";
import { ArrowRight, Check, Moon, Sparkles, Sun, UserRound } from "lucide-react";
import "./App.css";
import "./Auth.css";

const App = lazy(() => import("./App.jsx"));

const SETTINGS_KEY = "taskly-settings";
const WELCOMED_KEY = "taskly-welcomed";

function readSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  } catch (error) {
    console.error("Could not load the saved Taskly settings:", error);
    return {};
  }
}

function saveSettings(changes) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...readSettings(), ...changes }));
    return true;
  } catch (error) {
    console.error("Could not save the Taskly settings:", error);
    return false;
  }
}

function readWelcomed() {
  try {
    return localStorage.getItem(WELCOMED_KEY) === "yes";
  } catch {
    return false;
  }
}

function readStoredTheme() {
  return readSettings().theme === "dark" ? "dark" : "light";
}

function AuthGate() {
  const [entered, setEntered] = useState(readWelcomed);
  const [theme, setTheme] = useState(readStoredTheme);
  const [name, setName] = useState(() => {
    const stored = readSettings().name;
    return typeof stored === "string" ? stored : "";
  });

  useEffect(() => {
    // Old links such as /reset-password now simply open Taskly.
    if (window.location.pathname !== "/" || window.location.hash || window.location.search) {
      window.history.replaceState({}, "", "/");
    }
  }, []);

  useEffect(() => {
    if (entered) return;
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      "content",
      theme === "dark" ? "#16151e" : "#f7f7fb",
    );
  }, [theme, entered]);

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    saveSettings({ theme: nextTheme });
  }

  function enter(event) {
    event.preventDefault();
    const trimmedName = name.trim().slice(0, 40);
    if (trimmedName) saveSettings({ name: trimmedName });
    try {
      localStorage.setItem(WELCOMED_KEY, "yes");
    } catch (error) {
      console.error("Could not remember the Taskly welcome:", error);
    }
    setEntered(true);
  }

  function leave() {
    try {
      localStorage.removeItem(WELCOMED_KEY);
    } catch (error) {
      console.error("Could not reset the Taskly welcome:", error);
    }
    setTheme(readStoredTheme());
    setEntered(false);
  }

  if (entered) {
    return (
      <Suspense fallback={<div className="auth-status-screen" role="status"><span className="auth-loader" />Loading your workspace…</div>}>
        <App onSignOut={leave} />
      </Suspense>
    );
  }

  return (
    <main className="auth-page">
      <section className="auth-main">
        <div className="auth-content">
          <header className="auth-header">
            <div className="auth-brand">
              <span className="auth-brand-mark"><Check size={19} strokeWidth={3} /></span>
              <span>taskly<span className="auth-brand-dot">.</span></span>
            </div>
            <button
              className="auth-theme-toggle"
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </header>

          <div className="auth-intro">
            <span className="auth-kicker"><Sparkles size={14} /> YOUR PRODUCTIVITY SPACE</span>
            <h1>Welcome to Taskly.</h1>
            <p>Plan your day, track your tasks and focus on what matters. Everything stays on this device.</p>
          </div>

          <form className="auth-form" onSubmit={enter}>
            <label className="auth-field">
              <span>What should we call you? (optional)</span>
              <span className="auth-input-wrap">
                <UserRound size={17} aria-hidden="true" />
                <input
                  type="text"
                  name="name"
                  autoComplete="given-name"
                  maxLength={40}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Your name"
                />
              </span>
            </label>

            <button className="auth-submit" type="submit">
              Enter Taskly <ArrowRight size={17} />
            </button>
          </form>

          <p className="auth-privacy">No account needed. Your tasks are saved on this device.</p>
        </div>
      </section>

      <aside className="auth-visual" aria-label="Taskly productivity">
        <div className="auth-visual-glow auth-visual-glow-one" />
        <div className="auth-visual-glow auth-visual-glow-two" />
        <div className="auth-visual-top"><span className="auth-visual-mark"><Check size={16} /></span> A calmer way to get things done</div>
        <div className="auth-visual-copy">
          <span className="auth-visual-eyebrow">FOCUS ON THE NEXT RIGHT THING</span>
          <h2>Small steps.<br />Meaningful progress.</h2>
          <p>Bring your tasks, plans, and focus time into one thoughtful space.</p>
          <div className="auth-preview">
            <span className="auth-preview-check"><Check size={13} /></span>
            <span><strong>Plan the week ahead</strong><small>One task at a time</small></span>
            <span className="auth-preview-tag">TODAY</span>
          </div>
          <div className="auth-preview auth-preview-secondary">
            <span className="auth-preview-empty" />
            <span><strong>Make room for deep work</strong><small>Your focus session is ready</small></span>
            <span className="auth-preview-spark">✦</span>
          </div>
        </div>
        <div className="auth-visual-footer"><span>Thoughtful planning, less noise.</span><span>✦</span></div>
      </aside>
    </main>
  );
}

export default AuthGate;
