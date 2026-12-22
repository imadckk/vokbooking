/* ============================================================
   Pages: Tutors, Students, Closures
   Each renders a list and wires up its own add/edit/delete modals.
   Exposes window.Pages.{show, refreshTutors, refreshStudents, refreshClosures}
   ============================================================ */
(function () {
  const VIEW_IDS = {
    schedule: "view-schedule",
    tutors: "view-tutors",
    students: "view-students",
    closures: "view-closures",
    reports: "view-reports",
  };

  let currentView = "schedule";

  function show(viewKey) {
    if (!VIEW_IDS[viewKey]) viewKey = "schedule";
    currentView = viewKey;

    // Toggle .active on views
    Object.entries(VIEW_IDS).forEach(([key, id]) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.toggle("active", key === viewKey);
    });

    // Update title
    const titles = { schedule: "Schedule", tutors: "Tutors", students: "Students", closures: "Closures", reports: "Reports" };
    const titleEl = document.getElementById("context-title");
    if (titleEl) titleEl.textContent = titles[viewKey];

    // Show/hide top-bar schedule-specific controls
    const scheduleOnly = ["prev-week", "next-week", "week-label", "new-booking-btn", "filter-select"];
    scheduleOnly.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      const parent = el.closest(".week-nav") || el;
      parent.style.display = viewKey === "schedule" ? "" : "none";
    });

    // Refresh data for the page
    if (viewKey === "tutors") refreshTutors();
    if (viewKey === "students") refreshStudents();
    if (viewKey === "closures") refreshClosures();
    if (viewKey === "reports") refreshReports();

    // Lazy-init calendar the first time schedule becomes active
    if (viewKey === "schedule" && window.App?.state?.calendar == null) {
      // app.js may have already inited it; no-op if it did
    }
  }

  // ============================================================
  // TUTORS
  // ============================================================
  async function refreshTutors() {
    const root = document.getElementById("tutors-list");
    if (!root) return;
    root.innerHTML = `<div class="empty-state">Loading tutors…</div>`;
    try {
      const rows = await window.Data.fetchTutors({ activeOnly: false });
      if (!rows.length) {
        root.innerHTML = `<div class="empty-state">No tutors yet. Click <strong>+ Add Tutor</strong> to get started.</div>`;
        return;
      }
      root.innerHTML = rows.map(t => `
        <div class="entity-row ${t.is_active ? "" : "inactive"}">
          <div class="entity-main">
            <div class="entity-name">${escapeHtml(t.name)}</div>
            <div class="entity-meta">
              ${t.phone ? `📞 ${escapeHtml(t.phone)} · ` : ""}
              ${t.ic ? `ID: ${escapeHtml(t.ic)} · ` : ""}
              <span class="pill ${t.is_active ? "pill-active" : "pill-inactive"}">
                ${t.is_active ? "Active" : "Inactive"}
              </span>
            </div>
          </div>
          <div class="entity-actions">
            <button class="btn btn-ghost btn-icon-only" data-edit="${t.id}" title="Edit">✎</button>
            <button class="btn btn-ghost btn-icon-only" data-toggle="${t.id}" title="${t.is_active ? "Deactivate" : "Activate"}">
              ${t.is_active ? "⏸" : "▶"}
            </button>
            <button class="btn btn-ghost btn-icon-only" data-delete="${t.id}" title="Delete" style="color:var(--color-danger)">🗑</button>
          </div>
        </div>
      `).join("");

      // Wire up actions
      root.querySelectorAll("[data-edit]").forEach(b => {
        b.onclick = () => openTutorForm(rows.find(r => r.id === b.dataset.edit));
      });
      root.querySelectorAll("[data-toggle]").forEach(b => {
        b.onclick = () => toggleTutorActive(rows.find(r => r.id === b.dataset.toggle));
      });
      root.querySelectorAll("[data-delete]").forEach(b => {
        b.onclick = () => deleteTutor(rows.find(r => r.id === b.dataset.delete));
      });
    } catch (e) {
      root.innerHTML = `<div class="empty-state" style="color:var(--color-danger)">Error: ${escapeHtml(e.message)}</div>`;
    }
  }

 function openTutorForm(tutor = null) {
  const isEdit = !!tutor;

  const overlay = document.getElementById("modal-overlay");
  const container = document.getElementById("modal-container");
  container.innerHTML = `
    <div class="modal-header">
      <h3 class="modal-title">${isEdit ? "Edit Tutor" : "Add Tutor"}</h3>
      <button class="modal-close" data-close>✕</button>
    </div>
    <div class="modal-body">
      <div class="form-group">
        <label>Name *</label>
        <input type="text" id="tutor-name" value="${escapeAttr(tutor?.name || "")}" placeholder="Full name" />
      </div>
      <div class="form-group">
        <label>Phone (WhatsApp)</label>
        <input type="text" id="tutor-phone" value="${escapeAttr(tutor?.phone || "")}" placeholder="e.g. 0123456789" inputmode="tel" />
      </div>
      <div class="form-group">
        <label>IC / ID Number</label>
        <input type="text" id="tutor-ic" value="${escapeAttr(tutor?.ic || "")}" placeholder="Optional" />
      </div>
      <p class="field-error" id="tutor-error" hidden></p>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-primary" data-save>${isEdit ? "Save" : "Add"}</button>
    </div>
  `;
  overlay.classList.remove("is-hidden");
  document.body.style.overflow = "hidden";
  container.querySelectorAll("[data-close]").forEach(b => b.onclick = () => closeModal());
  container.querySelector("[data-save]").onclick = async () => {
    const name = container.querySelector("#tutor-name").value.trim();
    const phone = container.querySelector("#tutor-phone").value.trim();
    const ic = container.querySelector("#tutor-ic").value.trim();
    if (!name) return showFormError("tutor-error", "Name is required.");
    try {
      if (isEdit) {
        const { error } = await window.sb.from("tutors").update({ name, phone, ic }).eq("id", tutor.id);
        if (error) throw error;
      } else {
        const { error } = await window.sb.from("tutors").insert({ name, phone, ic, is_active: true });
        if (error) throw error;
      }
      closeModal();
      refreshTutors();
      if (window.App?.refresh) window.App.refresh();
    } catch (e) {
      showFormError("tutor-error", e.message);
    }
  };
}

  async function toggleTutorActive(tutor) {
    try {
      const { error } = await window.sb.from("tutors").update({ is_active: !tutor.is_active }).eq("id", tutor.id);
      if (error) throw error;
      refreshTutors();
      if (window.App?.refresh) window.App.refresh();
    } catch (e) {
      alert("Failed: " + e.message);
    }
  }

  async function deleteTutor(tutor) {
    const ok = await window.Modals.confirm({
      title: "Delete tutor?",
      message: `"${tutor.name}" will be permanently removed. If they have bookings, you'll need to delete or reassign those first.`,
      confirmText: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      const { error } = await window.sb.from("tutors").delete().eq("id", tutor.id);
      if (error) throw error;
      refreshTutors();
      if (window.App?.refresh) window.App.refresh();
    } catch (e) {
      alert("Failed to delete: " + e.message + "\n\nTip: deactivate instead if they have bookings.");
    }
  }

  // ============================================================
  // STUDENTS
  // ============================================================
  // ---- Students list state ----
  let studentListState = { search: "", page: 0, pageSize: 25, total: 0 };

  async function refreshStudents() {
    const root = document.getElementById("students-list");
    if (!root) return;

    // Render search + pager shell once
    if (!root.dataset.shell) {
      root.dataset.shell = "1";
      root.innerHTML = `
        <div class="list-toolbar">
          <input type="text" id="student-search" class="list-search"
                 placeholder="🔍 Search by name…" autocomplete="off" />
          <span class="list-count" id="student-count"></span>
        </div>
        <div id="students-rows"></div>
        <div class="list-pager" id="students-pager"></div>
      `;
      const searchEl = root.querySelector("#student-search");
      let debounce;
      searchEl.addEventListener("input", () => {
        clearTimeout(debounce);
        debounce = setTimeout(() => {
          studentListState.search = searchEl.value;
          studentListState.page = 0;
          loadStudentPage();
        }, 250);
      });
    }

    await loadStudentPage();
  }

  async function loadStudentPage() {
    const root = document.getElementById("students-list");
    const rowsEl = root.querySelector("#students-rows");
    const pagerEl = root.querySelector("#students-pager");
    const countEl = root.querySelector("#student-count");

    rowsEl.innerHTML = `<div class="empty-state">Loading…</div>`;

    let page;
    try {
      page = await window.Data.fetchStudentsPage({
        search: studentListState.search,
        page: studentListState.page,
        pageSize: studentListState.pageSize,
      });
    } catch (e) {
      rowsEl.innerHTML = `<div class="empty-state" style="color:var(--color-danger)">Error: ${escapeHtml(e.message)}</div>`;
      return;
    }

    studentListState.total = page.total;
    countEl.textContent = `${page.total} student${page.total === 1 ? "" : "s"}`;

    if (!page.rows.length) {
      rowsEl.innerHTML = studentListState.search
        ? `<div class="empty-state">No students match “${escapeHtml(studentListState.search)}”.</div>`
        : `<div class="empty-state">No students yet. Click <strong>+ Add Student</strong> to get started.</div>`;
      pagerEl.innerHTML = "";
      return;
    }

    // ONE aggregate query for the whole page
    let counts = {};
    try {
      counts = await window.Data.fetchLessonCounts(page.rows.map(s => s.id));
    } catch { /* non-fatal: badges just show 0 */ }

    rowsEl.innerHTML = page.rows.map(s => `
      <div class="entity-row ${s.is_active ? "" : "inactive"}">
        <div class="entity-main">
          <div class="entity-name">${escapeHtml(s.name)}</div>
          <div class="entity-meta">
            ${s.phone ? `📞 ${escapeHtml(s.phone)} · ` : ""}
            ${s.ic ? `ID: ${escapeHtml(s.ic)} · ` : ""}
            <span class="pill ${s.is_active ? "pill-active" : "pill-inactive"}">
              ${s.is_active ? "Active" : "Inactive"}
            </span>
            <span class="pill pill-lessons" title="Total lessons booked">
              🎓 ${counts[s.id] ?? 0} lessons
            </span>
          </div>
        </div>
        <div class="entity-actions">
          <button class="btn btn-ghost btn-icon-only" data-history="${s.id}" title="Lesson history">📋</button>
          <button class="btn btn-ghost btn-icon-only" data-edit="${s.id}" title="Edit">✎</button>
          <button class="btn btn-ghost btn-icon-only" data-toggle="${s.id}" title="${s.is_active ? "Deactivate" : "Activate"}">
            ${s.is_active ? "⏸" : "▶"}
          </button>
          <button class="btn btn-ghost btn-icon-only" data-delete="${s.id}" title="Delete" style="color:var(--color-danger)">🗑</button>
        </div>
      </div>
    `).join("");

    rowsEl.querySelectorAll("[data-history]").forEach(b => {
      b.onclick = () => openStudentHistory(page.rows.find(r => r.id === b.dataset.history));
    });
    rowsEl.querySelectorAll("[data-edit]").forEach(b => {
      b.onclick = () => openStudentForm(page.rows.find(r => r.id === b.dataset.edit));
    });
    rowsEl.querySelectorAll("[data-toggle]").forEach(b => {
      b.onclick = () => toggleStudentActive(page.rows.find(r => r.id === b.dataset.toggle));
    });
    rowsEl.querySelectorAll("[data-delete]").forEach(b => {
      b.onclick = () => deleteStudent(page.rows.find(r => r.id === b.dataset.delete));
    });

    // Pager
    const pages = Math.max(1, Math.ceil(page.total / page.pageSize));
    pagerEl.innerHTML = `
      <button class="btn btn-ghost" data-prev ${studentListState.page === 0 ? "disabled" : ""}>‹ Prev</button>
      <span class="pager-label">Page ${studentListState.page + 1} of ${pages}</span>
      <button class="btn btn-ghost" data-next ${!page.hasMore ? "disabled" : ""}>Next ›</button>
    `;
    pagerEl.querySelector("[data-prev]").onclick = () => {
      studentListState.page = Math.max(0, studentListState.page - 1);
      loadStudentPage();
    };
    pagerEl.querySelector("[data-next]").onclick = () => {
      studentListState.page++;
      loadStudentPage();
    };
  }
    async function openStudentHistory(student) {
    const overlay = document.getElementById("modal-overlay");
    const container = document.getElementById("modal-container");

    // Loading state
    container.innerHTML = `
      <div class="modal-header">
        <h3 class="modal-title">📋 ${escapeHtml(student.name)} — Lesson History</h3>
        <button class="modal-close" data-close>✕</button>
      </div>
      <div class="modal-body"><div class="empty-state">Loading history…</div></div>
    `;
    overlay.classList.remove("is-hidden");
    document.body.style.overflow = "hidden";
    container.querySelectorAll("[data-close]").forEach(b => b.onclick = () => closeModal());

    let rows;
    try {
      rows = await window.Data.fetchStudentHistory(student.id);
    } catch (e) {
      container.querySelector(".modal-body").innerHTML =
        `<div class="empty-state" style="color:var(--color-danger)">Error: ${escapeHtml(e.message)}</div>`;
      return;
    }

    const summary = window.Data.summarizeHistory(rows);

    // Group by month (single-date rows); recurring rows go in a separate section
    const singles = rows.filter(b => b.booking_type === "single" && b.specific_date);
    const recurring = rows.filter(b => b.booking_type === "recurring");

    const byMonth = {};
    singles.forEach(b => {
      const key = b.specific_date.slice(0, 7); // YYYY-MM
      (byMonth[key] ||= []).push(b);
    });
    const months = Object.keys(byMonth).sort().reverse();

    const monthLabel = (ym) => {
      const [y, m] = ym.split("-").map(Number);
      return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    };

    const rowHtml = (b) => `
      <div class="history-row">
        <div class="history-when">
          ${b.booking_type === "single"
            ? formatDateHuman(b.specific_date)
            : `${["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][b.day_of_week - 1]} (weekly)`}
        </div>
        <div class="history-time">${window.Data.timeStr(b.start_time)}–${window.Data.timeStr(b.end_time)}</div>
        <div class="history-tutor">${escapeHtml(b.tutors?.name || "—")}</div>
        <div class="history-class">${escapeHtml(b.class || "lorry")}</div>
        ${b.remark ? `<div class="history-remark">📝 ${escapeHtml(b.remark)}</div>` : ""}
      </div>
    `;

    const monthsHtml = months.length
      ? months.map(ym => `
          <div class="history-month">
            <div class="history-month-head">
              <strong>${monthLabel(ym)}</strong>
              <span class="muted">${byMonth[ym].length} lesson${byMonth[ym].length === 1 ? "" : "s"}</span>
            </div>
            ${byMonth[ym].map(rowHtml).join("")}
          </div>
        `).join("")
      : `<div class="empty-state">No dated lessons yet.</div>`;

    const recurringHtml = recurring.length
      ? `<div class="history-month">
           <div class="history-month-head">
             <strong>Recurring slots</strong>
             <span class="muted">${recurring.length} active</span>
           </div>
           ${recurring.map(rowHtml).join("")}
         </div>`
      : "";

    container.innerHTML = `
      <div class="modal-header">
        <h3 class="modal-title">📋 ${escapeHtml(student.name)} — Lesson History</h3>
        <button class="modal-close" data-close>✕</button>
      </div>
      <div class="modal-body">
        <div class="history-summary">
          <div class="history-stat">
            <div class="history-stat-num">${summary.total}</div>
            <div class="history-stat-label">Total lessons</div>
          </div>
          <div class="history-stat">
            <div class="history-stat-num">${summary.thisMonth}</div>
            <div class="history-stat-label">This month</div>
          </div>
          <div class="history-stat">
            <div class="history-stat-num">${summary.last30}</div>
            <div class="history-stat-label">Last 30 days</div>
          </div>
          <div class="history-stat">
            <div class="history-stat-num">${summary.byClass.lorry}</div>
            <div class="history-stat-label">🚚 Lorry</div>
          </div>
          <div class="history-stat">
            <div class="history-stat-num">${summary.byClass.besendi}</div>
            <div class="history-stat-label">🚛 Besendi</div>
          </div>
          <div class="history-stat">
            <div class="history-stat-num">${summary.byClass.bas}</div>
            <div class="history-stat-label">🚌 Bas</div>
          </div>
        </div>

        <div class="history-scroll">
          ${monthsHtml}
          ${recurringHtml}
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" data-export>⬇ Export CSV</button>
        <button class="btn btn-ghost" data-close>Close</button>
      </div>
    `;

    container.querySelectorAll("[data-close]").forEach(b => b.onclick = () => closeModal());

    container.querySelector("[data-export]").onclick = () => {
      const header = ["date_or_day", "start", "end", "tutor", "class", "type", "remark"];
      const lines = rows.map(b => [
        b.booking_type === "single"
          ? b.specific_date
          : `dow=${b.day_of_week} (weekly)`,
        window.Data.timeStr(b.start_time),
        window.Data.timeStr(b.end_time),
        b.tutors?.name || "",
        b.class || "",
        b.booking_type,
        (b.remark || "").replace(/[\r\n]+/g, " "),
      ]);
      const csv = [header, ...lines]
        .map(cols => cols.map(c => `"${String(c).replace(/"/g, '""')}"`).join(","))
        .join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lessons-${student.name.replace(/\s+/g, "_")}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    };
  }

  function openStudentForm(student = null) {
    const isEdit = !!student;
    const overlay = document.getElementById("modal-overlay");
    const container = document.getElementById("modal-container");
    container.innerHTML = `
      <div class="modal-header">
        <h3 class="modal-title">${isEdit ? "Edit Student" : "Add Student"}</h3>
        <button class="modal-close" data-close>✕</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label>Name *</label>
          <input type="text" id="student-name" value="${escapeAttr(student?.name || "")}" placeholder="Full name" />
        </div>
        <div class="form-group">
          <label>Phone</label>
          <input type="text" id="student-phone" value="${escapeAttr(student?.phone || "")}" placeholder="e.g. 0123456789" inputmode="tel" />
        </div>
        <div class="form-group">
          <label>IC / ID Number</label>
          <input type="text" id="student-ic" value="${escapeAttr(student?.ic || "")}" placeholder="Optional" />
        </div>
        <p class="field-error" id="student-error" hidden></p>
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" data-close>Cancel</button>
        <button class="btn btn-primary" data-save>${isEdit ? "Save" : "Add"}</button>
      </div>
    `;
    overlay.classList.remove("is-hidden");
    document.body.style.overflow = "hidden";
    container.querySelectorAll("[data-close]").forEach(b => b.onclick = () => closeModal());
    container.querySelector("[data-save]").onclick = async () => {
      const name = container.querySelector("#student-name").value.trim();
      const phone = container.querySelector("#student-phone").value.trim();
      const ic = container.querySelector("#student-ic").value.trim();
      if (!name) return showFormError("student-error", "Name is required.");
      try {
        if (isEdit) {
          const { error } = await window.sb.from("students").update({ name, phone, ic }).eq("id", student.id);
          if (error) throw error;
        } else {
          const { error } = await window.sb.from("students").insert({ name, phone, ic, is_active: true });
          if (error) throw error;
        }
        closeModal();
        refreshStudents();
        if (window.App?.refresh) window.App.refresh();
      } catch (e) {
        showFormError("student-error", e.message);
      }
    };
  }

  async function toggleStudentActive(student) {
    try {
      const { error } = await window.sb.from("students").update({ is_active: !student.is_active }).eq("id", student.id);
      if (error) throw error;
      refreshStudents();
      if (window.App?.refresh) window.App.refresh();
    } catch (e) {
      alert("Failed: " + e.message);
    }
  }

  async function deleteStudent(student) {
    const ok = await window.Modals.confirm({
      title: "Delete student?",
      message: `"${student.name}" will be permanently removed. If they have bookings, you'll need to delete those first.`,
      confirmText: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      const { error } = await window.sb.from("students").delete().eq("id", student.id);
      if (error) throw error;
      refreshStudents();
      if (window.App?.refresh) window.App.refresh();
    } catch (e) {
      alert("Failed to delete: " + e.message + "\n\nTip: deactivate instead if they have bookings.");
    }
  }

    // ============================================================
  // REPORTS
  // ============================================================
  let lastReportOccurrences = [];
  let lastReportMeta = null;

  async function refreshReports() {
    // Defaults: this month
    const fromEl = document.getElementById("report-from");
    const toEl = document.getElementById("report-to");
    if (!fromEl || !toEl) return;

    if (!fromEl.value || !toEl.value) {
      const today = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kuala_Lumpur" }));
      const y = today.getFullYear();
      const m = today.getMonth();
      const first = new Date(y, m, 1);
      const last = new Date(y, m + 1, 0);
      fromEl.value = window.Data.toISO(first);
      toEl.value = window.Data.toISO(last);
    }

    // Wire buttons once
    if (!fromEl.dataset.wired) {
      fromEl.dataset.wired = "1";
      document.getElementById("report-preview-btn")?.addEventListener("click", generateReport);
      document.getElementById("report-print-btn")?.addEventListener("click", printReport);
      document.getElementById("report-csv-btn")?.addEventListener("click", exportReportCSV);
    }

    // Auto-generate if we have no output yet
    const out = document.getElementById("report-output");
    if (out && !out.innerHTML.trim()) {
      await generateReport();
    }
  }

  async function generateReport() {
    const out = document.getElementById("report-output");
    if (!out) return;

    const fromISO = document.getElementById("report-from").value;
    const toISO   = document.getElementById("report-to").value;
    const groupBy = document.getElementById("report-type").value;

    if (!fromISO || !toISO) {
      out.innerHTML = `<div class="empty-state">Pick a date range first.</div>`;
      return;
    }
    if (fromISO > toISO) {
      out.innerHTML = `<div class="empty-state">“From” must be before “To”.</div>`;
      return;
    }

    out.innerHTML = `<div class="empty-state">Generating…</div>`;

    let rows, closedDates;
    try {
      [rows, closedDates] = await Promise.all([
        window.Data.fetchBookingsInRange(fromISO, toISO),
        window.Data.fetchClosedDates().then(cs => cs.map(c => c.closed_date)),
      ]);
    } catch (e) {
      out.innerHTML = `<div class="empty-state" style="color:var(--color-danger)">Error: ${escapeHtml(e.message)}</div>`;
      return;
    }

    const occurrences = window.Data.expandOccurrences(rows, fromISO, toISO, closedDates);
    const report = window.Data.buildReport(occurrences, groupBy);

    lastReportOccurrences = occurrences;
    lastReportMeta = { fromISO, toISO, groupBy, report };

    out.innerHTML = renderReportHtml(occurrences, report, { fromISO, toISO, groupBy });
  }

  function renderReportHtml(occurrences, report, meta) {
    const humanRange = `${formatDateHuman(meta.fromISO)} — ${formatDateHuman(meta.toISO)}`;
    const generatedAt = new Date().toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" });

    if (!occurrences.length) {
      return `
        <div class="report-sheet">
          <div class="report-head">
            <h2>Booking Report</h2>
            <p>${humanRange}</p>
          </div>
          <div class="empty-state">No bookings in this range.</div>
        </div>`;
    }

    const statTile = (num, label) => `
      <div class="history-stat">
        <div class="history-stat-num">${num}</div>
        <div class="history-stat-label">${label}</div>
      </div>`;

    const summaryHtml = `
      <div class="history-summary">
        ${statTile(report.total, "Total lessons")}
        ${statTile(report.byClass.lorry || 0, "🚚 Lorry")}
        ${statTile(report.byClass.besendi || 0, "🚛 Besendi")}
        ${statTile(report.byClass.bas || 0, "🚌 Bas")}
        ${statTile(Object.keys(report.byTutor).length, "Tutors")}
        ${statTile(Object.keys(report.byStudent).length, "Students")}
      </div>`;

    const rowHtml = (o) => `
      <tr>
        <td>${formatDateShort(o.date)}</td>
        <td>${o.start_time}–${o.end_time}</td>
        <td>${escapeHtml(o.tutor_name)}</td>
        <td>${escapeHtml(o.student_name)}</td>
        <td>${escapeHtml(o.class)}</td>
        <td>${o.remark ? escapeHtml(o.remark) : ""}</td>
      </tr>`;

    const groupsHtml = report.groupKeys.map(k => {
      const items = report.groups[k];
      const label = meta.groupBy === "all" ? "All bookings" : k;
      return `
        <div class="report-group">
          <div class="report-group-head">
            <strong>${escapeHtml(label)}</strong>
            <span class="muted">${items.length} lesson${items.length === 1 ? "" : "s"}</span>
          </div>
          <table class="report-table">
            <thead>
              <tr>
                <th>Date</th><th>Time</th><th>Tutor</th><th>Student</th><th>Class</th><th>Remark</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(rowHtml).join("")}
            </tbody>
          </table>
        </div>`;
    }).join("");

    return `
      <div class="report-sheet">
        <div class="report-head">
          <h2>Booking Report</h2>
          <p>${humanRange}</p>
          <p class="muted">Generated ${generatedAt} · grouped by ${meta.groupBy === "all" ? "all" : meta.groupBy}</p>
        </div>

        ${summaryHtml}
        ${groupsHtml}

        <div class="report-foot">
          <span>Total lessons: ${report.total}</span>
          <span>Booking Admin</span>
        </div>
      </div>`;
  }

  function printReport() {
    const out = document.getElementById("report-output");
    if (!out || !out.querySelector(".report-sheet")) {
      alert("Generate a report first.");
      return;
    }
    // The print stylesheet (see style.css) hides everything except .report-sheet
    document.body.classList.add("printing-report");
    setTimeout(() => {
      window.print();
      // Cleanup after the print dialog closes
      setTimeout(() => document.body.classList.remove("printing-report"), 300);
    }, 50);
  }

  function exportReportCSV() {
    if (!lastReportOccurrences.length) {
      alert("Generate a report first.");
      return;
    }
    const header = ["date", "start", "end", "tutor", "student", "class", "type", "remark"];
    const lines = lastReportOccurrences.map(o => [
      o.date, o.start_time, o.end_time,
      o.tutor_name, o.student_name, o.class, o.booking_type, o.remark,
    ]);
    const csv = [header, ...lines]
      .map(cols => cols.map(c => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bookings-${lastReportMeta.fromISO}_to_${lastReportMeta.toISO}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function formatDateShort(iso) {
    const d = new Date(`${iso}T00:00:00`);
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  }

  // ============================================================
  // CLOSURES
  // ============================================================
  async function refreshClosures() {
    const root = document.getElementById("closures-list");
    if (!root) return;
    root.innerHTML = `<div class="empty-state">Loading closed dates…</div>`;
    try {
      const rows = await window.Data.fetchClosedDates();
      rows.sort((a, b) => (a.closed_date < b.closed_date ? -1 : 1));
      if (!rows.length) {
        root.innerHTML = `<div class="empty-state">No closed dates. Click <strong>+ Close a Date</strong> to add one.</div>`;
        return;
      }
      root.innerHTML = rows.map(c => `
        <div class="entity-row">
          <div class="entity-main">
            <div class="entity-name">${formatDateHuman(c.closed_date)}</div>
            <div class="entity-meta">
              <span class="pill pill-closed">Closed</span>
              ${c.reason ? ` · ${escapeHtml(c.reason)}` : ""}
            </div>
          </div>
          <div class="entity-actions">
            <button class="btn btn-ghost btn-icon-only" data-reopen="${c.closed_date}" title="Reopen this date">▶</button>
            <button class="btn btn-ghost btn-icon-only" data-delete="${c.closed_date}" title="Remove" style="color:var(--color-danger)">🗑</button>
          </div>
        </div>
      `).join("");

      root.querySelectorAll("[data-reopen]").forEach(b => {
        b.onclick = () => reopenClosure(b.dataset.reopen);
      });
      root.querySelectorAll("[data-delete]").forEach(b => {
        b.onclick = () => deleteClosure(b.dataset.delete);
      });
    } catch (e) {
      root.innerHTML = `<div class="empty-state" style="color:var(--color-danger)">Error: ${escapeHtml(e.message)}</div>`;
    }
  }

  function openClosureForm() {
    const overlay = document.getElementById("modal-overlay");
    const container = document.getElementById("modal-container");
    const today = window.Data.toISO(new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kuala_Lumpur" })));

    container.innerHTML = `
      <div class="modal-header">
        <h3 class="modal-title">Close a Date</h3>
        <button class="modal-close" data-close>✕</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label>Date *</label>
          <input type="date" id="closure-date" value="${today}" />
        </div>
        <div class="form-group">
          <label>Reason (optional)</label>
          <input type="text" id="closure-reason" placeholder="e.g. Public holiday" />
        </div>
        <p class="field-error" id="closure-error" hidden></p>
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" data-close>Cancel</button>
        <button class="btn btn-primary" data-save>Close Date</button>
      </div>
    `;
    overlay.classList.remove("is-hidden");
    document.body.style.overflow = "hidden";
    container.querySelectorAll("[data-close]").forEach(b => b.onclick = () => closeModal());
    container.querySelector("[data-save]").onclick = async () => {
      const date = container.querySelector("#closure-date").value;
      const reason = container.querySelector("#closure-reason").value.trim();
      if (!date) return showFormError("closure-error", "Date is required.");
      try {
        await window.Data.closeDate(date, reason);
        closeModal();
        refreshClosures();
        if (window.App?.refresh) window.App.refresh();
      } catch (e) {
        showFormError("closure-error", e.message);
      }
    };
  }

  async function reopenClosure(iso) {
    try {
      await window.Data.reopenDate(iso);
      refreshClosures();
      if (window.App?.refresh) window.App.refresh();
    } catch (e) {
      alert("Failed to reopen: " + e.message);
    }
  }

  async function deleteClosure(iso) {
    const ok = await window.Modals.confirm({
      title: "Remove closure?",
      message: `${formatDateHuman(iso)} will become bookable again.`,
      confirmText: "Remove",
      danger: true,
    });
    if (!ok) return;
    reopenClosure(iso);
  }

  // ============================================================
  // Shared helpers
  // ============================================================
  function closeModal() {
    const overlay = document.getElementById("modal-overlay");
    overlay.classList.add("is-hidden");
    document.getElementById("modal-container").innerHTML = "";
    document.body.style.overflow = "";
  }

  function showFormError(id, msg) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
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
      weekday: "short", day: "numeric", month: "short", year: "numeric"
    });
  }

  // ============================================================
  // Wire up static buttons + boot
  // ============================================================
    function init() {
    // Add buttons
    document.getElementById("add-tutor-btn")?.addEventListener("click", () => openTutorForm(null));
    document.getElementById("add-student-btn")?.addEventListener("click", () => openStudentForm(null));
    document.getElementById("add-closure-btn")?.addEventListener("click", openClosureForm);

    // Mobile hamburger
   const menuBtn    = document.getElementById("mobile-menu-btn");
   const drawer     = document.getElementById("mobile-drawer");
   const backdrop   = document.getElementById("mobile-drawer-backdrop");
   const drawerClose = document.getElementById("mobile-drawer-close");
   
   function openDrawer() {
     drawer?.classList.add("is-open");
     backdrop?.classList.add("is-open");
     menuBtn?.setAttribute("aria-expanded", "true");
     document.body.style.overflow = "hidden";
   }
   function closeDrawer() {
     drawer?.classList.remove("is-open");
     backdrop?.classList.remove("is-open");
     menuBtn?.setAttribute("aria-expanded", "false");
     document.body.style.overflow = "";
   }

       // ---- Global student quick-jump ----
    (function initQuickJump() {
      const input = document.getElementById("quick-jump-input");
      const list  = document.getElementById("quick-jump-list");
      if (!input || !list) return;

      let timer, activeIdx = -1, results = [];

      async function runSearch(q) {
        if (!q.trim()) { list.classList.add("is-hidden"); return; }
        try {
          const page = await window.Data.fetchStudentsPage({ search: q, page: 0, pageSize: 8 });
          results = page.rows;
          activeIdx = results.length ? 0 : -1;
          render();
        } catch {
          list.classList.add("is-hidden");
        }
      }

      function render() {
        if (!results.length) {
          list.innerHTML = `<div class="ac-item" style="color:var(--color-muted);cursor:default">No matches</div>`;
          list.classList.remove("is-hidden");
          return;
        }
        list.innerHTML = results.map((s, i) => `
          <div class="ac-item ${i === activeIdx ? "active" : ""}" data-idx="${i}">
            <div class="ac-label">${escapeHtml(s.name)}</div>
            ${s.phone || s.ic ? `<div class="ac-sub">${escapeHtml([s.phone, s.ic].filter(Boolean).join(" · "))}</div>` : ""}
          </div>
        `).join("");
        list.classList.remove("is-hidden");
      }

      function pick(idx) {
        const s = results[idx];
        if (!s) return;
        list.classList.add("is-hidden");
        input.value = "";
        results = [];
        show("students");
        // Open history directly
        requestAnimationFrame(() => openStudentHistory(s));
      }

      input.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(() => runSearch(input.value), 200);
      });

      input.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          activeIdx = Math.min(activeIdx + 1, results.length - 1);
          render();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          activeIdx = Math.max(activeIdx - 1, 0);
          render();
        } else if (e.key === "Enter") {
          if (activeIdx >= 0) { e.preventDefault(); pick(activeIdx); }
        } else if (e.key === "Escape") {
          list.classList.add("is-hidden");
          input.blur();
        }
      });

      list.addEventListener("mousedown", (e) => {
        const el = e.target.closest(".ac-item[data-idx]");
        if (!el) return;
        e.preventDefault();
        pick(parseInt(el.dataset.idx, 10));
      });

      document.addEventListener("mousedown", (e) => {
        if (!e.target.closest("#quick-jump")) list.classList.add("is-hidden");
      });
    })();
   
   menuBtn?.addEventListener("click", openDrawer);
   drawerClose?.addEventListener("click", closeDrawer);
   backdrop?.addEventListener("click", closeDrawer);
   
   // Mobile logout button in drawer
   document.getElementById("mobile-logout-button")?.addEventListener("click", () => {
     closeDrawer();
     window.Auth?.logout?.();
   });

    // Sidebar nav — handles BOTH desktop sidebar and mobile drawer
   document.querySelectorAll(".nav-item").forEach(el => {
     el.addEventListener("click", (e) => {
       e.preventDefault();
       document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));
       el.classList.add("active");
       const viewKey = el.dataset.view;
       show(viewKey);
       // Also close the mobile drawer if open
       document.getElementById("mobile-drawer")?.classList.remove("is-open");
       document.getElementById("mobile-drawer-backdrop")?.classList.remove("is-open");
     });
   });

    // Start on schedule
    show("schedule");
  }

  window.Pages = { show, refreshTutors, refreshStudents, refreshClosures, init };
  if (document.readyState === "loading") {
     document.addEventListener("DOMContentLoaded", init);
   } else {
     init();
   }
})();
