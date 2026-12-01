/* ============================================================
   Data layer — wraps all Supabase reads/writes.
   All dates handled as 'YYYY-MM-DD', times as 'HH:MM'.
   ============================================================ */
(function () {
  const sb = () => window.sb;
  const TIME_SLOTS = [
     { start: "08:00", end: "10:00", label: "Morning",         sub: "8:00 – 10:00" },
     { start: "10:00", end: "12:00", label: "Late Morning",    sub: "10:00 – 12:00" },
     { start: "13:00", end: "15:00", label: "Early Afternoon", sub: "1:00 – 3:00" },
     { start: "15:00", end: "17:00", label: "Late Afternoon",  sub: "3:00 – 5:00" },
     { start: "17:00", end: "19:00", label: "Evening",         sub: "5:00 – 7:00" },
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

  // ---------- Reads ----------
  async function fetchTutors({ activeOnly = true } = {}) {
    let q = sb().from("tutors").select("id, name, ic, is_active").order("name");
    if (activeOnly) q = q.eq("is_active", true);
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  }

  async function fetchStudents({ activeOnly = true } = {}) {
    let q = sb().from("students").select("id, name, ic, is_active").order("name");
    if (activeOnly) q = q.eq("is_active", true);
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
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
        id, tutor_id, student_id, booking_type,
        specific_date, day_of_week, start_time, end_time, is_cancelled,
        tutors: tutor_id ( id, name ),
        students: student_id ( id, name )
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
    const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bEnd > bStart;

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

  window.Data = {
    TIME_SLOTS,
    // helpers exported for app.js
    toISO, addDays, timeStr, isoDow,
    // reads
    fetchTutors, fetchStudents, fetchClosedDates, fetchBookingsForWeek,
    // validation
    checkOverlap,
    // writes
    createBooking, deleteBooking, cancelWholeRecurring,
    closeDate, reopenDate,
  };
})();
