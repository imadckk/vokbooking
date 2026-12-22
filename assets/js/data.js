/* ============================================================
   Data layer — wraps all Supabase reads/writes.
   All dates handled as 'YYYY-MM-DD', times as 'HH:MM'.
   ============================================================ */
(function () {
  const sb = () => window.sb;
  const TIME_SLOTS = [
     { start: "08:00", end: "10:00", label: "SESI 1",         sub: "8:00 – 10:00" },
     { start: "10:00", end: "12:00", label: "SESI 2",    sub: "10:00 – 12:00" },
     { start: "13:00", end: "15:00", label: "SESI 3", sub: "1:00 – 3:00" },
     { start: "15:00", end: "17:00", label: "SESI 4",  sub: "3:00 – 5:00" },
     { start: "17:00", end: "19:00", label: "SESI 5",         sub: "5:00 – 7:00" },
   ];

  // ---------- Helpers ----------
  function pad2(n) { return String(n).padStart(2, "0"); }
  function toISO(d) { return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`; }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

  // Epoch for a 'YYYY-MM-DD' at local (MYT wall-clock) midnight
  function dateKey(iso) { return new Date(`${iso}T00:00:00`).getTime(); }

  function timeStr(t) {
    // Postgres returns "08:00:00" → trim to "08:00"
    return (t || "").slice(0, 5);
  }

   // ---------- WhatsApp link helper ----------
   /**
    * Normalise a phone number to international digits-only format.
    * Malaysia assumed for local numbers starting with 0.
    * Returns null if the number is unusable.
    */
   function waNumber(raw) {
     if (!raw) return null;
     // strip everything except digits
     let digits = String(raw).replace(/\D/g, "");
     if (!digits) return null;
   
     // 0123456789 → 60123456789 (MY)
     if (digits.startsWith("0")) digits = "60" + digits.slice(1);
     // 60 already fine
     // 1234 (too short) → reject
     if (digits.length < 8) return null;
     return digits;
   }
   
   /**
    * Build a wa.me link with an optional prefilled message.
    * Returns null if the number can't be normalised.
    */
   function waLink(rawPhone, message = "") {
     const num = waNumber(rawPhone);
     if (!num) return null;
     const text = message ? `?text=${encodeURIComponent(message)}` : "";
     return `https://wa.me/${num}${text}`;
   }
   
   /**
    * Compose the booking confirmation message sent to a student or tutor.
    */
   function bookingMessage({ recipient, otherParty, booking }) {
        const dateStr = booking.specific_date
          ? formatDateHuman(booking.specific_date)
          : `${DAY_NAMES[booking.day_of_week - 1]} (weekly)`;
        const timeStrShort = `${timeStr(booking.start_time)}–${timeStr(booking.end_time)}`;
        const cls = (booking.class || "lorry");
        const clsLabel = cls.charAt(0).toUpperCase() + cls.slice(1);
        const remarkLine = booking.remark ? `\n📝 ${booking.remark}` : "";
      
        if (recipient === "student") {
          return `Hello ${otherParty.studentName}, your booking is confirmed:\n\n` +
            `📅 ${dateStr}\n` +
            `⏰ ${timeStrShort}\n` +
            `🚚 ${clsLabel}\n` +
            `👨‍🏫 Tutor: ${otherParty.tutorName}` +
            remarkLine +
            `\n\nSee you there!`;
        }
        return `Hello ${otherParty.tutorName}, a booking has been assigned to you:\n\n` +
          `📅 ${dateStr}\n` +
          `⏰ ${timeStrShort}\n` +
          `🚚 ${clsLabel}\n` +
          `🎓 Student: ${otherParty.studentName}` +
          remarkLine +
          `\n\nThank you!`;
      }
   
   const DAY_NAMES = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
   
   function formatDateHuman(iso) {
     const d = new Date(`${iso}T00:00:00`);
     return d.toLocaleDateString("en-GB", {
       weekday: "long", day: "numeric", month: "long", year: "numeric"
     });
   }

  // ---------- Reads ----------
  async function fetchTutors({ activeOnly = true } = {}) {
     let q = sb().from("tutors").select("id, name, ic, phone, is_active").order("name");
     if (activeOnly) q = q.eq("is_active", true);
     const { data, error } = await q;
     if (error) throw error;
     return data || [];
   }

  async function fetchStudents({ activeOnly = true } = {}) {
     let q = sb().from("students").select("id, name, ic, phone, is_active").order("name");
     if (activeOnly) q = q.eq("is_active", true);
     const { data, error } = await q;
     if (error) throw error;
     return data || [];
   }

 // ---------- Paginated / searchable student list ----------
/**
 * Fetch a page of students.
 *   search  — substring match on name (case-insensitive)
 *   page    — 0-based page index
 *   pageSize— rows per page (default 25)
 * Returns { rows, total, page, pageSize, hasMore }.
 */
async function fetchStudentsPage({ search = "", page = 0, pageSize = 25, activeOnly = false } = {}) {
  const from = page * pageSize;
  const to = from + pageSize - 1;

  let q = sb()
    .from("students")
    .select("id, name, ic, phone, is_active", { count: "exact" })
    .order("name")
    .range(from, to);

  if (activeOnly) q = q.eq("is_active", true);
  if (search.trim()) q = q.ilike("name", `%${search.trim()}%`);

  const { data, error, count } = await q;
  if (error) throw error;
  return {
    rows: data || [],
    total: count ?? 0,
    page,
    pageSize,
    hasMore: (count ?? 0) > to + 1,
  };
}

/**
 * Fetch lesson counts for a set of student ids in ONE query.
 * Returns a plain object: { [studentId]: count }.
 */
async function fetchLessonCounts(studentIds) {
  if (!studentIds.length) return {};
  const { data, error } = await sb()
    .from("student_lesson_counts")
    .select("student_id, lesson_count")
    .in("student_id", studentIds);
  if (error) throw error;
  return Object.fromEntries((data || []).map(r => [r.student_id, r.lesson_count]));
}

  async function fetchClosedDates() {
    const { data, error } = await sb().from("closed_dates").select("closed_date, reason");
    if (error) throw error;
    return data || [];
  }

  /**
   * Fetch all active bookings relevant to a week.
   * Returns single bookings whose specific_date is in [weekStart, weekStart+6]
   * plus all recurring bookings (we filter by day_of_week later).
   */
  async function fetchBookingsForWeek(weekStartISO) {
     const weekEnd = addDays(new Date(`${weekStartISO}T00:00:00`), 6);
     const weekEndISO = toISO(weekEnd);
   
     const { data, error } = await sb()
       .from("bookings")
       .select(`
         id, tutor_id, student_id, booking_type, class, remark,
         specific_date, day_of_week, start_time, end_time, is_cancelled,
         tutors: tutor_id ( id, name, phone ),
         students: student_id ( id, name, phone )
       `)
       .or(
         `and(booking_type.eq.single,specific_date.gte.${weekStartISO},specific_date.lte.${weekEndISO}),` +
         `booking_type.eq.recurring`
       )
       .eq("is_cancelled", false);
   
     if (error) throw error;
     return data || [];
   }

  // ---------- Overlap pre-check (mirrors DB trigger) ----------
  /**
   * Given a prospective booking and the current week's loaded bookings + all
   * recurring bookings, returns null if OK, or a string explaining conflict.
   *
   * Note: This is a *pre-check* to give a friendly message. The DB trigger is
   * still authoritative (handles bookings outside this week).
   */
  function checkOverlap({
    tutorId, studentId, startTime, endTime,
    bookingType, specificDate, dayOfWeek,
    existingBookings, ignoreBookingId = null,
  }) {
    const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && aEnd > bStart;

    for (const b of existingBookings) {
      if (b.id === ignoreBookingId) continue;
      if (b.is_cancelled) continue;
      if (!overlaps(startTime, endTime, timeStr(b.start_time), timeStr(b.end_time))) continue;
      if (b.tutor_id !== tutorId && b.student_id !== studentId) continue;

      // Determine if the candidate booking could fall on the same day
      const sameDay =
        (bookingType === "single" && b.booking_type === "single" && b.specific_date === specificDate) ||
        (bookingType === "recurring" && b.booking_type === "recurring" && b.day_of_week === dayOfWeek) ||
        (bookingType === "single" && b.booking_type === "recurring" &&
          b.day_of_week === isoDow(specificDate)) ||
        (bookingType === "recurring" && b.booking_type === "single" &&
          isoDow(b.specific_date) === dayOfWeek);

      if (!sameDay) continue;

      const who =
        b.tutor_id === tutorId ? "Tutor" :
        b.student_id === studentId ? "Student" : "Tutor/Student";
      return `${who} is already booked ${timeStr(b.start_time)}–${timeStr(b.end_time)} on that day.`;
    }
    return null;
  }

  function isoDow(iso) {
    // ISO day of week: Mon=1 ... Sun=7
    const d = new Date(`${iso}T00:00:00`);
    const jsDow = d.getDay(); // Sun=0
    return jsDow === 0 ? 7 : jsDow;
  }

  // ---------- Writes ----------
  async function createBooking(payload) {
    const { data, error } = await sb()
      .from("bookings")
      .insert(payload)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async function deleteBooking(id) {
    const { error } = await sb().from("bookings").delete().eq("id", id);
    if (error) throw error;
  }

  /**
   * "Cancel just this week" for a recurring booking:
   * We model it by inserting a single-record cancellation marker is NOT possible
   * with a single is_cancelled flag on the recurring record. Instead, for the MVP,
   * we take the pragmatic approach: insert a "shadow" single booking with
   * is_cancelled=true that the weekly renderer respects.
   *
   * Simpler alternative used here: hide the instance client-side for the current
   * week only (ephemeral). For persistence we recommend adding a
   * `booking_exceptions` table later.
   *
   * For now: we log a warning and fall back to a week-only client-side skip.
   * The blueprint's `is_cancelled` on the recurring record cancels ALL weeks.
   */
  async function cancelWholeRecurring(id) {
    const { error } = await sb()
      .from("bookings")
      .update({ is_cancelled: true })
      .eq("id", id);
    if (error) throw error;
  }

  async function closeDate(iso, reason) {
    const { error } = await sb()
      .from("closed_dates")
      .upsert({ closed_date: iso, reason: reason || null }, { onConflict: "closed_date" });
    if (error) throw error;
  }

  async function reopenDate(iso) {
    const { error } = await sb().from("closed_dates").delete().eq("closed_date", iso);
    if (error) throw error;
  }

   // ---------- Student history ----------
/**
 * Fetch every non-cancelled booking for one student, newest first.
 * Returns rows with tutor name and derived ISO date (recurring rows get
 * a synthetic date only for sorting — the real date is day_of_week).
 */
async function fetchStudentHistory(studentId) {
  const { data, error } = await sb()
    .from("bookings")
    .select(`
      id, booking_type, class, remark,
      specific_date, day_of_week, start_time, end_time, is_cancelled,
      tutors: tutor_id ( id, name ),
      students: student_id ( id, name )
    `)
    .eq("student_id", studentId)
    .eq("is_cancelled", false)
    .order("specific_date", { ascending: false, nullsFirst: false })
    .order("start_time", { ascending: false });

  if (error) throw error;
  return data || [];
}

/**
 * Count a student's lessons.
 * Returns { total, thisMonth, last30, byClass: { lorry, besendi, bas } }.
 * "This month" / "last 30 days" only count single-date bookings that fall in
 * the window — recurring rows are counted in `total` but not in date windows
 * because they don't have a concrete date.
 */
function summarizeHistory(rows) {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kuala_Lumpur" }));
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const monthPrefix = `${y}-${m}`;
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - 30);
  const cutoffISO = toISO(cutoff);

  const byClass = { lorry: 0, besendi: 0, bas: 0 };
  let thisMonth = 0;
  let last30 = 0;

  for (const b of rows) {
    const cls = b.class || "lorry";
    if (byClass[cls] != null) byClass[cls]++;

    if (b.booking_type === "single" && b.specific_date) {
      if (b.specific_date.startsWith(monthPrefix)) thisMonth++;
      if (b.specific_date >= cutoffISO) last30++;
    }
  }

  return { total: rows.length, thisMonth, last30, byClass };
}

   // ---------- Date-range report ----------
/**
 * Fetch every non-cancelled booking that occurs in [fromISO, toISO] inclusive.
 * Includes:
 *   - single bookings whose specific_date is in range
 *   - recurring bookings (we can't expand them server-side, so fetch all active
 *     recurring rows and expand per-day-of-week in the report builder)
 */
async function fetchBookingsInRange(fromISO, toISO) {
  const { data, error } = await sb()
    .from("bookings")
    .select(`
      id, tutor_id, student_id, booking_type, class, remark,
      specific_date, day_of_week, start_time, end_time, is_cancelled,
      tutors: tutor_id ( id, name ),
      students: student_id ( id, name )
    `)
    .or(
      `and(booking_type.eq.single,specific_date.gte.${fromISO},specific_date.lte.${toISO}),` +
      `booking_type.eq.recurring`
    )
    .eq("is_cancelled", false)
    .order("start_time");

  if (error) throw error;
  return data || [];
}

/**
 * Expand raw rows into a flat list of "occurrences" — one per actual lesson
 * within [fromISO, toISO]. Recurring bookings are expanded for every matching
 * day of week in the range, skipping closed dates.
 *
 * Returns [{ date, dow, start_time, end_time, class, remark,
 *            tutor_id, tutor_name, student_id, student_name, booking_type }]
 * sorted by date then start_time.
 */
function expandOccurrences(rows, fromISO, toISOStr, closedDates = []) {
  const closed = new Set(closedDates);
  const out = [];

  // Single bookings
  for (const b of rows) {
    if (b.booking_type === "single" && b.specific_date) {
      if (b.specific_date >= fromISO && b.specific_date <= toISOStr && !closed.has(b.specific_date)) {
        out.push({
          date: b.specific_date,
          dow: isoDow(b.specific_date),
          start_time: timeStr(b.start_time),
          end_time: timeStr(b.end_time),
          class: b.class || "lorry",
          remark: b.remark || "",
          tutor_id: b.tutor_id,
          tutor_name: b.tutors?.name || "—",
          student_id: b.student_id,
          student_name: b.students?.name || "—",
          booking_type: "single",
        });
      }
    }
  }

  // Recurring: walk each day in range, emit when dow matches
  const recurring = rows.filter(b => b.booking_type === "recurring");
  const start = new Date(`${fromISO}T00:00:00`);
  const end = new Date(`${toISOStr}T00:00:00`);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const iso = toISO(d);
    if (closed.has(iso)) continue;
    const dow = isoDow(iso);
    for (const b of recurring) {
      if (b.day_of_week !== dow) continue;
      out.push({
        date: iso,
        dow,
        start_time: timeStr(b.start_time),
        end_time: timeStr(b.end_time),
        class: b.class || "lorry",
        remark: b.remark || "",
        tutor_id: b.tutor_id,
        tutor_name: b.tutors?.name || "—",
        student_id: b.student_id,
        student_name: b.students?.name || "—",
        booking_type: "recurring",
      });
    }
  }

  out.sort((a, b) =>
    a.date === b.date ? (a.start_time > b.start_time ? 1 : -1) : (a.date < b.date ? -1 : 1)
  );
  return out;
}

/**
 * Build a report structure from occurrences.
 * groupBy: "all" | "tutor" | "student" | "class"
 */
function buildReport(occurrences, groupBy = "all") {
  const byClass = { lorry: 0, besendi: 0, bas: 0 };
  const byTutor = {};
  const byStudent = {};

  for (const o of occurrences) {
    byClass[o.class] = (byClass[o.class] || 0) + 1;
    byTutor[o.tutor_name] = (byTutor[o.tutor_name] || 0) + 1;
    byStudent[o.student_name] = (byStudent[o.student_name] || 0) + 1;
  }

  // Group rows by the chosen key
  const groups = {};
  const keyOf = (o) => {
    if (groupBy === "tutor")   return o.tutor_name;
    if (groupBy === "student") return o.student_name;
    if (groupBy === "class")   return o.class;
    return "All bookings";
  };
  for (const o of occurrences) {
    const k = keyOf(o);
    (groups[k] ||= []).push(o);
  }

  // Sort group keys
  const groupKeys = Object.keys(groups).sort((a, b) => a.localeCompare(b));

  return {
    total: occurrences.length,
    byClass,
    byTutor,
    byStudent,
    groupBy,
    groupKeys,
    groups,
  };
}

  window.Data = {
    TIME_SLOTS,
    // helpers exported for app.js
    toISO, addDays, timeStr, isoDow,
    // WhatsApp helpers
    waNumber, waLink, bookingMessage,
    // reads
    fetchTutors, fetchStudents, 
    fetchStudentsPage, fetchLessonCounts,
    fetchClosedDates, fetchBookingsForWeek,
    fetchStudentHistory, summarizeHistory,
    fetchBookingsInRange, expandOccurrences, buildReport,
    // validation
    checkOverlap,
    // writes
    createBooking, deleteBooking, cancelWholeRecurring,
    closeDate, reopenDate,
  };
})();
