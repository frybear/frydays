"use client";

import { useState } from "react";
import { useCalendars, type CalEvent } from "@/lib/calendars";
import Sheet from "./Sheet";
import sheet from "./Sheet.module.css";
import styles from "./EventList.module.css";

const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** The time shown in front of an event on one of its days. */
function label(e: CalEvent, day: Date): string {
  if (e.allDay) return "";
  const s = new Date(e.start);
  const end = new Date(e.end);
  if (sameDay(s, day)) return time(s);
  // A later day of an event that started before it.
  return sameDay(end, day) ? `until ${time(end)}` : "all day";
}

/** When an event is, in full: "Thu, Dec 17, 9:00 AM – 10:00 AM". */
function when(e: CalEvent): string {
  const dayFmt: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" };
  if (e.allDay) {
    const [y, m, d] = e.start.split("-").map(Number);
    const [y2, m2, d2] = e.end.split("-").map(Number);
    const s = new Date(y, m - 1, d);
    const last = new Date(y2, m2 - 1, d2 - 1);
    return sameDay(s, last)
      ? `${s.toLocaleDateString(undefined, dayFmt)}, all day`
      : `${s.toLocaleDateString(undefined, dayFmt)} – ${last.toLocaleDateString(undefined, dayFmt)}`;
  }
  const s = new Date(e.start);
  const end = new Date(e.end);
  const start = `${s.toLocaleDateString(undefined, dayFmt)}, ${time(s)}`;
  if (+end <= +s) return start;
  return sameDay(s, end) ? `${start} – ${time(end)}` : `${start} – ${end.toLocaleDateString(undefined, dayFmt)}, ${time(end)}`;
}

/** A day's calendar events, above its tasks. Read-only; tap one for details. */
export default function EventList({ events, day }: { events: CalEvent[]; day: Date }) {
  const { calendars } = useCalendars();
  const [open, setOpen] = useState<CalEvent | null>(null);
  if (events.length === 0) return null;
  const calendar = (e: CalEvent) => calendars.find((c) => c.id === e.calendarId);

  return (
    <>
      <ul className={styles.events} aria-label="Calendar events">
        {events.map((e) => {
          const at = label(e, day);
          return (
            <li key={`${e.calendarId}:${e.uid}`}>
              <button
                className={`${styles.event} ${e.allDay ? styles.allDay : ""}`}
                data-color={calendar(e)?.color}
                title={[at, e.title, e.location].filter(Boolean).join(" · ")}
                onClick={() => setOpen(e)}
              >
                {at && <span className={styles.time}>{at}</span>}
                <span className={styles.title}>{e.title}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {open && (
        <Sheet label="Event" title={open.title} subtitle={when(open)} onDismiss={() => setOpen(null)}>
          <p className={styles.from}>
            <span className={styles.dot} data-color={calendar(open)?.color} />
            {calendar(open)?.name ?? "Calendar"}
          </p>
          {open.location && <p className={sheet.body}>📍 {open.location}</p>}
          {open.description && <p className={`${sheet.body} ${styles.description}`}>{open.description}</p>}
          <p className={sheet.hint}>From your calendar; change it there.</p>
          <div className={sheet.buttonRow}>
            <button className={sheet.primary} onClick={() => setOpen(null)}>
              Close
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
