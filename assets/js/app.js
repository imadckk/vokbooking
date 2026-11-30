/* ============================================================
   App: ties data + calendar + weekly cards together.
   ============================================================ */
(function () {
  const state = {
    currentWeekStart: null,   // Monday (Date, MYT wall-clock)
    calendar: null,
    session: null,
    tutors: [],
    students: [],
    closedDates: [],
    closedReason: {},
    existingBookings: [],     // current week + all recurring
  };

  // ---------- MYT helpers ----------
  function nowMYT() {
    return new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kuala_Lumpur" }));
  }
  function startOfWeek(date) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    const diff = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - diff);
    return d;
  }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function toISO(d) { return window.Data.toISO(d); }
  function fmtShort(d) { return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
  function weekLabel(s) { return `${fmtShort(s)} – ${fmtShort(addDays(s, 6))}`; }

  // ---------- Data load ----------
  async function loadAll() {
    const [tutors, students, closedDates, existingBookings] = await Promise.all([
      window.Data.fetchTutors(),
      window.Data.fetchStudents(),
      window.Data.fetchClosedDates(),
      window.Data.fetchBookingsForWeek(toISO(state.currentWeekStart)),
    ]);
    state.tutors = tutors;
    state.students = students;
    state.closedDates = closedDates.map(c => c.closed_date);
    state.closedReason = Object.fromEntries(closedDates.map(c => [c.closed_date, c.reason || ""]));
    state.existingBookings = existingBookings;
    if (window.Debug) window.Debug.log(`[app] loaded ${existingBookings.length} bookings, ${tutors.length} tutors, ${students.length} students`, "info");
  }

  // ---------- Weekly card render ----------
  function renderWeeklyCards() {
    const container = document.getElementById("weekly-cards");
    if (!container) return;
    container.innerHTML = "";

    const DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];

    for (let i = 0; i < 7; i++) {
      const day = addDays(state.currentWeekStart, i);
      const iso = toISO(day);
      const isClosed = state.closedDates.includes(iso);
      const dow = window.Data.isoDow(iso);

      const dayBookings = state.existingBookings
        .filter(b => b.booking_type === "single" ? b.specific_date === iso : b.day_of_week === dow)
        .sort((a, b) => (a.start_time > b.start_time ? 1 : -1));

      const card = document.createElement("div");
      card.className = "day-card";
      card.innerHTML = `
        <div class="day-card-header">
          <strong>${DAYS[i]}</strong>
          <span class="muted">${iso}</span>
        </div>
        <div class="day-card-bookings"></div>
      `;
      const slotContainer = card.querySelector(".day-card-bookings");

      if (isClosed) {
        slotContainer.innerHTML = `<div class="booking-slot closed">🚫 Closed${state.closedReason[iso] ? ` — ${escapeHtml(state.closedReason[iso])}` : ""}</div>`;
      } else if (dayBookings.length === 0) {
        slotContainer.innerHTML = `<div class="booking-slot empty" data-new-slot>+ Click to add a booking</div>`;
        slotContainer.firstChild.addEventListener("click", () => openNewBookingForDate(iso));
      } else {
        dayBookings.forEach(b => {
          const slot = document.createElement("div");
          slot.className = "booking-slot filled" + (b.booking_type === "recurring" ? " recurring" : "");
          slot.innerHTML = `
            <div class="slot-time">${window.Data.timeStr(b.start_time)} – ${window.Data.timeStr(b.end_time)}</div>
            <div class="slot-main">${escapeHtml(b.subject)}</div>
            <div class="slot-sub">${escapeHtml(b.tutors?.name || "—")} → ${escapeHtml(b.students?.name || "—")}</div>
          `;
          slot.addEventListener("click", () => openEditBooking(b));
          slotContainer.appendChild(slot);
        });
        const addSlot = document.createElement("div");
        addSlot.className = "booking-slot empty";
        addSlot.textContent = "+ Add another booking";
        addSlot.addEventListener("click", () => openNewBookingForDate(iso));
        slotContainer.appendChild(addSlot);
      }

      container.appendChild(card);
    }
  }

  // ---------- Modal launchers ----------
  function modalContext() {
    return {
      tutors: state.tutors,
      students: state.students,
      existingBookings: state.existingBookings,
      closedDates: state.closedDates,
      closedReason: state.closedReason,
      weekStartISO: toISO(state.currentWeekStart),
    };
  }

  async function refresh() {
    try {
      await loadAll();
      renderWeeklyCards();
      updateWeekLabel();
    } catch (e) {
      if (window.Debug) window.Debug.log(`[app] refresh error: ${e.message}`, "err");
    }
  }

  function openNewBookingForDate(iso) {
    if (state.tutors.length === 0 || state.students.length === 0) {
      window.Modals.confirm({
        title: "Missing data",
        message: "Add at least one tutor and one student before creating a booking.",
        confirmText: "OK",
      });
      return;
    }
    window.Modals.openBookingModal({
      mode: "create",
      initial: { specific_date: iso },
      context: modalContext(),
      onSaved: refresh,
    });
  }

  function openEditBooking(b) {
    window.Modals.openBookingModal({
      mode: "edit",
      initial: { booking: b },
      context: modalContext(),
      onSaved: refresh,
    });
  }

  function openDayModal(iso) {
    window.Modals.openDayModal({
      dateISO: iso,
      context: modalContext(),
      onChanged: refresh,
    });
  }

  // ---------- Week nav / topbar ----------
  function updateWeekLabel() {
    const el = document.getElementById("week-label");
    if (el && state.currentWeekStart) el.textContent = weekLabel(state.currentWeekStart);
  }
  function goToWeek(offset) {
    state.currentWeekStart = addDays(state.currentWeekStart, offset * 7);
    refresh();
  }

  // ---------- Calendar ----------
  function initCalendar() {
    if (!window.VanillaCalendarPro) {
      if (window.Debug) window.Debug.log("[calendar] lib not loaded", "warn");
      return;
    }
    const container = document.querySelector("#calendar-container");
    if (!container) return;
    container.innerHTML = "";
    const { Calendar } = window.VanillaCalendarPro;
    state.calendar = new Calendar("#calendar-container", {
      selected: { dates: [toISO(nowMYT())] },
      settings: {
        iso8601: true,
        selection: { day: "single", month: false, year: false },
      },
      onClickDate(self) {
        const iso = self.context.selectedDates[0];
        if (iso) openDayModal(iso);
      },
    });
    state.calendar.init();
  }

  // ---------- Login hook ----------
  async function onLogin(session) {
    state.session = session;
    state.currentWeekStart = startOfWeek(nowMYT());
    updateWeekLabel();
    await refresh();
    requestAnimationFrame(initCalendar);
  }

  // ---------- Static handlers ----------
  function initStaticHandlers() {
    document.getElementById("prev-week")?.addEventListener("click", () => goToWeek(-1));
    document.getElementById("next-week")?.addEventListener("click", () => goToWeek(1));
    document.getElementById("new-booking-btn")?.addEventListener("click", () => {
      openNewBookingForDate(toISO(state.currentWeekStart));
    });
    document.getElementById("filter-select")?.addEventListener("change", (e) => {
      if (window.Debug) window.Debug.log(`[app] filter (stub): ${e.target.value}`, "dim");
    });
    document.querySelectorAll(".nav-item").forEach(el => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));
        el.classList.add("active");
        const title = document.getElementById("context-title");
        if (title) title.textContent = el.textContent.replace(/^[^\w]+/, "").trim();
      });
    });
  }

  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function boot() {
    initStaticHandlers();
  }

  window.App = { boot, onLogin, state, refresh };
  document.addEventListener("DOMContentLoaded", boot);
})();
