/* ============================================================
   Auth module: password-only login for the single admin user.

   ⚠️  Set ADMIN_EMAIL to the email you used when creating the
       admin user in Supabase Dashboard → Authentication → Users.
   ============================================================ */
(function () {
if (window.Debug) window.Debug.log("auth.js loaded", "dim");
  // ---- CONFIG -------------------------------------------------
  // The Supabase Auth email for the admin account. The login form
  // shows "admin" but this real email is what gets sent to Supabase.
  const ADMIN_EMAIL = "motoradc@gmail.com";
  // -------------------------------------------------------------

  const loginScreen = document.getElementById("login-screen");
  const dashboard   = document.getElementById("dashboard");
  const loginForm   = document.getElementById("login-form");
  const loginError  = document.getElementById("login-error");
  const loginButton = document.getElementById("login-button");
  const logoutBtn   = document.getElementById("logout-button");

  function showLogin() {
  loginScreen.style.display = "flex";
  dashboard.style.display = "none";
  document.getElementById("login-password")?.focus();
  // Ensure the mobile drawer is closed
  document.getElementById("mobile-drawer")?.classList.remove("is-open");
  document.getElementById("mobile-drawer-backdrop")?.classList.remove("is-open");
  document.body.style.overflow = "";
}

  function showDashboard() {
    loginScreen.style.display = "none";
    dashboard.style.display = "grid"; // dashboard uses CSS grid
  }

  function setError(msg) {
    if (!msg) {
      loginError.hidden = true;
      loginError.textContent = "";
      return;
    }
    loginError.hidden = false;
    loginError.textContent = msg;
  }

  async function handleLogin(e) {
  e.preventDefault();
  setError(null);
  if (window.Debug) window.Debug.log("🖱 Login button clicked", "info");

  const password = document.getElementById("login-password").value;
  if (!password) {
    setError("Please enter the admin password.");
    if (window.Debug) window.Debug.log("❌ Empty password", "err");
    return;
  }

  loginButton.disabled = true;
  loginButton.textContent = "Logging in…";
  if (window.Debug) window.Debug.log(`→ signInWithPassword(email=${ADMIN_EMAIL})`, "info");

  const { data, error } = await window.sb.auth.signInWithPassword({
    email: ADMIN_EMAIL,
    password,
  });

  loginButton.disabled = false;
  loginButton.textContent = "Log In";

  if (error) {
    if (window.Debug) window.Debug.log(`❌ Login error: ${error.message} (status ${error.status})`, "err");
    if (error.message.toLowerCase().includes("invalid")) {
      setError("Incorrect password.");
    } else {
      setError(error.message);
    }
    return;
  }

  if (window.Debug) window.Debug.log(`✅ Login OK: ${data.user.email}`, "ok");
  loginForm.reset();
  await onSessionActive(data.session);
}

  async function logout() {
    await window.sb.auth.signOut();
    showLogin();
  }

  async function onSessionActive(session) {
    if (!session) {
      showLogin();
      return;
    }
    showDashboard();
    if (window.App && typeof window.App.onLogin === "function") {
      await window.App.onLogin(session);
    }
  }

  async function requireSession() {
    const { data, error } = await window.sb.auth.getSession();
    if (error || !data.session) {
      showLogin();
      return null;
    }
    await onSessionActive(data.session);
    return data.session;
  }

  function init() {
    loginForm.addEventListener("submit", handleLogin);
    logoutBtn.addEventListener("click", logout);

    window.sb.auth.onAuthStateChange(async (_event, session) => {
      if (session) {
        if (dashboard.style.display === "none") {
          await onSessionActive(session);
        }
      } else {
        showLogin();
      }
    });

    requireSession();
  }

  window.Auth = { init, requireSession, logout };

  // ---- Boot -------------------------------------------------------
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
