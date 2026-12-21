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
    const todayISO = toISO(nowMYT());   // ← NEW

    for (let i = 0; i < 7; i++) {
      const day = addDays(state.currentWeekStart, i);
      const iso = toISO(day);
      const isClosed = state.closedDates.includes(iso);
      const isPast = iso < todayISO;    // ← NEW (string compare works for YYYY-MM-DD)
      const dow = window.Data.isoDow(iso);

      const dayBookings = state.existingBookings
        .filter(b => b.booking_type === "single" ? b.specific_date === iso : b.day_of_week === dow)
        .sort((a, b) => (a.start_time > b.start_time ? 1 : -1));

      const card = document.createElement("div");
      card.className = "day-card" + (isPast ? " is-past" : "");   // ← NEW class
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
        if (isPast) {
          // Past + empty: no add prompt
          slotContainer.innerHTML = `<div class="booking-slot empty past">—</div>`;
        } else {
          slotContainer.innerHTML = `<div class="booking-slot empty" data-new-slot>+ Click to add a booking</div>`;
          slotContainer.firstChild.addEventListener("click", () => openNewBookingForDate(iso));
        }
      } else {
        dayBookings.forEach(b => {
           const slot = document.createElement("div");
           slot.className = "booking-slot filled" + (b.booking_type === "recurring" ? " recurring" : "");
         
           const tutorPhone = state.tutors.find(t => t.id === b.tutor_id)?.phone;
           const studentPhone = state.students.find(s => s.id === b.student_id)?.phone;
         
           // Build small WA links (stop propagation so clicking the icon doesn't open the edit modal)
           const waBtn = (phone, recipient) => {
             if (!phone) return "";
             const msg = window.Data.bookingMessage({
               recipient,
               otherParty: {
                 tutorName: b.tutors?.name || "Tutor",
                 studentName: b.students?.name || "Student",
               },
               booking: b,
             });
             const href = window.Data.waLink(phone, msg);
             return href
               ? `<a class="wa-mini" href="${href}" target="_blank" rel="noopener"
                      onclick="event.stopPropagation()" title="WhatsApp ${recipient}">💬 ${recipient === "tutor" ? "T" : "S"}</a>`
               : "";
           };
         
           slot.innerHTML = `
             <div class="slot-time">${window.Data.timeStr(b.start_time)} – ${window.Data.timeStr(b.end_time)}</div>
             <div class="slot-sub">${escapeHtml(b.tutors?.name || "—")} → ${escapeHtml(b.students?.name || "—")}</div>
             <div class="slot-class">${escapeHtml(b.class || "lorry")}</div>
             ${b.remark ? `<div class="slot-remark">📝 ${escapeHtml(b.remark)}</div>` : ""}
             <div class="slot-wa">${waBtn(tutorPhone, "tutor")}${waBtn(studentPhone, "student")}</div>
           `;
           slot.addEventListener("click", () => openEditBooking(b));
           slotContainer.appendChild(slot);
         });

        // Only show "add another" when not past
        if (!isPast) {
          const addSlot = document.createElement("div");
          addSlot.className = "booking-slot empty";
          addSlot.textContent = "+ Add another booking";
          addSlot.addEventListener("click", () => openNewBookingForDate(iso));
          slotContainer.appendChild(addSlot);
        }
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
    const todayISO = toISO(nowMYT());
    if (iso < todayISO) {
      window.Modals.confirm({
        title: "Past date",
        message: "You can't create a booking on a date that has already passed.",
        confirmText: "OK",
      });
      return;
    }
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

    const popupsConfig = {};
     state.closedDates.forEach(date => {
       popupsConfig[date] = { modifier: 'closed-date-highlight' };
     });
     
    state.calendar = new Calendar("#calendar-container", {
      selected: { dates: [toISO(nowMYT())] },
      disableDatesPast: true,
      popups: popupsConfig,   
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
  if (document.readyState === "loading") {
     document.addEventListener("DOMContentLoaded", boot);
   } else {
     boot();
   }
   })();
