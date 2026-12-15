/** Small date helpers. Weeks start on Monday. */

export function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (d.getDay() + 6) % 7; // Mon=0 … Sun=6
  d.setDate(d.getDate() - offset);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function weekDays(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

/** e.g. "December 2026", or "Dec – Jan 2027" when the week spans two months. */
export function weekTitle(weekStart: Date): string {
  const end = addDays(weekStart, 6);
  if (weekStart.getMonth() === end.getMonth()) {
    return weekStart.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  }
  const from = weekStart.toLocaleDateString(undefined, {
    month: "short",
    ...(weekStart.getFullYear() !== end.getFullYear() && { year: "numeric" }),
  });
  const to = end.toLocaleDateString(undefined, { month: "short", year: "numeric" });
  return `${from} – ${to}`;
}

export function dayName(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: "short" });
}
