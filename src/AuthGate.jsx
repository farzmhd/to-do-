import { lazy, Suspense, useEffect, useState } from "react";
import {
  ArrowRight, Check, Eye, EyeOff, LockKeyhole, Mail, Moon, Sparkles, Sun, UserRound,
} from "lucide-react";
import { getEnabledProviders, getSupabaseClient } from "./lib/supabase.js";
import "./App.css";
import "./Auth.css";

const App = lazy(() => import("./App.jsx"));

const RESET_PATH = "/reset-password";
const AUTH_QUERY_KEYS = ["token_hash", "type", "error", "error_code", "error_description"];

// Read email-link results (token_hash or error) once, before the Supabase client
// starts, then strip them from the address bar so they never stay in history.
// Hashes containing access_token are left for supabase-js (detectSessionInUrl).
function readAuthRedirect() {
  if (typeof window === "undefined") return { errorCode: "", tokenHash: "" };
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  const read = (key) => url.searchParams.get(key) || hash.get(key) || "";
  const error = read("error");
  const errorCode = read("error_code") || (error ? error : "");
  const tokenHash = url.searchParams.get("token_hash") && read("type") === "recovery"
    ? url.searchParams.get("token_hash")
    : "";

  const hasQueryParams = AUTH_QUERY_KEYS.some((key) => url.searchParams.has(key));
  const hashHasError = !hash.get("access_token") && (hash.has("error") || hash.has("error_code"));
  if (hasQueryParams || hashHasError) {
    AUTH_QUERY_KEYS.forEach((key) => url.searchParams.delete(key));
    if (hashHasError) url.hash = "";
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }

  return { errorCode, tokenHash };
}

const initialAuthRedirect = readAuthRedirect();

function initialRecoveryState() {
  const { errorCode, tokenHash } = initialAuthRedirect;
  if (errorCode) return { status: errorCode === "otp_expired" ? "expired" : "invalid", tokenHash: "" };
  if (tokenHash) return { status: "pending", tokenHash };
  return { status: "none", tokenHash: "" };
}

function isSessionMissingError(error) {
  const message = String(error?.message || "").toLowerCase();
  return error?.name === "AuthSessionMissingError" || message.includes("session missing");
}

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
  const code = String(error?.code || "").toLowerCase();
  const name = String(error?.name || "").toLowerCase();
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Please confirm your email address before signing in. Check your inbox for the confirmation link.";
  }
  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "That email and password don't match. Check your details and try again, or reset your password.";
  }
  if (
    name === "authretryablefetcherror"
    || error instanceof TypeError
    || ["failed to fetch", "fetch failed", "network error", "networkerror", "load failed"].some((part) => message.includes(part))
  ) {
    return "We couldn't connect to the authentication service. Check your internet connection and try again.";
  }
  if (code === "otp_disabled" || message.includes("signups not allowed for otp")) {
    return "We couldn't find a Taskly account for that email. Check the address, or create an account.";
  }
  if (code === "provider_disabled" || message.includes("provider is not enabled")) {
    return "Google sign-in isn't switched on yet. Please use your email instead.";
  }
  if (message.includes("already registered") || message.includes("already been registered")) return "An account with this email already exists. Try signing in instead.";
  if (message.includes("password") && (message.includes("characters") || message.includes("length"))) return "Choose a longer password and try again.";
  if (message.includes("session missing") || message.includes("invalid token") || message.includes("expired")) return "This password reset link is invalid or has expired. Request a new one.";
  if (code === "over_email_send_rate_limit" || message.includes("email rate limit")) {
    return "Too many emails were sent recently. Only a few reset emails can be sent per hour, so please wait up to an hour and try again. Your last reset email may still work if you haven't opened it.";
  }
  if (message.includes("rate limit") || message.includes("too many requests")) return "Too many attempts. Please wait a moment and try again.";
  return error?.message || "We couldn't complete that request. Please try again.";
}

