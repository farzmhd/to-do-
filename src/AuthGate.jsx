import { lazy, Suspense, useEffect, useState } from "react";
import {
  ArrowRight, Check, Eye, EyeOff, LockKeyhole, Mail, Moon, Sparkles, Sun, UserRound,
} from "lucide-react";
import { getSupabaseClient } from "./lib/supabase.js";
import "./App.css";
import "./Auth.css";

const App = lazy(() => import("./App.jsx"));

function readStoredTheme() {
  try {
    const settings = JSON.parse(localStorage.getItem("taskly-settings") || "{}");
    return settings.theme === "dark" ? "dark" : "light";
  } catch (error) {
    console.error("Could not load the saved Taskly theme:", error);
    return "light";
  }
}

function authErrorMessage(error) {
  const message = String(error?.message || "").toLowerCase();
  if (message.includes("invalid login credentials")) return "That email and password don't match. Please try again.";
  if (message.includes("already registered") || message.includes("already been registered")) return "An account with this email already exists. Try signing in instead.";
  if (message.includes("password") && (message.includes("characters") || message.includes("length"))) return "Choose a longer password and try again.";
  if (message.includes("session missing") || message.includes("invalid token") || message.includes("expired")) return "This password reset link is invalid or has expired. Request a new one.";
  if (message.includes("rate limit") || message.includes("too many requests")) return "Too many attempts. Please wait a moment and try again.";
  return error?.message || "We couldn't complete that request. Please try again.";
}

function initializeSupabase() {
  try {
    return { client: getSupabaseClient(), error: "" };
  } catch (error) {
    console.error("Supabase authentication is unavailable:", error);
    return {
      client: null,
      error: error instanceof Error ? error.message : "Supabase is not configured.",
    };
  }
}

function AuthGate() {
  const [supabaseState] = useState(initializeSupabase);
  const { client, error: configurationError } = supabaseState;
  const [user, setUser] = useState(null);
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const profileName = typeof user?.user_metadata?.name === "string" ? user.user_metadata.name : "";
  const [loading, setLoading] = useState(Boolean(client));
  const [sessionError, setSessionError] = useState("");
  const [theme, setTheme] = useState(readStoredTheme);
  const [themeError, setThemeError] = useState("");

  useEffect(() => {
    if (!client) return undefined;
    let active = true;
    const authEventRevision = { current: 0 };
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      authEventRevision.current += 1;
      setUser(session?.user || null);
      setSessionError("");
      if (!session) setTheme(readStoredTheme());
      setLoading(false);
    });

    const initialRevision = authEventRevision.current;
    client.auth.getSession()
      .then(({ data, error }) => {
        if (!active || authEventRevision.current !== initialRevision) return;
        if (error) {
          console.error("Could not restore the Supabase session:", error);
          setSessionError("We couldn't restore your saved session. Please sign in again.");
        } else {
          setUser(data.session?.user || null);
        }
        setLoading(false);
      })
      .catch((error) => {
        if (!active || authEventRevision.current !== initialRevision) return;
        console.error("Could not restore the Supabase session:", error);
        setSessionError("We couldn't restore your saved session. Please sign in again.");
        setLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [client]);

  useEffect(() => {
    function handlePopState() {
      setPathname(window.location.pathname);
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      "content",
      theme === "dark" ? "#16151e" : "#f7f7fb",
    );
  }, [theme]);

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    setThemeError("");

    try {
      const settings = JSON.parse(localStorage.getItem("taskly-settings") || "{}");
      localStorage.setItem("taskly-settings", JSON.stringify({ ...settings, theme: nextTheme }));
    } catch (error) {
      console.error("Could not save the Taskly theme:", error);
      setThemeError("Your theme changed for this session but couldn't be saved.");
    }
  }

  async function signOut() {
    if (!client) throw new Error("Supabase is not configured. Please try again after setup.");
    const { error } = await client.auth.signOut();
    if (error) throw error;
  }

  function navigate(path) {
    if (window.location.pathname !== path) window.history.pushState({}, "", path);
    setPathname(path);
  }

  async function returnToLogin() {
    if (user) await signOut();
    navigate("/");
  }

  if (loading) {
    return <div className="auth-status-screen" role="status"><span className="auth-loader" />Checking your session…</div>;
  }

  if (configurationError || !client) {
    return (
      <div className="auth-status-screen auth-status-error" role="alert">
        <strong>Taskly authentication is unavailable</strong>
        <span>{configurationError || "Supabase is not configured."}</span>
      </div>
    );
  }

  if (pathname === "/reset-password") {
    return (
      <AuthScreen
        key={pathname}
        client={client}
        theme={theme}
        themeError={themeError}
        sessionError={sessionError}
        initialMode="reset"
        hasRecoverySession={Boolean(user)}
        onToggleTheme={toggleTheme}
        onClearSessionError={() => setSessionError("")}
        onReturnToLogin={returnToLogin}
      />
    );
  }

  if (user) {
    return (
      <Suspense fallback={<div className="auth-status-screen" role="status"><span className="auth-loader" />Loading your workspace…</div>}>
        <App onSignOut={signOut} profileName={profileName} />
      </Suspense>
    );
  }

  return (
    <AuthScreen
      key={pathname}
      client={client}
      theme={theme}
      themeError={themeError}
      sessionError={sessionError}
      initialMode="login"
      hasRecoverySession={false}
      onToggleTheme={toggleTheme}
      onClearSessionError={() => setSessionError("")}
      onReturnToLogin={() => navigate("/")}
    />
  );
}

