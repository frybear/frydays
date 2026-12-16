// Supabase Edge Function: reads the user's subscribed calendars (iCal links
// from Google Calendar, iCloud, Outlook, ...) and returns their events.
// Browsers can't fetch those links themselves (no CORS), so this does.
//
// Runs as the signed-in user ("verify JWT" on): it only sees their calendars.
//   { "action": "check", "url": "..." }        -> { name, events } (is it a calendar?)
//   { "from": ISO, "to": ISO, "tz": "Area/City" } -> { events: [...], failed: [{ id, error }] }

import { createClient } from "npm:@supabase/supabase-js@2";
import ICAL from "npm:ical.js@2.2.1";

// ---- Reading iCal text ----------------------------------------------------
// Reads an iCalendar (.ics) feed and lists the events in a date range,
// with repeating events expanded (including moved or cancelled occurrences).


export type CalEvent = {
  uid: string;
  title: string;
  /** All-day: "YYYY-MM-DD"; timed: an ISO time in UTC. */
  start: string;
  /** Exclusive: the day after the last day, or the end time. */
  end: string;
  allDay: boolean;
  location?: string;
  description?: string;
};

/** Repeats looked at per event at most (a daily event for ~50 years). */
const MAX_REPEATS = 20000;

/** The calendar's own name (X-WR-CALNAME), if it has one. */
export function calendarName(text: string): string | null {
  const m = /^X-WR-CALNAME:(.*)$/m.exec(text);
  return m ? m[1].trim().replace(/\\,/g, ",") || null : null;
}

/** Minutes a time zone is ahead of UTC at a moment. */
function zoneOffset(ms: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(ms));
  const n = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return (Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second")) - ms) / 60000;
}

/** A wall-clock time in a named zone, as a UTC moment. */
function zonedToUtc(t: ICAL.Time, tz: string): Date {
  const wall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  let ms = wall - zoneOffset(wall, tz) * 60000;
  ms = wall - zoneOffset(ms, tz) * 60000; // again, in case DST changes in between
  return new Date(ms);
}

function validZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
const dateOnly = (t: ICAL.Time) => `${t.year}-${pad(t.month)}-${pad(t.day)}`;

/**
 * The moment a time stands for. Zones described in the feed are used as
 * given; a zone it only names (e.g. "Europe/Berlin") is looked up; times
 * with no zone ("floating") are taken in the viewer's zone.
 */
function moment(t: ICAL.Time, viewerZone: string): Date {
  const tzid = t.zone?.tzid;
  if (tzid === "UTC" || tzid === "Z") return t.toJSDate();
  if (tzid && tzid !== "floating" && ICAL.TimezoneService.has(tzid)) return t.toJSDate();
  const named = (t as unknown as { timezone?: string }).timezone;
  if (named && validZone(named)) return zonedToUtc(t, named);
  return zonedToUtc(t, viewerZone);
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function text(v: unknown, max: number): string | undefined {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : undefined;
}

/**
 * Events overlapping [from, to) (UTC moments), for a viewer in `viewerZone`.
 */
export function eventsBetween(ics: string, from: Date, to: Date, viewerZone = "UTC"): CalEvent[] {
  const root = new ICAL.Component(ICAL.parse(ics));
  for (const tz of root.getAllSubcomponents("vtimezone")) {
    const zone = new ICAL.Timezone(tz);
    if (!ICAL.TimezoneService.has(zone.tzid)) ICAL.TimezoneService.register(zone);
  }

  // Group by UID: the series itself, plus changed occurrences (RECURRENCE-ID).
  const series = new Map<string, ICAL.Event>();
  const changes: ICAL.Event[] = [];
  for (const comp of root.getAllSubcomponents("vevent")) {
    const ev = new ICAL.Event(comp);
    if (ev.isRecurrenceException()) changes.push(ev);
    else series.set(ev.uid ?? crypto.randomUUID(), ev);
  }
  for (const change of changes) {
    const master = series.get(change.uid);
    if (master) master.relateException(change);
    else series.set(`${change.uid}#${change.recurrenceId}`, change); // its series isn't in the feed
  }

  const out: CalEvent[] = [];
  const fromMs = from.getTime();
  const toMs = to.getTime();

  const add = (uid: string, item: ICAL.Event, start: ICAL.Time, end: ICAL.Time | null) => {
    if (String(item.component.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED") return;
    const base = {
      uid,
      title: text(item.summary, 300) ?? "(No title)",
      location: text(item.location, 300),
      description: text(item.description, 2000),
    };
    if (start.isDate) {
      const s = dateOnly(start);
      const e = end && end.compare(start) > 0 ? dateOnly(end) : addDays(s, 1);
      // All-day dates compared loosely (a day either side) to the UTC range;
      // the app places them by date.
      if (Date.parse(`${s}T00:00:00Z`) - 86400000 < toMs && Date.parse(`${e}T00:00:00Z`) + 86400000 > fromMs) {
        out.push({ ...base, start: s, end: e, allDay: true });
      }
    } else {
      const s = moment(start, viewerZone);
      const e = end ? moment(end, viewerZone) : s;
      if (s.getTime() < toMs && Math.max(e.getTime(), s.getTime() + 1) > fromMs) {
        out.push({ ...base, start: s.toISOString(), end: e.toISOString(), allDay: false });
      }
    }
  };

  for (const [uid, ev] of series) {
    if (!ev.startDate) continue;
    if (!ev.isRecurring()) {
      add(uid, ev, ev.startDate, ev.endDate);
      continue;
    }
    const it = ev.iterator();
    for (let i = 0, next = it.next(); next && i < MAX_REPEATS; i++, next = it.next()) {
      const d = ev.getOccurrenceDetails(next);
      // Stop once a whole day past the range (all-day and zones are loose).
      if (d.startDate.toJSDate().getTime() > toMs + 2 * 86400000) break;
      add(`${uid}@${dateOnly(d.recurrenceId)}${d.recurrenceId.isDate ? "" : `T${pad(d.recurrenceId.hour)}${pad(d.recurrenceId.minute)}`}`, d.item, d.startDate, d.endDate);
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

// ---- The function ---------------------------------------------------------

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
