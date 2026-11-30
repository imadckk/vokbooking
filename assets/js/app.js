/* ============================================================
   Main app module (dashboard skeleton)
   Handles:
     - Calendar init (Vanilla Calendar Pro)
     - Week navigation state
     - Placeholder weekly card rendering
     - Filter / New Booking / Nav hooks (stubs for next step)
   ============================================================ */
(function () {
  const state = {
    currentWeekStart: null, // Monday (Date in MYT context)
    calendar: null,
    session: null,
  };

  /* ---------- MYT helpers ---------- */

  // Returns a Date object representing "now" shifted so that its local
  // getFullYear/getMonth/getDate reflect Kuala Lumpur wall-clock date.
  function nowMYT() {
    return new Date(
      new Date().toLocaleString("en-US", { timeZone: "Asia/Kuala_Lumpur" })
    );
  }

  // Format a Date as YYYY-MM-DD (using its own local fields → MYT wall-clock)
  function toISODate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  // Get Monday of the week containing `date` (MYT wall-clock)
  function startOfWeek(date) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    const dow = d.getDay(); // 0=Sun..6=Sat
    const diff = (dow + 6) % 7; // Monday=0
    d.setDate(d.getDate() - diff);
    return d;
  }

  function addDays(d, n) {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
  }

  function fmtShort(d) {
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  function weekLabel(start) {
    const end = addDays(start, 6);
    return `${fmtShort(start)} – ${fmtShort(end)}`;
  }

  /* ---------- Weekly cards skeleton ---------- */

  function renderWeeklyCards() {
    const container = document.getElementById("weekly-cards");
    if (!container) return;
    container.innerHTML = "";

    const start = state.currentWeekStart;
    const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

    for (let i = 0; i < 7; i++) {
      const day = addDays(start, i);
      const dayCard = document.createElement("div");
      dayCard.className = "day-card";
      dayCard.innerHTML = `
        <div class="day-card-header">
          <strong>${DAYS[i]}</strong>
          <span class="muted">${toISODate(day)}</span>
        </div>
        <div class="day-card-empty muted">No bookings yet — data loading comes next.</div>
      `;
      container.appendChild(dayCard);
    }
  }

  /* ---------- Week navigation ---------- */

  function updateWeekLabel() {
    const label = document.getElementById("week-label");
    if (label && state.currentWeekStart) {
      label.textContent = weekLabel(state.currentWeekStart);
    }
  }

  function goToWeek(offset) {
    state.currentWeekStart = addDays(state.currentWeekStart, offset * 7);
    updateWeekLabel();
    renderWeeklyCards();
  }

  /* ---------- Calendar init ---------- */

  function initCalendar() {
    if (!window.VanillaCalendarPro) {
      console.warn("[calendar] VanillaCalendarPro not loaded yet.");
      return;
    }
    const { Calendar } = window.VanillaCalendarPro;
    state.calendar = new Calendar("#calendar-container", {
      // Use MYT date for "today" highlight
      selected: {
        dates: [toISODate(nowMYT())],
      },
      // Keep the widget simple for now
      settings: {
        iso8601: true,           // week starts Monday
        selection: {
          day: "single",
          month: false,
          year: false,
        },
      },
      onClickDate(self, event) {
        const dateStr = self.context.selectedDates[0];
        console.log("[calendar] clicked date:", dateStr);
        // TODO: open Day Modal (next step)
      },
    });
    state.calendar.init();
  }

  /* ---------- Public hooks ---------- */

  async function onLogin(session) {
    state.session = session;
    state.currentWeekStart = startOfWeek(nowMYT());
    updateWeekLabel();
    renderWeeklyCards();

    // Initialize calendar after dashboard is visible
    requestAnimationFrame(() => {
      initCalendar();
    });
  }

  function initStaticHandlers() {
    document.getElementById("prev-week")?.addEventListener("click", () => goToWeek(-1));
    document.getElementById("next-week")?.addEventListener("click", () => goToWeek(1));
    document.getElementById("new-booking-btn")?.addEventListener("click", () => {
      console.log("[stub] Open booking modal");
    });
    document.getElementById("filter-select")?.addEventListener("change", (e) => {
      console.log("[stub] Filter changed to:", e.target.value);
    });
    document.querySelectorAll(".nav-item").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        document.querySelectorAll(".nav-item").forEach((n) => n.classList.remove("active"));
        el.classList.add("active");
        const title = document.getElementById("context-title");
        if (title) title.textContent = el.textContent.replace(/^[^\w]+/, "").trim();
      });
    });
  }

  function boot() {
    initStaticHandlers();
  }

  window.App = { boot, onLogin, state };
  document.addEventListener("DOMContentLoaded", boot);
})();
