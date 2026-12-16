// Supabase Edge Function: reads the user's subscribed calendars (iCal links
// from Google Calendar, iCloud, Outlook, ...) and returns their events.
// Browsers can't fetch those links themselves (no CORS), so this does.
//
// Runs as the signed-in user ("verify JWT" on): it only sees their calendars.
//   { "action": "check", "url": "..." }        -> { name, events } (is it a calendar?)
//   { "from": ISO, "to": ISO, "tz": "Area/City" } -> { events: [...], failed: [{ id, error }] }

import { createClient } from "npm:@supabase/supabase-js@2";
import { calendarName, eventsBetween } from "./ics.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** Largest feed read, in bytes. */
const MAX_BYTES = 15 * 1024 * 1024;
/** Feeds are kept this long, so flipping weeks doesn't fetch them again. */
const CACHE_MS = 2 * 60 * 1000;
const cache = new Map<string, { at: number; text: string }>();

/** Downloads a calendar, or throws with a readable message. */
async function download(link: string): Promise<string> {
  const url = new URL(link.trim().replace(/^webcals?:\/\//i, "https://"));
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Use an https:// or webcal:// link.");
  const hit = cache.get(url.href);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.text;

  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { Accept: "text/calendar, */*" } });
  } catch (e) {
    throw new Error(e instanceof DOMException && e.name === "TimeoutError" ? "The calendar took too long to answer." : "Couldn't reach the calendar.");
  }
  if (res.status === 404 || res.status === 401 || res.status === 403) {
    throw new Error("The calendar link didn't work (it may have been reset or made private).");
  }
  if (!res.ok) throw new Error(`The calendar answered with an error (${res.status}).`);
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error("The calendar is too big to read.");
  if (!text.includes("BEGIN:VCALENDAR")) throw new Error("That link isn't a calendar (iCal) link.");
  cache.set(url.href, { at: Date.now(), text });
  return text;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      auth: { persistSession: false },
    });
    const { data: user } = await db.auth.getUser();
    if (!user.user) return reply({ error: "Sign in first." }, 401);

    if (body.action === "check") {
      try {
        const text = await download(String(body.url ?? ""));
        const now = Date.now();
        const count = eventsBetween(text, new Date(now - 30 * 86400000), new Date(now + 365 * 86400000)).length;
        return reply({ name: calendarName(text), events: count });
      } catch (e) {
        return reply({ error: e instanceof Error ? e.message : String(e) }, 400);
      }
    }

    const from = new Date(body.from);
    const to = new Date(body.to);
    if (isNaN(+from) || isNaN(+to) || +to - +from > 120 * 86400000) return reply({ error: "Bad date range." }, 400);
    const tz = typeof body.tz === "string" ? body.tz : "UTC";

    const { data: calendars, error } = await db.from("calendars").select("id, url");
    if (error) return reply({ error: error.message }, 500);

    const events: unknown[] = [];
    const failed: { id: string; error: string }[] = [];
    await Promise.all(
      calendars.map(async (c) => {
        try {
          const text = await download(c.url);
          for (const e of eventsBetween(text, from, to, tz)) events.push({ ...e, calendarId: c.id });
        } catch (e) {
          failed.push({ id: c.id, error: e instanceof Error ? e.message : String(e) });
        }
      }),
    );
    return reply({ events, failed });
  } catch (e) {
    return reply({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
