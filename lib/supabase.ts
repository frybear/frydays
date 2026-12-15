import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Both values are public by design: the anon key only grants what the
// database's row-level security policies allow. They are inlined at build
// time from .env.local (locally) or repository variables (GitHub Actions).
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey) : null;
