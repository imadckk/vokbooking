/* ============================================================
   Modal engine + Booking Modal + Day Modal + Confirm dialog
   Exposes window.Modals.{openBookingModal, openDayModal, confirm, close}
   ============================================================ */
(function () {
  const overlay = document.getElementById("modal-overlay");
  const container = document.getElementById("modal-container");

  // ---------- Class options ----------
  const CLASSES = [
    { value: "lorry",   label: "Lorry",   icon: "🚚" },
    { value: "besendi", label: "Besendi", icon: "🚛" },
    { value: "bas",     label: "Bas",     icon: "🚌" },
  ];
  const DEFAULT_CLASS = "lorry";

  function open(html) {
    container.innerHTML = html;
    overlay.classList.remove("is-hidden");
    document.body.style.overflow = "hidden";
    // Focus first input
    setTimeout(() => {
      container.querySelector("input, select, textarea, button")?.focus();
    }, 50);
  }

  function close() {
    overlay.classList.add("is-hidden");
    container.innerHTML = "";
    document.body.style.overflow = "";
  }

 function toast(message, type = "success") {
     const el = document.createElement("div");
     el.className = `app-toast app-toast-${type}`;
     el.textContent = message;
     document.body.appendChild(el);
     requestAnimationFrame(() => el.classList.add("is-visible"));
     setTimeout(() => {
       el.classList.remove("is-visible");
       setTimeout(() => el.remove(), 300);
     }, 2600);
   }

   // Prompt the user to add a missing record, then jump to the right page
function promptAddRecord({ kind, name, viewKey }) {
  const label = kind === "student" ? "Student" : "Tutor";
  return confirm({
    title: `No such ${kind} in database`,
    message: `"${escapeHtml(name)}" was not found in the ${label.toLowerCase()} records. Would you like to add it first?`,
    confirmText: `Go to ${label}s`,
  }).then((ok) => {
    if (ok) {
      close();
      window.Pages?.show?.(viewKey);
      requestAnimationFrame(() => {
        (kind === "student"
          ? window.Pages.openAddStudentForm
          : window.Pages.openAddTutorForm)?.();
      });
      // Pages.show() only toggles the view; open the add form once it renders.
      setTimeout(() => {
        document.getElementById(
          kind === "student" ? "add-student-btn" : "add-tutor-btn"
        )?.click();
      }, 120);
    }
    return ok;
  });
}

  // Close on backdrop click
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });
  // Close on Esc
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !overlay.classList.contains("is-hidden")) close();
  });

  // ---------- Generic confirm ----------
  function confirm({ title = "Are you sure?", message = "", confirmText = "Confirm", danger = false }) {
    return new Promise((resolve) => {
      open(`
        <div class="modal-header">
          <h3 class="modal-title">${title}</h3>
          <button class="modal-close" data-close>✕</button>
        </div>
        <div class="modal-body"><p style="margin:0;font-size:14px;color:var(--color-muted)">${message}</p></div>
        <div class="modal-footer">
          <button class="btn btn-ghost" data-cancel>Cancel</button>
          <button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-confirm>${confirmText}</button>
        </div>
      `);
      container.querySelector("[data-close]").onclick = () => { close(); resolve(false); };
      container.querySelector("[data-cancel]").onclick = () => { close(); resolve(false); };
      container.querySelector("[data-confirm]").onclick = () => { close(); resolve(true); };
    });
  }

    // ---------- Booking modal ----------
  /**
   * Options:
   *   mode: "create" | "edit"
   *   initial: { specific_date?, day_of_week?, start_time?, booking? }
   *   context: { tutors, students, existingBookings, weekStartISO }
   *   onSaved: () => void
   */
  async function openBookingModal(opts) {
    const { mode = "create", initial = {}, context, onSaved } = opts;
    const booking = initial.booking || null;

    const isEdit = mode === "edit" && booking;
    const selectedType = booking?.booking_type || "single";
    const specificDate = initial.specific_date || booking?.specific_date || "";
    const dayOfWeek = initial.day_of_week || booking?.day_of_week || 1;
    const startTime = initial.start_time || booking?.start_time?.slice(0, 5) || "08:00";
    const endTime = defaultEnd(startTime);
    const selectedClass = booking?.class || DEFAULT_CLASS;

    const days = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
    const dayOpts = days.map((d, i) =>
      `<option value="${i+1}" ${dayOfWeek === i+1 ? "selected" : ""}>${d}</option>`
    ).join("");

    open(`
      <div class="modal-header">
        <h3 class="modal-title">${isEdit ? "Edit Booking" : "New Booking"}</h3>
        <button class="modal-close" data-close>✕</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
           <label>Tutor</label>
           <input type="text" id="bm-tutor" placeholder="Search tutor…" />
           <input type="hidden" id="bm-tutor-id" />
         </div>
         <div class="form-group">
           <label>Student</label>
           <input type="text" id="bm-student" placeholder="Search student…" />
           <input type="hidden" id="bm-student-id" />
         </div>

        <div class="form-group">
          <label>Booking Type</label>
          <div class="radio-group">
            <label><input type="radio" name="bm-type" value="single" ${selectedType === "single" ? "checked" : ""}/> Single Date</label>
            <label><input type="radio" name="bm-type" value="recurring" ${selectedType === "recurring" ? "checked" : ""}/> Recurring Weekly</label>
          </div>
        </div>

        <div class="form-group" id="bm-single-wrap">
          <label>Date</label>
          <input type="date" id="bm-date" value="${specificDate}" />
        </div>

        <div class="form-group" id="bm-recurring-wrap">
          <label>Day of Week</label>
          <select id="bm-dow">${dayOpts}</select>
        </div>

        <div class="form-group">
          <label>Class</label>
          <div class="class-grid" id="bm-class-grid">
            ${CLASSES.map(c => `
              <label class="class-card ${c.value === selectedClass ? "selected" : ""}" data-class="${c.value}">
                <input type="radio" name="bm-class" value="${c.value}" ${c.value === selectedClass ? "checked" : ""} />
                <div class="class-card-icon">${c.icon}</div>
                <div class="class-card-label">${c.label}</div>
              </label>
            `).join("")}
          </div>
        </div>

      <div class="form-group">
          <label>Remark <span style="font-weight:400;color:var(--color-muted)">(optional)</span></label>
          <textarea id="bm-remark" rows="2" maxlength="500"
            placeholder="e.g.…">${escapeHtml(booking?.remark || "")}</textarea>
        </div>

        <div class="form-row">
          <div class="form-group">
           <label>Time Slot</label>
           <div class="slot-grid" id="bm-slot-grid">
             ${window.Data.TIME_SLOTS.map(slot => `
               <label class="slot-card ${slot.start === startTime ? "selected" : ""}" data-start="${slot.start}" data-end="${slot.end}">
                 <input type="radio" name="bm-slot" value="${slot.start}" ${slot.start === startTime ? "checked" : ""} />
                 <div class="slot-card-label">${slot.label}</div>
                 <div class="slot-card-time">${slot.sub}</div>
               </label>
             `).join("")}
           </div>
           <p class="field-hint" id="bm-slot-error" hidden></p>
         </div>
        </div>

        <p class="field-error" id="bm-error" hidden></p>
      </div>
      <div class="modal-footer">
        ${isEdit ? `<button class="btn btn-danger" data-delete>Delete</button>` : ""}
        <button class="btn btn-ghost" data-close>Cancel</button>
        <button class="btn btn-primary" data-save>${isEdit ? "Save" : "Create"}</button>
      </div>
    `);

    // ---- Local behaviors ----
    const $ = (sel) => container.querySelector(sel);
    const typeRadios = container.querySelectorAll('input[name="bm-type"]');
    const singleWrap = $("#bm-single-wrap");
    const recurringWrap = $("#bm-recurring-wrap");
    // ---- Autocomplete for tutor + student ----
       const tutorAC = window.Autocomplete.attach({
      input: container.querySelector("#bm-tutor"),
      hidden: container.querySelector("#bm-tutor-id"),
      items: context.tutors.map(t => ({
        id: t.id,
        label: t.name,
        sub: t.ic ? `IC: ${t.ic}` : "",
      })),
      placeholder: "Search tutor…",
    });
    const studentAC = window.Autocomplete.attach({
      input: container.querySelector("#bm-student"),
      hidden: container.querySelector("#bm-student-id"),
      placeholder: "Search student…",
      search: async (q) => {
        const page = await window.Data.fetchStudentsPage({ search: q, page: 0, pageSize: 50, activeOnly: true });
        return page.rows.map(s => ({
          id: s.id,
          label: s.name,
          sub: [s.ic ? `IC: ${s.ic}` : "", s.phone ? `📞 ${s.phone}` : ""].filter(Boolean).join("  ·  "),
        }));
      },
    });

     function getUnmatchedInput(ac) {
        const typed = ac.getInputValue();
        return typed && !ac.getValue() ? typed : null;
      }

    // ---- Slot availability ----
    function refreshSlotAvailability() {
      const tutorId = tutorAC.getValue();
      const studentId = studentAC.getValue();
      const type = container.querySelector('input[name="bm-type"]:checked').value;
      const dateISO = $("#bm-date").value;
      const dow = parseInt($("#bm-dow").value, 10);

      const cards = container.querySelectorAll(".slot-card");
      cards.forEach(card => {
        const start = card.dataset.start;
        const end = card.dataset.end;
        let conflict = null;

        if (tutorId && studentId) {
          conflict = window.Data.checkOverlap({
            tutorId,
            studentId,
            startTime: start,
            endTime: end,
            bookingType: type,
            specificDate: type === "single" ? dateISO : null,
            dayOfWeek: type === "recurring" ? dow : null,
            existingBookings: context.existingBookings,
            ignoreBookingId: isEdit ? booking.id : null,
          });
        }

        const radio = card.querySelector('input[type="radio"]');
        if (conflict) {
           card.classList.add("is-disabled");
           radio.disabled = true;
           card.title = conflict;  
         } else {
           card.classList.remove("is-disabled");
           radio.disabled = false;
           card.title = "";       
         }
      });

      // If the currently-selected slot just became disabled, pick another
      const selected = container.querySelector('input[name="bm-slot"]:checked');
      if (selected && selected.disabled) {
        selected.checked = false;
        const anyAvailable = container.querySelector('input[name="bm-slot"]:not(:disabled)');
        if (anyAvailable) anyAvailable.checked = true;
      }
    }

    // Re-run availability whenever inputs that affect conflicts change
    container.querySelector("#bm-tutor-id").addEventListener("change", refreshSlotAvailability);
    container.querySelector("#bm-student-id").addEventListener("change", refreshSlotAvailability);
    $("#bm-date").addEventListener("change", refreshSlotAvailability);
    $("#bm-dow").addEventListener("change", refreshSlotAvailability);

    // Prefill on edit
    if (booking) {
      if (booking.tutor_id)   tutorAC.setValue(booking.tutor_id, booking.tutors?.name || "");
      if (booking.student_id) studentAC.setValue(booking.student_id, booking.students?.name || "");
    } else if (context.prefillTutorId) {
      tutorAC.setValue(context.prefillTutorId, "");
    }

    // Initial availability check
    refreshSlotAvailability();

    function syncTypeUI() {
      const t = container.querySelector('input[name="bm-type"]:checked').value;
      singleWrap.style.display = t === "single" ? "" : "none";
      recurringWrap.style.display = t === "recurring" ? "" : "none";
    }
    typeRadios.forEach(r => r.addEventListener("change", () => {
      syncTypeUI();
      refreshSlotAvailability();
    }));
    syncTypeUI();

    // ---- Class card selection ----
    container.querySelectorAll('input[name="bm-class"]').forEach(radio => {
      radio.addEventListener("change", () => {
        container.querySelectorAll(".class-card").forEach(card => {
          card.classList.toggle(
            "selected",
            card.querySelector('input[name="bm-class"]').checked
          );
        });
      });
    });

    container.querySelectorAll("[data-close]").forEach(b => b.onclick = () => close());

    if (isEdit) {
      $("[data-delete]").onclick = async () => {
        const ok = await confirm({
          title: "Delete booking?",
          message: booking.booking_type === "recurring"
            ? "This will delete the entire recurring schedule."
            : "This booking will be permanently removed.",
          confirmText: "Delete",
          danger: true,
        });
        if (!ok) return;
        try {
          await window.Data.deleteBooking(booking.id);
          close();
          toast("Booking deleted");
          onSaved?.();
        } catch (err) {
          showError(err.message);
        }
      };
    }

    $("[data-save]").onclick = async () => {
      const tutorId = tutorAC.getValue();
      const studentId = studentAC.getValue();
       // ---- Unknown-record checks (student first, per requirement) ----
        const unknownStudent = getUnmatchedInput(studentAC);
        if (unknownStudent) {
          await promptAddRecord({ kind: "student", name: unknownStudent, viewKey: "students" });
          return;
        }
      
        const unknownTutor = getUnmatchedInput(tutorAC);
        if (unknownTutor) {
          await promptAddRecord({ kind: "tutor", name: unknownTutor, viewKey: "tutors" });
          return;
        }
        let studentRow = context.students.find(s => s.id === studentId);
         if (!studentRow) {
           const { data } = await window.sb
             .from("students")
             .select("id, name, phone")
             .eq("id", studentId)
             .single();
           studentRow = data;
         }
         let tutorRow = context.tutors.find(t => t.id === tutorId);
         if (!tutorRow) {
           const { data } = await window.sb
             .from("tutors")
             .select("id, name, phone")
             .eq("id", tutorId)
             .single();
           tutorRow = data;
         }
      const type = container.querySelector('input[name="bm-type"]:checked').value;
      const dateVal = $("#bm-date").value;
      const dowVal = parseInt($("#bm-dow").value, 10);
      const selectedSlotRadio = container.querySelector('input[name="bm-slot"]:checked');
      if (!selectedSlotRadio) return showError("Please choose a time slot.");
      const slotCard = selectedSlotRadio.closest(".slot-card");
      const start = slotCard.dataset.start;
      const end = slotCard.dataset.end;

      const selectedClassRadio = container.querySelector('input[name="bm-class"]:checked');
      if (!selectedClassRadio) return showError("Please choose a class.");
      const classVal = selectedClassRadio.value;
      const remarkVal = ($("#bm-remark").value || "").trim();

      // ---- Validation ----
      if (!tutorId || !studentId) return showError("Please choose tutor and student.");
      if (type === "single" && !dateVal) return showError("Please pick a date.");
      

      // Closed date check (single only)
      if (type === "single" && context.closedDates?.includes(dateVal)) {
        return showError("That date is closed. Choose another date.");
      }

      // Overlap pre-check
      const conflict = window.Data.checkOverlap({
        tutorId, studentId, startTime: start, endTime: end,
        bookingType: type,
        specificDate: type === "single" ? dateVal : null,
        dayOfWeek: type === "recurring" ? dowVal : null,
        existingBookings: context.existingBookings,
        ignoreBookingId: isEdit ? booking.id : null,
      });
      if (conflict) return showError(conflict);

      // ---- Confirmation before submit ----
      const when = type === "single"
        ? formatDateHuman(dateVal)
        : `${days[dowVal - 1]} (weekly)`;
      const summary = `${when} · ${start}–${end} · ${classVal.charAt(0).toUpperCase() + classVal.slice(1)}` +
        (remarkVal ? `<br><span style="color:var(--color-muted);font-size:12px">📝 ${escapeHtml(remarkVal)}</span>` : "");
      const ok = await confirm({
        title: isEdit ? "Save changes?" : "Create this booking?",
        message: summary,
        confirmText: isEdit ? "Save" : "Create",
      });
      if (!ok) return;

      // ---- Submit ----
      const payload = {
        tutor_id: tutorId,
        student_id: studentId,
        booking_type: type,
        class: classVal,
        remark: remarkVal || null,
        specific_date: type === "single" ? dateVal : null,
        day_of_week: type === "recurring" ? dowVal : null,
        start_time: start,
        end_time: end,
      };

      try {
        if (isEdit) {
          const { error } = await window.sb.from("bookings").update(payload).eq("id", booking.id);
          if (error) throw error;
          close();
          toast("Booking updated");
          onSaved?.();
        } else {
          const created = await window.Data.createBooking(payload);
          // Close the form, refresh the schedule, then show the WA panel
          close();
          onSaved?.();
          showWhatsAppPanel({
            booking: created,
            tutor: tutorRow   || { id: tutorId, name: "Tutor", phone: null },
            student: studentRow || { id: studentId, name: "Student", phone: null },
          });
        }
      } catch (err) {
        showError(err.message || "Failed to save booking.");
      }
    };

    function showError(msg) {
      const el = $("#bm-error");
      el.textContent = msg;
      el.hidden = false;
    }
  }

   // ---------- WhatsApp notification panel (after create) ----------
  function showWhatsAppPanel({ booking, tutor, student }) {
    const D = window.Data;

    const tutorMsg = D.bookingMessage({
      recipient: "tutor",
      otherParty: { studentName: student.name, tutorName: tutor.name },
      booking,
    });
    const studentMsg = D.bookingMessage({
      recipient: "student",
      otherParty: { studentName: student.name, tutorName: tutor.name },
      booking,
    });

    const tutorLink   = D.waLink(tutor.phone, tutorMsg);
    const studentLink = D.waLink(student.phone, studentMsg);

    const tutorBtn = tutorLink
      ? `<a class="btn btn-primary" href="${tutorLink}" target="_blank" rel="noopener">💬 WhatsApp Tutor</a>`
      : `<button class="btn btn-ghost" disabled title="Add a phone number to this tutor">💬 Tutor: no phone</button>`;

    const studentBtn = studentLink
      ? `<a class="btn btn-primary" href="${studentLink}" target="_blank" rel="noopener">💬 WhatsApp Student</a>`
      : `<button class="btn btn-ghost" disabled title="Add a phone number to this student">💬 Student: no phone</button>`;

    const dateStr = booking.specific_date
      ? D.bookingMessage
        ? formatDateHuman(booking.specific_date)
        : booking.specific_date
      : `${["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][booking.day_of_week - 1]} (weekly)`;

    open(`
      <div class="modal-header">
        <h3 class="modal-title">✅ Booking created</h3>
        <button class="modal-close" data-close>✕</button>
      </div>
      <div class="modal-body">
        <p style="margin:0 0 4px;font-size:13px;color:var(--color-muted)">${dateStr} · ${D.timeStr(booking.start_time)}–${D.timeStr(booking.end_time)}</p>
        <p style="margin:0 0 16px;font-size:14px;font-weight:600">${escapeHtml(tutor.name)} → ${escapeHtml(student.name)}</p>
        <p style="margin:0 0 12px;font-size:13px;color:var(--color-muted)">
          Send a WhatsApp confirmation to either party:
        </p>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${tutorBtn}
          ${studentBtn}
        </div>
        <p style="margin:16px 0 0;font-size:12px;color:var(--color-muted)">
          Opens WhatsApp with a pre-filled message. Add phone numbers in
          <strong>Tutors</strong> / <strong>Students</strong> if a button is disabled.
        </p>
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" data-close>Done</button>
      </div>
    `);

    container.querySelectorAll("[data-close]").forEach(b => b.onclick = () => close());
  }
  // ---------- Day modal (click a calendar date) ----------
  /**
   * Shows: closure status + all bookings on that date (single + recurring on that dow)
   * plus buttons to open a new booking prefilled with that date.
   */
