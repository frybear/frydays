"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabase";
import { dateKey } from "./tasks";

/**
 * Subscribed calendars (Google Calendar, iCloud, Outlook, … via their private
 * iCal links), stored per account. Their events are read by the
 * calendar-events Edge Function and shown read-only in the planner's days.
 */
export type Calendar = { id: string; name: string; url: string; color: string };

export type CalEvent = {
  uid: string;
  calendarId: string;
  title: string;
  /** All-day: "YYYY-MM-DD"; timed: an ISO time. */
  start: string;
  /** Exclusive: the day after the last day, or the end time. */
  end: string;
  allDay: boolean;
  location?: string;
  description?: string;
};

const FUNCTION = "calendar-events";

/** Calls the Edge Function; throws with its message on failure. */
async function call<T>(body: object): Promise<T> {
  if (!supabase) throw new Error("Not connected to the database.");
  const { data, error } = await supabase.functions.invoke(FUNCTION, { body });
  if (error) {
    // The function's own message, when it sent one.
    const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(detail?.error ?? error.message);
  }
  return data as T;
}

/** Checks a link is a readable calendar; returns its own name, if any. */
export const checkCalendar = (url: string) => call<{ name: string | null; events: number }>({ action: "check", url });

type Ctx = {
  calendars: Calendar[];
  error: string | null;
  addCalendar: (c: Omit<Calendar, "id">) => Promise<void>;
  updateCalendar: (id: string, patch: Partial<Omit<Calendar, "id">>) => void;
  removeCalendar: (id: string) => void;
  /** Bumped when calendars change, so events are fetched again. */
  version: number;
};

const CalendarsContext = createContext<Ctx>({
  calendars: [],
  error: null,
  addCalendar: async () => {},
  updateCalendar: () => {},
  removeCalendar: () => {},
  version: 0,
});

export function CalendarsProvider({ children }: { children: React.ReactNode }) {
  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    supabase
      ?.from("calendars")
      .select("id, name, url, color")
      .order("created_at")
      .then(({ data, error }) => {
        // No table yet (SQL not run): just no calendars.
        if (error) setError(error.message);
        else setCalendars(data as Calendar[]);
      });
  }, []);

  const addCalendar = useCallback(async (c: Omit<Calendar, "id">) => {
    const row = { id: crypto.randomUUID(), ...c };
    const { error } = await supabase!.from("calendars").insert(row);
    if (error) throw new Error(error.message);
    setCalendars((prev) => [...prev, row]);
    setVersion((v) => v + 1);
  }, []);

  const updateCalendar = useCallback((id: string, patch: Partial<Omit<Calendar, "id">>) => {
    setCalendars((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    supabase
      ?.from("calendars")
      .update(patch)
      .eq("id", id)
      .then(({ error }) => error && setError(error.message));
  }, []);

  const removeCalendar = useCallback((id: string) => {
    setCalendars((prev) => prev.filter((c) => c.id !== id));
    supabase
      ?.from("calendars")
      .delete()
      .eq("id", id)
      .then(({ error }) => error && setError(error.message));
  }, []);

  return (
    <CalendarsContext.Provider value={{ calendars, error, addCalendar, updateCalendar, removeCalendar, version }}>
      {children}
    </CalendarsContext.Provider>
  );
}

export const useCalendars = () => useContext(CalendarsContext);

/** Recently fetched weeks, so going back and forth doesn't wait each time. */
const recent = new Map<string, { at: number; events: CalEvent[] }>();
const RECENT_MS = 2 * 60 * 1000;

/**
 * Events of the subscribed calendars on the given days (local dates), by
 * day key. A timed event that runs past midnight is on each of its days.
 */
export function useCalendarEvents(days: Date[]) {
  const { calendars, version } = useCalendars();
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [failed, setFailed] = useState<{ id: string; error: string }[]>([]);
  const first = days[0];
  const last = days[days.length - 1];
  const rangeKey = first && last ? `${dateKey(first)}|${dateKey(last)}|${version}` : "";
  const latest = useRef("");

  useEffect(() => {
    if (!rangeKey || calendars.length === 0) {
      setEvents([]);
      setFailed([]);
      return;
    }
    latest.current = rangeKey;
    const hit = recent.get(rangeKey);
    if (hit && Date.now() - hit.at < RECENT_MS) {
      setEvents(hit.events);
      return;
    }
    const from = new Date(first.getFullYear(), first.getMonth(), first.getDate());
    const to = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1);
    call<{ events: CalEvent[]; failed: { id: string; error: string }[] }>({
      from: from.toISOString(),
      to: to.toISOString(),
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    })
      .then((r) => {
        if (latest.current !== rangeKey) return;
        recent.set(rangeKey, { at: Date.now(), events: r.events });
        setEvents(r.events);
        setFailed(r.failed);
      })
      .catch((e) => latest.current === rangeKey && setFailed([{ id: "", error: e.message }]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeKey, calendars.length]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    const put = (key: string, e: CalEvent) => map.set(key, [...(map.get(key) ?? []), e]);
    const shown = new Set(calendars.map((c) => c.id));
    for (const e of events) {
      if (!shown.has(e.calendarId)) continue;
      if (e.allDay) {
        // Dates as written: from the start up to (not including) the end.
        for (let k = e.start; k < e.end; ) {
          put(k, e);
          const [y, m, d] = k.split("-").map(Number);
          k = dateKey(new Date(y, m - 1, d + 1));
        }
      } else {
        const s = new Date(e.start);
        const end = new Date(e.end);
        const d = new Date(s.getFullYear(), s.getMonth(), s.getDate());
        do {
          put(dateKey(d), e);
          d.setDate(d.getDate() + 1);
        } while (d < end);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
    }
    return map;
  }, [events, calendars]);

  return { byDay, failed };
}
