/* ============================================================
   Auth module: password-only login for the single admin user.

   ⚠️  Set ADMIN_EMAIL to the email you used when creating the
       admin user in Supabase Dashboard → Authentication → Users.
   ============================================================ */
(function () {
  // ---- CONFIG -------------------------------------------------
  // The Supabase Auth email for the admin account. The login form
  // shows "admin" but this real email is what gets sent to Supabase.
  const ADMIN_EMAIL = "admin@yourdomain.com"; // <-- CHANGE THIS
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
    // Re-focus the password field for convenience
    document.getElementById("login-password")?.focus();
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

    const password = document.getElementById("login-password").value;
    if (!password) {
      setError("Please enter the admin password.");
      return;
    }

    loginButton.disabled = true;
    loginButton.textContent = "Logging in…";

    const { data, error } = await window.sb.auth.signInWithPassword({
      email: ADMIN_EMAIL,
      password,
    });

    loginButton.disabled = false;
    loginButton.textContent = "Log In";

    if (error) {
      // Friendly message for the most common failure
      if (error.message.toLowerCase().includes("invalid")) {
        setError("Incorrect password.");
      } else {
        setError(error.message);
      }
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
})();
