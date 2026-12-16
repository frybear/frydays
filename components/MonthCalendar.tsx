"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { addDays, isSameDay, startOfWeek } from "@/lib/dates";
import { supabase } from "@/lib/supabase";
import { useCalendarEvents, useCalendars, type CalEvent } from "@/lib/calendars";
import { fillRepeats } from "@/lib/repeat";
import { dateKey, type Task } from "@/lib/tasks";
import { useSettings } from "@/lib/settings";
import type { DropData } from "./TaskDnd";
import styles from "./MonthCalendar.module.css";

/** What the calendar needs to know about a task. */
type Mark = Pick<Task, "id" | "list_key" | "color" | "done" | "position">;

/** Marks (event bars and task dots) shown per day before "+N". */
const MAX_DOTS = 8;

/**
 * A month at a glance: each day shows a bar per calendar event (in its
 * calendar's color) and a dot per task (in the task's color; hollow when done). Clicking a day jumps to its week, and a task can be
 * dragged onto a day to move it there.
 */
export default function MonthCalendar({
  current,
  today,
  tasks,
  onPick,
}: {
  /** The day being looked at; its week is highlighted. */
  current: Date;
  today: Date;
  /** Tasks loaded on the page; they're newer than what the calendar fetched. */
  tasks: Task[];
  onPick: (day: Date) => void;
}) {
  const [month, setMonth] = useState(() => new Date(current.getFullYear(), current.getMonth(), 1));
  // Six weeks starting on the Monday on or before the 1st.
  const gridStart = startOfWeek(month);
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const first = dateKey(days[0]);
  const last = dateKey(days[41]);
  const currentWeek = startOfWeek(current);
  const { byDay: eventsByDay } = useCalendarEvents(days);
  const { calendars } = useCalendars();
  const colorOf = useMemo(() => new Map(calendars.map((c) => [c.id, c.color])), [calendars]);
  const { hideDone } = useSettings().settings;

  // When the page moves to a day outside the grid, follow it to that month
  // (only then: browsing months with ‹ › leaves the page where it is).
  const range = useRef({ first, last });
  range.current = { first, last };
  const currentKey = dateKey(current);
  useEffect(() => {
    const { first, last } = range.current;
    if (currentKey < first || currentKey > last) setMonth(new Date(current.getFullYear(), current.getMonth(), 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey]);

  // The month's tasks from the server, refreshed when the month or the
  // page's tasks change (e.g. after a move), a moment after the last change.
  const [fetched, setFetched] = useState<Mark[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => {
      if (!supabase) return;
      // Repeating tasks get their copies on the month's days first.
      const repeatError = await fillRepeats([[first, last]]).then(
        () => null,
        (e: Error) => e.message,
      );
      if (!live) return;
      const { data, error } = await supabase
        .from("tasks")
        .select("id,list_key,color,done,position")
        .gte("list_key", first)
        .lte("list_key", last)
        .order("position");
      if (!live) return;
      setError(error ? error.message : repeatError);
      if (data) setFetched(data as Mark[]);
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [first, last, tasks]);

  // By day: fetched marks, overridden by the page's own (newer) tasks.
  const byDay = useMemo(() => {
    const local = new Set(tasks.map((t) => t.id));
    const all: Mark[] = [
      ...fetched.filter((m) => !local.has(m.id)),
      ...tasks.filter((t) => t.list_key >= first && t.list_key <= last),
    ];
    const map = new Map<string, Mark[]>();
    for (const m of all) map.set(m.list_key, [...(map.get(m.list_key) ?? []), m]);
    for (const list of map.values()) list.sort((a, b) => Number(a.done) - Number(b.done) || a.position - b.position);
    return map;
  }, [fetched, tasks, first, last]);

  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const weekdays = days.slice(0, 7).map((d) => d.toLocaleDateString(undefined, { weekday: "narrow" }));

  return (
    <section className={styles.calendar} aria-label="Month calendar">
      <div className={styles.head}>
        <h2 className={styles.month}>
          {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </h2>
        <button className={styles.nav} aria-label="Previous month" onClick={() => shift(-1)}>
          ‹
        </button>
        <button className={styles.nav} aria-label="Next month" onClick={() => shift(1)}>
          ›
        </button>
      </div>
      {error && <p className={styles.error}>Couldn&apos;t load the month: {error}</p>}
      <div className={styles.grid}>
        {weekdays.map((w, i) => (
          <div key={i} className={styles.weekday} aria-hidden>
            {w}
          </div>
        ))}
        {days.map((d) => (
          <Day
            key={dateKey(d)}
            day={d}
            marks={(byDay.get(dateKey(d)) ?? []).filter((m) => !hideDone || !m.done)}
            events={eventsByDay.get(dateKey(d)) ?? []}
            colorOf={colorOf}
            outside={d.getMonth() !== month.getMonth()}
            isToday={isSameDay(d, today)}
            inWeek={isSameDay(startOfWeek(d), currentWeek)}
            onPick={onPick}
          />
        ))}
      </div>
    </section>
  );
}

function Day({
  day,
  marks,
  events,
  colorOf,
  outside,
  isToday,
  inWeek,
  onPick,
}: {
  day: Date;
  marks: Mark[];
  events: CalEvent[];
  colorOf: Map<string, string>;
  outside: boolean;
  isToday: boolean;
  inWeek: boolean;
  onPick: (day: Date) => void;
}) {
  const key = dateKey(day);
  const drop: DropData = { type: "day", listKey: key };
  const { setNodeRef, isOver } = useDroppable({ id: `calendar:${key}`, data: drop });
  const open = marks.filter((m) => !m.done).length;
  const label = day.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const taskText = marks.length
    ? `${marks.length} task${marks.length === 1 ? "" : "s"}${open < marks.length ? `, ${marks.length - open} done` : ""}`
    : "no tasks";
  const eventText = events.length ? `${events.length} event${events.length === 1 ? "" : "s"}, ` : "";
  // Events first, then tasks, up to MAX_DOTS in all.
  const shownEvents = events.slice(0, MAX_DOTS);
  const shownMarks = marks.slice(0, MAX_DOTS - shownEvents.length);
  const hidden = events.length + marks.length - shownEvents.length - shownMarks.length;

  return (
    <button
      ref={setNodeRef}
      className={`${styles.day} ${outside ? styles.outside : ""} ${inWeek ? styles.inWeek : ""} ${
        isToday ? styles.today : ""
      } ${isOver ? styles.over : ""}`}
      aria-label={`${label}: ${eventText}${taskText}`}
      onClick={() => onPick(day)}
    >
      <span className={styles.date}>{day.getDate()}</span>
      <span className={styles.dots} aria-hidden>
        {shownEvents.map((e) => (
          <span key={`${e.calendarId}:${e.uid}`} className={styles.event} data-color={colorOf.get(e.calendarId)} />
        ))}
        {shownMarks.map((m) => (
          <span
            key={m.id}
            className={`${styles.dot} ${m.done ? styles.doneDot : ""}`}
            data-color={m.color ?? undefined}
          />
        ))}
        {hidden > 0 && <span className={styles.more}>+{hidden}</span>}
      </span>
    </button>
  );
}
