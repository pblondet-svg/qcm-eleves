// lib/prof-client.ts — accès du Mode Prof à la base.
// S'utilise comme « supabase », mais chaque demande passe par /api/prof/db, qui vérifie la session du professeur.
import { createClient } from "@supabase/supabase-js";

const origine = typeof window === "undefined" ? "http://localhost" : window.location.origin;

export const supabaseProf = createClient(`${origine}/api/prof/db`, "session-professeur", {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "prof" },
});