async function openDayModal({ dateISO, context, onChanged }) {
    const isClosed = context.closedDates.includes(dateISO);
    const dow = window.Data.isoDow(dateISO);

    // ---- Past-date check (MYT wall-clock) ----
    const todayISO = (() => {
      const d = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kuala_Lumpur" }));
      const p = (n) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    })();
    const isPast = dateISO < todayISO;

    const dayBookings = context.existingBookings.filter(b => {
      if (b.booking_type === "single") return b.specific_date === dateISO;
      return b.day_of_week === dow;
    }).sort((a, b) => (a.start_time > b.start_time ? 1 : -1));

   const listHtml = dayBookings.length
      ? dayBookings.map(b => `
          <div class="booking-slot filled ${b.booking_type === "recurring" ? "recurring" : ""}">
            <div class="slot-time">${window.Data.timeStr(b.start_time)} – ${window.Data.timeStr(b.end_time)}</div>
            <div class="slot-sub">${escapeHtml(b.tutors?.name || "—")} → ${escapeHtml(b.students?.name || "—")}</div>
            <div class="slot-class">${escapeHtml(b.class || "lorry")}</div>
            ${b.remark ? `<div class="slot-remark">📝 ${escapeHtml(b.remark)}</div>` : ""}
          </div>
        `).join("")
      : `<p style="color:var(--color-muted);font-size:13px;margin:0">No bookings on this day.</p>`;

    // ---- Status banner ----
    let statusBanner;
    if (isClosed) {
      statusBanner = `
        <div style="padding:10px 12px;background:#fff5f5;border:1px solid #fecaca;border-radius:8px;font-size:13px;color:#b91c1c;">
          🚫 This date is closed${context.closedReason[dateISO] ? ` — ${escapeHtml(context.closedReason[dateISO])}` : ""}.
        </div>`;
    } else if (isPast) {
      statusBanner = `
        <div style="padding:10px 12px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;font-size:13px;color:#6b7280;">
          🕓 This date is in the past. Bookings are read-only.
        </div>`;
    } else {
      statusBanner = `
        <div style="padding:10px 12px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;font-size:13px;color:#166534;">
          ✅ Open for bookings.
        </div>`;
    }

    // ---- Footer buttons ----
    // Past dates: no Close/Reopen toggle (meaningless history), no New Booking.
    // Open (future) dates: both buttons.
    // Closed future dates: Reopen + disabled New Booking.
    let footerHtml;
    if (isPast) {
      footerHtml = `
        <button class="btn btn-ghost" data-close>Close</button>
      `;
    } else {
      footerHtml = `
        <button class="btn btn-ghost" data-toggle-close>${isClosed ? "Reopen Date" : "Close Date"}</button>
        <button class="btn btn-primary" data-new ${isClosed ? "disabled" : ""}>+ New Booking</button>
      `;
    }

    open(`
      <div class="modal-header">
        <h3 class="modal-title">${formatDateHuman(dateISO)}</h3>
        <button class="modal-close" data-close>✕</button>
      </div>
      <div class="modal-body">
        <div style="margin-bottom:16px;">
          ${statusBanner}
        </div>
        <h4 style="font-size:13px;margin:0 0 8px;color:var(--color-muted);text-transform:uppercase;letter-spacing:0.04em;">Bookings</h4>
        <div class="day-card-bookings">${listHtml}</div>
      </div>
      <div class="modal-footer">
        ${footerHtml}
      </div>
    `);

    container.querySelectorAll("[data-close]").forEach(b => b.onclick = () => close());

    // Close/Reopen toggle only exists for non-past dates
    const toggleBtn = container.querySelector("[data-toggle-close]");
    if (toggleBtn) {
      toggleBtn.onclick = async () => {
        try {
          if (isClosed) {
            await window.Data.reopenDate(dateISO);
          } else {
            const reason = prompt("Reason (optional):") || "";
            await window.Data.closeDate(dateISO, reason);
          }
          close();
          onChanged?.();
        } catch (err) {
          alert("Failed: " + err.message);
        }
      };
    }

    // "+ New Booking" only exists for non-past, non-closed dates
    const newBtn = container.querySelector("[data-new]");
    if (newBtn && !newBtn.disabled) {
      newBtn.addEventListener("click", () => {
        close();
        openBookingModal({
          mode: "create",
          initial: { specific_date: dateISO },
          context,
          onSaved: onChanged,
        });
      });
    }
  }

  // ---------- Helpers ----------
  function defaultEnd(start) { return addHours(start, 2); }
  function addHours(hhmm, n) {
    if (!hhmm) return "";
    const [h, m] = hhmm.split(":").map(Number);
    const total = h * 60 + m + n * 60;
    return `${String(Math.floor(total/60) % 24).padStart(2,"0")}:${String(total%60).padStart(2,"0")}`;
  }
  
  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }
  function escapeAttr(s) { return escapeHtml(s); }
  function formatDateHuman(iso) {
    const d = new Date(`${iso}T00:00:00`);
    return d.toLocaleDateString("en-GB", {
      weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
  }

  window.Modals = { openBookingModal, openDayModal, confirm, close, toast };
})();