function AuthScreen({
  client,
  theme,
  themeError,
  sessionError,
  initialMode,
  hasRecoverySession,
  onToggleTheme,
  onClearSessionError,
  onReturnToLogin,
}) {
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [passwordUpdated, setPasswordUpdated] = useState(false);

  function changeMode(nextMode) {
    setMode(nextMode);
    setErrorMessage("");
    setSuccessMessage("");
    setPasswordUpdated(false);
    onClearSessionError();
  }

  async function handleReturnToLogin() {
    setErrorMessage("");
    try {
      await onReturnToLogin();
    } catch (error) {
      console.error("Could not return to the Taskly login page:", error);
      setErrorMessage(authErrorMessage(error));
    }
  }

  async function submit(event) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const normalizedEmail = email.trim().toLowerCase();
    const needsEmail = mode !== "reset";
    const needsPassword = mode === "login" || mode === "signup";
    if (mode === "reset" && !hasRecoverySession) {
      setErrorMessage("This password reset link is invalid or has expired. Request a new one.");
      return;
    }
    if (mode === "signup" && !name.trim()) {
      setErrorMessage("Enter your name to create an account.");
      return;
    }
    if (mode === "signup" && name.trim().length > 40) {
      setErrorMessage("Your name must be 40 characters or fewer.");
      return;
    }
    if (needsEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setErrorMessage("Enter a valid email address.");
      return;
    }
    if (needsPassword && !password) {
      setErrorMessage("Enter your password.");
      return;
    }
    if ((mode === "signup" || mode === "reset") && password.length < 8) {
      setErrorMessage("Your password must be at least 8 characters.");
      return;
    }
    if (mode === "reset" && password !== confirmPassword) {
      setErrorMessage("The passwords don't match. Please confirm your new password.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "signup") {
        const { data, error } = await client.auth.signUp({
          email: normalizedEmail,
          password,
          options: { data: { name: name.trim() } },
        });
        if (error) throw error;

        if (!data.session) {
          setSuccessMessage("Account created. Check your email to confirm your address, then sign in.");
        }
      } else if (mode === "login") {
        const { error } = await client.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) throw error;
      } else if (mode === "forgot") {
        const { error } = await client.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: new URL("/reset-password", window.location.origin).toString(),
        });
        if (error) throw error;
        setSuccessMessage("If an account exists for that email, you'll receive a password reset link shortly.");
      } else {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        setPassword("");
        setConfirmPassword("");
        setPasswordUpdated(true);
        setSuccessMessage("Your password has been updated. Return to login to continue.");
      }
    } catch (error) {
      console.error(`Taskly ${mode} failed:`, error);
      setErrorMessage(authErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";
  const isReset = mode === "reset";
  const resetLinkUnavailable = isReset && !hasRecoverySession;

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
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </header>

          <div className="auth-intro">
            <span className="auth-kicker"><Sparkles size={14} /> YOUR PRODUCTIVITY SPACE</span>
            <h1>
              {isSignup ? "Make space for what matters." : isForgot ? "Forgot your password?" : isReset ? "Choose a new password." : "Welcome back."}
            </h1>
            <p>
              {isSignup
                ? "Create your account and bring your plans together."
                : isForgot
                  ? "Enter your email and we'll send you a secure reset link."
                  : isReset
                    ? "Choose a new password for your Taskly account."
                    : "Sign in to pick up right where you left off."}
            </p>
          </div>

          {resetLinkUnavailable ? (
            <div className="auth-form">
              <p className="auth-message auth-message-error" role="alert">
                This reset link is invalid or has expired. Return to login and request a new link.
              </p>
              {errorMessage && <p className="auth-message auth-message-error" role="alert">{errorMessage}</p>}
              <button className="auth-submit" type="button" onClick={handleReturnToLogin}>
                Return to login <ArrowRight size={17} />
              </button>
            </div>
          ) : passwordUpdated ? (
            <div className="auth-form">
              <p className="auth-message auth-message-success" role="status">{successMessage}</p>
              {errorMessage && <p className="auth-message auth-message-error" role="alert">{errorMessage}</p>}
              <button className="auth-submit" type="button" onClick={handleReturnToLogin}>
                Return to login <ArrowRight size={17} />
              </button>
            </div>
          ) : (
            <form className="auth-form" onSubmit={submit} noValidate>
              {isSignup && (
                <label className="auth-field">
                  <span>Your name</span>
                  <span className="auth-input-wrap">
                    <UserRound size={17} aria-hidden="true" />
                    <input
                      type="text"
                      name="name"
                      autoComplete="name"
                      maxLength={40}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Your name"
                      required
                    />
                  </span>
                </label>
              )}

              {!isReset && (
                <label className="auth-field">
                  <span>Email address</span>
                  <span className="auth-input-wrap">
                    <Mail size={17} aria-hidden="true" />
                    <input
                      type="email"
                      name="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@example.com"
                      required
                    />
                  </span>
                </label>
              )}

              {!isForgot && (
                <label className="auth-field">
                  <span>{isReset ? "New password" : "Password"}</span>
                  <span className="auth-input-wrap">
                    <LockKeyhole size={17} aria-hidden="true" />
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      autoComplete={isSignup || isReset ? "new-password" : "current-password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={isSignup || isReset ? "At least 8 characters" : "Enter your password"}
                      required
                    />
                    <button
                      className="auth-password-toggle"
                      type="button"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </span>
                  {(isSignup || isReset) && <small>Use at least 8 characters.</small>}
                </label>
              )}

              {mode === "login" && (
                <div className="auth-forgot-row">
                  <button className="auth-text-link" type="button" onClick={() => changeMode("forgot")}>
                    Forgot password?
                  </button>
                </div>
              )}

              {isReset && (
                <label className="auth-field">
                  <span>Confirm new password</span>
                  <span className="auth-input-wrap">
                    <LockKeyhole size={17} aria-hidden="true" />
                    <input
                      type={showPassword ? "text" : "password"}
                      name="confirm-password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      placeholder="Enter your new password again"
                      required
                    />
                  </span>
                </label>
              )}

              {(errorMessage || sessionError || themeError) && (
                <p className="auth-message auth-message-error" role="alert">
                  {errorMessage || sessionError || themeError}
                </p>
              )}
              {successMessage && <p className="auth-message auth-message-success" role="status">{successMessage}</p>}

              <button className="auth-submit" type="submit" disabled={submitting}>
                {submitting
                  ? "Please wait…"
                  : isSignup
                    ? "Create account"
                    : isForgot
                      ? "Send reset link"
                      : isReset
                        ? "Update password"
                        : "Sign in"}
                {!submitting && <ArrowRight size={17} />}
              </button>
            </form>
          )}

          {!passwordUpdated && !resetLinkUnavailable && (
            <p className="auth-switch">
              {isSignup
                ? "Already have an account?"
                : isForgot || isReset
                  ? "Remembered your password?"
                  : "New to Taskly?"}
              <button
                type="button"
                onClick={() => {
                  if (isReset) handleReturnToLogin();
                  else changeMode(isSignup || isForgot ? "login" : "signup");
                }}
              >
                {isSignup || isForgot || isReset ? "Return to login" : "Create an account"}
              </button>
            </p>
          )}
          <p className="auth-privacy">Your account is protected by Supabase Authentication.</p>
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