function isRecoveryLinkError(error) {
  const message = String(error?.message || "").toLowerCase();
  const code = String(error?.code || "").toLowerCase();
  return ["otp_expired", "invalid_token", "session_not_found"].includes(code)
    || message.includes("invalid token")
    || message.includes("invalid otp")
    || message.includes("expired");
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
  const [recovery, setRecovery] = useState(initialRecoveryState);
  const [sessionError, setSessionError] = useState(() => (
    initialAuthRedirect.errorCode && window.location.pathname !== RESET_PATH
      ? "That sign-in link didn't work. It may have expired or already been used. Please try again."
      : ""
  ));
  const [theme, setTheme] = useState(readStoredTheme);
  const [themeError, setThemeError] = useState("");

  useEffect(() => {
    if (!client) return undefined;
    let active = true;
    const authEventRevision = { current: 0 };
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      authEventRevision.current += 1;
      if (event === "PASSWORD_RECOVERY") {
        // A valid recovery link was opened: always show the reset form, even if
        // Supabase fell back to the Site URL instead of /reset-password.
        setRecovery({ status: "session", tokenHash: "" });
        if (window.location.pathname !== RESET_PATH) {
          window.history.replaceState({}, "", RESET_PATH);
          setPathname(RESET_PATH);
        }
      }
      setUser(session?.user || null);
      if (event !== "INITIAL_SESSION") setSessionError("");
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
    // supabase-js clears the local session even when the server session is
    // already gone, so a missing session is not a sign-out failure.
    if (error && !isSessionMissingError(error)) throw error;
    setUser(null);
  }

  function navigate(path) {
    if (window.location.pathname !== path) window.history.pushState({}, "", path);
    setPathname(path);
  }

  async function returnToLogin() {
    if (user) await signOut();
    setRecovery({ status: "none", tokenHash: "" });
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

  if (pathname === RESET_PATH) {
    return (
      <AuthScreen
        key={pathname}
        client={client}
        theme={theme}
        themeError={themeError}
        sessionError={sessionError}
        initialMode="reset"
        hasRecoverySession={Boolean(user)}
        recoveryStatus={recovery.status}
        recoveryTokenHash={recovery.tokenHash}
        onRecoveryVerified={() => setRecovery({ status: "session", tokenHash: "" })}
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
  recoveryStatus = "none",
  recoveryTokenHash = "",
  onRecoveryVerified = () => {},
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
  const [recoveryLinkError, setRecoveryLinkError] = useState("");
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    getEnabledProviders()
      .then((providers) => { if (active) setGoogleEnabled(Boolean(providers.google)); })
      .catch((error) => console.error("Could not load Taskly sign-in options:", error));
    return () => { active = false; };
  }, []);

  async function signInWithGoogle() {
    setErrorMessage("");
    setSuccessMessage("");
    setSubmitting(true);
    try {
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: new URL("/", window.location.origin).toString() },
      });
      if (error) throw error;
      // The browser now leaves for Google; keep the button disabled meanwhile.
    } catch (error) {
      console.error("Taskly Google sign-in failed:", error);
      setErrorMessage(authErrorMessage(error));
      setSubmitting(false);
    }
  }
  const canResetPassword = hasRecoverySession || (recoveryStatus === "pending" && Boolean(recoveryTokenHash));
  const recoveryProblem = recoveryLinkError
    || (recoveryStatus === "expired" || recoveryStatus === "invalid" ? recoveryStatus : "")
    || (canResetPassword ? "" : "missing");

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
    if (mode === "reset" && recoveryProblem) {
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
          options: {
            data: { name: name.trim() },
            emailRedirectTo: new URL("/", window.location.origin).toString(),
          },
        });
        if (error) throw error;

        // With email confirmation on, Supabase hides existing accounts by returning
        // a user with no identities instead of an error.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setErrorMessage("An account with this email already exists. Sign in, or use “Forgot password?” to set a new password.");
        } else if (!data.session) {
          setSuccessMessage("Account created. Check your email to confirm your address, then sign in.");
        }
      } else if (mode === "login") {
        const { error } = await client.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) throw error;
      } else if (mode === "magic") {
        const { error } = await client.auth.signInWithOtp({
          email: normalizedEmail,
          options: {
            shouldCreateUser: false,
            emailRedirectTo: new URL("/", window.location.origin).toString(),
          },
        });
        if (error) throw error;
        setSuccessMessage("Check your email and tap the sign-in link once. Open it on this device, and you'll be signed in straight away.");
      } else if (mode === "forgot") {
        const { error } = await client.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: new URL("/reset-password", window.location.origin).toString(),
        });
        if (error) throw error;
        setSuccessMessage("If an account exists for that email, you'll receive a password reset link shortly.");
      } else {
        if (!hasRecoverySession && recoveryTokenHash) {
          // Token-hash links are verified only now, on a real user action, so
          // email security scanners that pre-open links can't use up the token.
          const { error: verifyError } = await client.auth.verifyOtp({
            token_hash: recoveryTokenHash,
            type: "recovery",
          });
          if (verifyError) throw verifyError;
          onRecoveryVerified();
        }
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        setPassword("");
        setConfirmPassword("");
        setPasswordUpdated(true);
        setSuccessMessage("Your password has been updated. Return to login to continue.");
      }
    } catch (error) {
      console.error(`Taskly ${mode} failed:`, error);
      if (mode === "reset" && isRecoveryLinkError(error)) {
        setRecoveryLinkError(String(error?.code || "").toLowerCase() === "otp_expired" ? "expired" : "invalid");
      }
      setErrorMessage(authErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";
  const isMagic = mode === "magic";
  const isReset = mode === "reset";
  const isEmailOnly = isForgot || isMagic;
  const resetLinkUnavailable = isReset && !passwordUpdated && Boolean(recoveryProblem);
  const recoveryProblemMessage = recoveryProblem === "expired"
    ? "This reset link has expired or was already used. Reset links work only once and only for a limited time. Request a new reset email to continue."
    : recoveryProblem === "invalid"
      ? "This reset link is invalid. Make sure you opened the most recent email, then request a new one if needed."
      : "Open the password reset link from your email to choose a new password, or request a new reset email.";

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
              {isSignup ? "Make space for what matters." : isForgot ? "Forgot your password?" : isMagic ? "Sign in without a password." : isReset ? "Choose a new password." : "Welcome back."}
            </h1>
            <p>
              {isSignup
                ? "Create your account and bring your plans together."
                : isForgot
                  ? "Enter your email and we'll send you a secure reset link."
                  : isMagic
                    ? "Enter your email and we'll send you a link that signs you in instantly."
                  : isReset
                    ? "Choose a new password for your Taskly account."
                    : "Sign in to pick up right where you left off."}
            </p>
          </div>

          {resetLinkUnavailable ? (
            <div className="auth-form">
              <p className="auth-message auth-message-error" role="alert">
                {recoveryProblemMessage}
              </p>
              <button
                className="auth-submit"
                type="button"
                onClick={() => {
                  setRecoveryLinkError("");
                  changeMode("forgot");
                }}
              >
                Request a new reset email <ArrowRight size={17} />
              </button>
              <button className="auth-text-link" type="button" onClick={handleReturnToLogin}>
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

              {!isEmailOnly && (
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
                      : isMagic
                        ? "Email me a sign-in link"
                        : isReset
                          ? "Update password"
                          : "Sign in"}
                {!submitting && <ArrowRight size={17} />}
              </button>

              {mode === "login" && (
                <>
                  <div className="auth-divider">or</div>
                  {googleEnabled && (
                    <button className="auth-secondary" type="button" onClick={signInWithGoogle} disabled={submitting}>
                      <GoogleMark /> Continue with Google
                    </button>
                  )}
                  <button className="auth-secondary" type="button" onClick={() => changeMode("magic")} disabled={submitting}>
                    <Mail size={17} aria-hidden="true" /> Email me a sign-in link
                  </button>
                </>
              )}
            </form>
          )}

          {!passwordUpdated && !resetLinkUnavailable && (
            <p className="auth-switch">
              {isSignup
                ? "Already have an account?"
                : isMagic
                  ? "Prefer your password?"
                  : isForgot || isReset
                    ? "Remembered your password?"
                    : "New to Taskly?"}
              <button
                type="button"
                onClick={() => {
                  if (isReset) handleReturnToLogin();
                  else changeMode(isSignup || isEmailOnly ? "login" : "signup");
                }}
              >
                {isSignup || isEmailOnly || isReset ? "Return to login" : "Create an account"}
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

function GoogleMark() {
  return (
    <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export default AuthGate;
