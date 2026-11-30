/* ============================================================
   Supabase client singleton
   Replace the two constants with your project's values:
   Dashboard → Project Settings → API
   ============================================================ */
const SUPABASE_URL = "https://tkgdtcvunikiqyzjevgd.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_zAFx0ndHB0gsB_zsTEXrWA_KpV04FUX";

// Expose a single client instance on window so other scripts can use it.
window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    // No email confirmation links → no URL detection needed, but harmless.
  },
  global: {
    // Ensure timestamps come back as ISO strings in Malaysia time context
    // (Postgres already stores TIME/DATE without TZ, so this is mostly a safety net.)
  },
});
