/* ============================================================
   Auth module: login form, session check, logout
   Exposes:
     window.Auth.init()
     window.Auth.requireSession()
     window.Auth.logout()
   ============================================================ */
(function () {
  const loginScreen = document.getElementById("login-screen");
  const dashboard   = document.getElementById("dashboard");
  const loginForm   = document.getElementById("login-form");
  const loginError  = document.getElementById("login-error");
  const loginButton = document.getElementById("login-button");
  const logoutBtn   = document.getElementById("logout-button");

  function showLogin() {
    loginScreen.style.display = "flex";
    dashboard.style.display = "none";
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

    const username = document.getElementById("login-username").value.trim();
    const password = document.getElementById("login-password").value;

    if (!username || !password) {
      setError("Please enter both username and password.");
      return;
    }

    loginButton.disabled = true;
    loginButton.textContent = "Logging in…";

    // Supabase Auth uses email; we accept "username" as email.
    const { data, error } = await window.sb.auth.signInWithPassword({
      email: username,
      password,
    });

    loginButton.disabled = false;
    loginButton.textContent = "Log In";

    if (error) {
      setError(error.message);
      return;
    }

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
    // Delegate to app.js once the dashboard is visible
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

    // React to session changes (login, logout, token refresh)
    window.sb.auth.onAuthStateChange(async (_event, session) => {
      if (session) {
        // Avoid double-running App.onLogin on initial load; requireSession handles first boot.
        // Only trigger when the dashboard is currently hidden.
        if (dashboard.style.display === "none") {
          await onSessionActive(session);
        }
      } else {
        showLogin();
      }
    });

    // Initial boot check
    requireSession();
  }

  window.Auth = { init, requireSession, logout };
})();
