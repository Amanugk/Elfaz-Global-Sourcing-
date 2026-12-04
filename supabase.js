import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const configured = Boolean(url && key);
export const supabase = configured ? createClient(url, key) : null;

// Supabase phone/password auth. Phone confirmation must be disabled in
// Supabase Auth settings for password-only registration without SMS.
export function normalizePhone(value) {
  return value.replace(/[^\d+]/g, "");
}