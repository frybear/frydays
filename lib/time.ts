/**
 * Times of day are stored as "HH:MM" (the database returns "HH:MM:SS";
 * only the first five characters are ever used).
 */

/** "09:30:00" → "9:30 AM" (or "09:30", depending on the user's locale). */
export function formatTime(t: string): string {
  const [h, m] = t.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** "9:30 AM–10:00 AM", or just the start time. */
export function formatRange(start: string, end: string | null): string {
  return end ? `${formatTime(start)}–${formatTime(end)}` : formatTime(start);
}

/** "09:30:00" → "09:30", for <input type="time"> and comparisons. */
export const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "");

/**
 * Reads a time typed at the start of a task: "9:30 Dentist", "14:00 Gym",
 * "3pm Call", "10:15am Standup". A bare number ("3 apples") is not a time.
 * Returns the time as "HH:MM" and the rest of the text, or null.
 */
export function parseLeadingTime(text: string): { time: string; rest: string } | null {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?\s+(.+)$/i.exec(text.trim());
  if (!m || (!m[2] && !m[3])) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const ampm = m[3]?.toLowerCase().replace(/\./g, "");
  if (ampm) {
    if (h < 1 || h > 12) return null;
    if (ampm === "pm" && h !== 12) h += 12;
    if (ampm === "am" && h === 12) h = 0;
  }
  if (h > 23 || min > 59) return null;
  return { time: `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`, rest: m[4] };
}
