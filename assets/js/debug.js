/* ============================================================
   Debug Console
   Toggle with the 🛠 button or Ctrl+`
   Logs connection status, auth events, and manual tests.
   ============================================================ */
(function () {
  const panel = document.getElementById("debug-console");
  const logEl = document.getElementById("debug-log");
  const toggleBtn = document.getElementById("debug-toggle");
  const closeBtn = document.getElementById("debug-close");

  // ---- Core logger ------------------------------------------------
  function log(message, level = "info") {
    const ts = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kuala_Lumpur" });
    const line = document.createElement("div");
    line.className = level;
    line.textContent = `[${ts}] ${message}`;
    logEl.appendChild(line);
    logEl.scrollTop = logEl.scrollHeight;
    // Also mirror to the browser DevTools console
    const fn = level === "err" ? console.error : level === "warn" ? console.warn : console.log;
    fn(`[debug] ${message}`);
  }

  function clear() { logEl.innerHTML = ""; }

  // ---- Visibility -------------------------------------------------
     function open()   { panel.classList.remove("is-hidden"); }
     function close()  { panel.classList.add("is-hidden");    }
     function toggle() {
       panel.classList.toggle("is-hidden");
       if (window.Debug) console.log("[debug] toggle ->", panel.classList.contains("is-hidden") ? "closed" : "open");
     }
   
     toggleBtn.addEventListener("click", toggle);
     closeBtn.addEventListener("click", (e) => {
       e.preventDefault();
       e.stopPropagation();
       close();
     });
   
     toggleBtn.addEventListener("click", toggle);
     closeBtn.addEventListener("click", close);
     document.addEventListener("keydown", (e) => {
       if (e.ctrlKey && e.key === "`") { e.preventDefault(); toggle(); }
     });

  // ---- Startup config check --------------------------------------
  function checkConfig() {
    log("=== BOOT DIAGNOSTICS ===", "info");

    if (typeof window.supabase === "undefined") {
      log("❌ Supabase SDK not loaded (window.supabase undefined).", "err");
      return false;
    }
    log("✅ Supabase SDK loaded", "ok");

    if (!window.sb) {
      log("❌ Supabase client (window.sb) not created. Check supabase-client.js", "err");
      return false;
    }
    log("✅ Supabase client created", "ok");

    const url = window.sb.supabaseUrl;
    const key = window.sb.supabaseKey;
    log(`Project URL: ${url}`, "dim");
    log(`Anon key: ${key ? key.slice(0, 12) + "…" + key.slice(-6) : "(missing)"}`, "dim");

    if (!url || url.includes("YOUR-PROJECT-REF")) {
      log("⚠️ SUPABASE_URL still has the placeholder. Replace it in assets/js/supabase-client.js", "warn");
      return false;
    }
    if (!key || key.includes("YOUR-ANON")) {
      log("⚠️ SUPABASE_ANON_KEY still has the placeholder.", "warn");
      return false;
    }
    return true;
  }

  // ---- Tests ------------------------------------------------------
  async function testConnection() {
    if (!window.sb) { log("❌ No client. Aborting.", "err"); return; }
    log("→ Testing DB connection (SELECT from tutors)…", "info");
    try {
      const { data, error } = await window.sb
        .from("tutors")
        .select("id")
        .limit(1);

      if (error) {
        log(`❌ DB error: ${error.message}`, "err");
        log(`   code: ${error.code} | hint: ${error.hint || "-"}`, "dim");
        if (error.message.includes("permission denied") || error.code === "42501") {
          log("   → This is an RLS issue. You are not authenticated, or RLS policies are wrong.", "warn");
        }
        if (error.message.includes("relation") && error.message.includes("does not exist")) {
          log("   → The `tutors` table doesn't exist. Run the SQL from step 1.", "warn");
        }
        return;
      }
      log(`✅ DB connection OK. tutors table reachable. Rows returned: ${data?.length ?? 0}`, "ok");
    } catch (e) {
      log(`❌ Fetch threw: ${e.message}`, "err");
      log("   → Likely wrong project URL, network block, or CORS.", "warn");
    }
  }

  async function testAuth() {
    if (!window.sb) { log("❌ No client. Aborting.", "err"); return; }
    log("→ Testing Auth (getSession)…", "info");
    try {
      const { data, error } = await window.sb.auth.getSession();
      if (error) {
        log(`❌ Auth error: ${error.message}`, "err");
        return;
      }
      if (!data.session) {
        log("ℹ️ No active session (user not logged in).", "warn");
      } else {
        log(`✅ Session active for ${data.session.user.email}`, "ok");
        log(`   Expires: ${new Date(data.session.expires_at * 1000).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" })}`, "dim");
      }
    } catch (e) {
      log(`❌ getSession threw: ${e.message}`, "err");
    }
  }

  async function showSession() {
    const { data } = await window.sb.auth.getSession();
    if (!data.session) { log("No session.", "warn"); return; }
    log("=== SESSION ===", "info");
    log(JSON.stringify({
      user_id: data.session.user.id,
      email: data.session.user.email,
      confirmed: !!data.session.user.confirmed_at,
      expires_at: data.session.expires_at,
    }, null, 2), "dim");
  }

  // ---- Manual login test (typed by you in the console) -----------
  async function testLogin(email, password) {
    log(`→ Testing signInWithPassword for ${email}…`, "info");
    const { data, error } = await window.sb.auth.signInWithPassword({ email, password });
    if (error) {
      log(`❌ Login failed: ${error.message}`, "err");
      log(`   status: ${error.status} | code: ${error.code || "-"}`, "dim");
      return;
    }
    log(`✅ Login OK. Session user: ${data.user.email}`, "ok");
  }

  // ---- Auth state events -----------------------------------------
  function hookAuthEvents() {
    if (!window.sb) return;
    window.sb.auth.onAuthStateChange((event, session) => {
      const who = session?.user?.email || "(none)";
      log(`🔔 auth event: ${event} | user: ${who}`, "info");
    });
  }

  // ---- Expose for manual use -------------------------------------
  window.Debug = { log, clear, testConnection, testAuth, showSession, testLogin, open, close, toggle };

  // ---- Wire up buttons -------------------------------------------
  document.getElementById("debug-test-connection").addEventListener("click", testConnection);
  document.getElementById("debug-test-auth").addEventListener("click", testAuth);
  document.getElementById("debug-show-session").addEventListener("click", showSession);
  document.getElementById("debug-clear").addEventListener("click", clear);

  // ---- Auto-run on load ------------------------------------------
  document.addEventListener("DOMContentLoaded", () => {
    const ok = checkConfig();
    if (ok) {
      log("Config looks valid. Running auto-tests…", "dim");
      testConnection();
      testAuth();
      hookAuthEvents();
    } else {
      log("Fix the config errors above, then click 'Test DB Connection'.", "warn");
    }
  });
})();
