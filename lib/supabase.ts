import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Both values are public by design: the anon key only grants what the
// database's row-level security policies allow. They are inlined at build
// time from .env.local (locally) or repository variables (GitHub Actions).
const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Keep only the origin, in case the URL was copied with a path such as
// "/rest/v1/" (as the dashboard's Data API page shows it).
const url = rawUrl ? new URL(rawUrl).origin : undefined;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey) : null;
