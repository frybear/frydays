/**
 * Repeating tasks. A series (table task_series) holds the rule and what each
 * copy starts with (text, color, time, reminder, notes). Each day it falls on
 * gets its own ordinary task (tasks.series_id + series_date), created when
 * that day is first shown, so every copy can be checked off, moved, edited or
 * deleted on its own. Deleted dates are remembered (skipped) so they stay gone.
 */
import { supabase } from "./supabase";
import { addDays } from "./dates";
import { dateKey, keyDate, reminderTime, type Task } from "./tasks";

export type Freq = "day" | "week" | "month" | "year";

export type Rule = {
  freq: Freq;
  /** Every 1, 2, 3... days/weeks/months/years. */
  every: number;
  /** For weekly rules: the weekdays, 0 = Monday ... 6 = Sunday. */
  weekdays: number[] | null;
  /** The last day it can fall on ("YYYY-MM-DD"), or null for never-ending. */
  ends_on: string | null;
};

export type Series = Rule & {
  id: string;
  text: string;
  color: string | null;
  notes: string | null;
  start_time: string | null;
  end_time: string | null;
  remind_offset: number | null;
  /** The first day ("YYYY-MM-DD"); weeks, months and years count from it. */
  starts_on: string;
  /** Days whose copy was deleted. */
  skipped: string[];
  created_at: string;
};

const SERIES = "task_series";

/** Monday = 0 ... Sunday = 6. */
export const weekday = (d: Date) => (d.getDay() + 6) % 7;

/** Whole days from a to b (local dates; daylight-saving safe). */
function daysBetween(a: Date, b: Date) {
  return Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) /
      86_400_000,
  );
}

const lastDayOfMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

/** Whether a series falls on a day (ignoring skipped days and its end). */
export function fallsOn(rule: Pick<Rule, "freq" | "every" | "weekdays">, start: Date, day: Date): boolean {
  if (day < start) return false;
  const every = Math.max(1, rule.every);
  switch (rule.freq) {
    case "day":
      return daysBetween(start, day) % every === 0;
    case "week": {
      const days = rule.weekdays?.length ? rule.weekdays : [weekday(start)];
      if (!days.includes(weekday(day))) return false;
      const weeks = Math.floor(daysBetween(addDays(start, -weekday(start)), day) / 7);
      return weeks % every === 0;
    }
    case "month": {
      const months = (day.getFullYear() - start.getFullYear()) * 12 + day.getMonth() - start.getMonth();
      // The 31st falls on the last day of shorter months.
      const date = Math.min(start.getDate(), lastDayOfMonth(day.getFullYear(), day.getMonth()));
      return months % every === 0 && day.getDate() === date;
    }
    case "year": {
      const years = day.getFullYear() - start.getFullYear();
      const date = Math.min(start.getDate(), lastDayOfMonth(day.getFullYear(), start.getMonth()));
      return years % every === 0 && day.getMonth() === start.getMonth() && day.getDate() === date;
    }
  }
}

/** The days ("YYYY-MM-DD") a series has a copy on, from `first` to `last`. */
export function occurrences(series: Series, first: string, last: string): string[] {
  const start = keyDate(series.starts_on)!;
  const from = first > series.starts_on ? first : series.starts_on;
  const to = series.ends_on && series.ends_on < last ? series.ends_on : last;
  const skipped = new Set(series.skipped ?? []);
  const out: string[] = [];
  for (let d = keyDate(from)!; dateKey(d) <= to; d = addDays(d, 1)) {
    const k = dateKey(d);
    if (!skipped.has(k) && fallsOn(series, start, d)) out.push(k);
  }
  return out;
}

const WEEKDAY_NAMES = (style: "short" | "long") =>
  // Jan 5, 2026 was a Monday.
  Array.from({ length: 7 }, (_, i) => new Date(2026, 0, 5 + i).toLocaleDateString(undefined, { weekday: style }));

/** 1st, 2nd, 3rd, 4th... */
export function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
}

/** "Every week on Mon, Wed", "Every 2 months on the 31st", "Every weekday"... */
export function describeRule(rule: Rule, start: Date): string {
  const n = Math.max(1, rule.every);
  const unit = { day: "day", week: "week", month: "month", year: "year" }[rule.freq];
  const every = n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`;
  let text = every;
  if (rule.freq === "week") {
    const days = [...(rule.weekdays?.length ? rule.weekdays : [weekday(start)])].sort();
    if (n === 1 && days.join() === "0,1,2,3,4") text = "Every weekday";
    else if (days.length === 7) text = n === 1 ? "Every day" : `${every}, every day`;
    else {
      const names = WEEKDAY_NAMES(days.length === 1 ? "long" : "short");
      text = `${every} on ${days.map((d) => names[d]).join(", ")}`;
    }
  } else if (rule.freq === "month") {
    text = `${every} on the ${ordinal(start.getDate())}`;
  } else if (rule.freq === "year") {
    text = `${every} on ${start.toLocaleDateString(undefined, { month: "long", day: "numeric" })}`;
  }
  if (rule.ends_on) {
    const end = keyDate(rule.ends_on)!;
    text += `, until ${end.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
  }
  return text;
}

export { WEEKDAY_NAMES };

function client() {
  if (!supabase) throw new Error("Not connected to the database.");
  return supabase;
}

/** Bumped when a series changes, so days already filled are filled again. */
let version = 0;
const filled = new Set<string>();

/** Where new copies go among a day's untimed tasks: at the top, oldest series first. */
const positionFor = (s: Series) => Date.parse(s.created_at) / 1e14;

/** A series' copy for one day, as a new task. */
function copyFor(s: Series, day: string): Task & { series_id: string; series_date: string } {
  const base = {
    list_key: day,
    start_time: s.start_time,
    remind_offset: s.start_time ? s.remind_offset : null,
  };
  return {
    id: crypto.randomUUID(),
    position: positionFor(s),
    text: s.text,
    done: false,
    color: s.color,
    notes: s.notes,
    files: [],
    end_time: s.start_time ? s.end_time : null,
    remind_at: reminderTime(base),
    series_id: s.id,
    series_date: day,
    ...base,
  };
}

/**
 * Makes sure every series has its copies on the days from `first` to `last`
 * (each range "YYYY-MM-DD"). Returns how many were added.
 */
export async function fillRepeats(ranges: [first: string, last: string][]): Promise<number> {
  const todo = ranges.filter(([a, b]) => !filled.has(`${version}|${a}|${b}`));
  if (!todo.length || !supabase) return 0;
  const first = todo.map((r) => r[0]).sort()[0];
  const last = todo.map((r) => r[1]).sort().at(-1)!;
  const at = version;
  const { data: series, error } = await client()
    .from(SERIES)
    .select("*")
    .lte("starts_on", last)
    .or(`ends_on.is.null,ends_on.gte.${first}`);
  if (error) throw new Error(error.message);
  let added = 0;
  if (series.length) {
    const wanted = (series as Series[]).flatMap((s) =>
      todo.flatMap(([a, b]) => occurrences(s, a, b)).map((day) => ({ s, day })),
    );
    if (wanted.length) {
      const { data: have, error } = await client()
        .from("tasks")
        .select("series_id,series_date")
        .in(
          "series_id",
          series.map((s) => s.id),
        )
        .gte("series_date", first)
        .lte("series_date", last);
      if (error) throw new Error(error.message);
      const exists = new Set(have.map((t) => `${t.series_id}|${t.series_date}`));
      const seen = new Set<string>();
      const missing = wanted.filter(({ s, day }) => {
        const k = `${s.id}|${day}`;
        if (exists.has(k) || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      if (missing.length) {
        // Two loads at once may add the same copy; the second is ignored.
        const { error } = await client()
          .from("tasks")
          .upsert(
            missing.map(({ s, day }) => copyFor(s, day)),
            { onConflict: "series_id,series_date", ignoreDuplicates: true },
          );
        if (error) throw new Error(error.message);
        added = missing.length;
      }
    }
  }
  if (at === version) for (const [a, b] of todo) filled.add(`${version}|${a}|${b}`);
  return added;
}

/** The days to keep filled ahead of today, so reminders exist before they're due. */
export function aheadRange(today = new Date()): [string, string] {
  return [dateKey(today), dateKey(addDays(today, 14))];
}

export async function loadSeries(id: string): Promise<Series | null> {
  const { data, error } = await client().from(SERIES).select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Series | null;
}

/** What a task's copies start with. */
const templateOf = (t: Task) => ({
  text: t.text,
  color: t.color,
  notes: t.notes,
  start_time: t.start_time,
  end_time: t.end_time,
  remind_offset: t.remind_offset,
});

type Occurrence = Pick<Task, "id" | "done" | "list_key"> & { series_date: string };

/** Copies of a series on or after a day. */
async function copiesFrom(seriesId: string, day: string): Promise<Occurrence[]> {
  const { data, error } = await client()
    .from("tasks")
    .select("id,done,list_key,series_date")
    .eq("series_id", seriesId)
    .gte("series_date", day);
  if (error) throw new Error(error.message);
  return data as Occurrence[];
}

async function deleteTasks(ids: string[]) {
  if (!ids.length) return;
  const { error } = await client().from("tasks").delete().in("id", ids);
  if (error) throw new Error(error.message);
}

/**
 * Sets how a day's task repeats, from that day on (null: stop repeating).
 * Earlier copies are left as they are. Later copies that still fit the new
 * rule are kept (with any changes made to them); the rest are removed,
 * unless they were checked off.
 */
export async function setRepeat(task: Task, rule: Rule | null): Promise<void> {
  const day = task.series_id ? task.series_date! : task.list_key;
  if (!keyDate(day)) throw new Error("Only a day's task can repeat.");
  const db = client();
  const old = task.series_id ? await loadSeries(task.series_id) : null;

  let next: Series | null = null;
  if (rule) {
    next = {
      id: old && old.starts_on === day ? old.id : crypto.randomUUID(),
      // A new rule keeps what the copies start with; this day's own changes stay its own.
      ...(old ? pick(old) : templateOf(task)),
      ...rule,
      weekdays: rule.freq === "week" ? rule.weekdays : null,
      starts_on: day,
      skipped: (old?.skipped ?? []).filter((d) => d > day),
      created_at: old?.created_at ?? new Date().toISOString(),
    };
  }

  if (old) {
    if (old.starts_on === day) {
      // From its first day on: change the series itself (or end it).
      if (next) {
        const { id: _id, created_at: _c, ...fields } = next;
        const { error } = await db.from(SERIES).update(fields).eq("id", old.id);
        if (error) throw new Error(error.message);
      }
    } else {
      // Later on: the old series ends the day before, and a new one starts.
      const { error } = await db
        .from(SERIES)
        .update({ ends_on: dateKey(addDays(keyDate(day)!, -1)) })
        .eq("id", old.id);
      if (error) throw new Error(error.message);
      if (next) {
        const { error } = await db.from(SERIES).insert(next);
        if (error) throw new Error(error.message);
      }
    }
    // This day's copy and the later ones.
    const later = (await copiesFrom(old.id, day)).filter((c) => c.id !== task.id);
    const start = keyDate(day)!;
    const fits = (c: Occurrence) =>
      next !== null &&
      (!next.ends_on || c.series_date <= next.ends_on) &&
      fallsOn(next, start, keyDate(c.series_date)!);
    const keep = later.filter(fits).map((c) => c.id);
    await deleteTasks(later.filter((c) => !fits(c) && !c.done).map((c) => c.id));
    if (next && next.id !== old.id) {
      const { error } = await db
        .from("tasks")
        .update({ series_id: next.id })
        .in("id", [task.id, ...keep]);
      if (error) throw new Error(error.message);
    }
    if (!next) {
      // The task stays, as an ordinary one.
      const { error } = await db.from("tasks").update({ series_id: null, series_date: null }).eq("id", task.id);
      if (error) throw new Error(error.message);
      if (old.starts_on === day) {
        // Nothing came before it: the series goes (copies checked off later stay, unlinked).
        const { error } = await db.from(SERIES).delete().eq("id", old.id);
        if (error) throw new Error(error.message);
      }
    }
  } else if (next) {
    const { error } = await db.from(SERIES).insert(next);
    if (error) throw new Error(error.message);
    const { error: e2 } = await db.from("tasks").update({ series_id: next.id, series_date: day }).eq("id", task.id);
    if (e2) throw new Error(e2.message);
  }
  // Ending it early (or a short new rule) can leave a series a single day.
  for (const id of new Set([old?.id, next?.id])) if (id) await untangle(id);
  version++;
}

/** The template fields a series holds (for building a new one from it). */
function pick(s: Series) {
  return templateOf(s as unknown as Task);
}

/**
 * Copies a task's text, color, time, reminder and notes to its series and to
 * the later copies that aren't checked off yet.
 */
export async function applyToLater(task: Task): Promise<number> {
  if (!task.series_id || !task.series_date) return 0;
  const db = client();
  const template = templateOf(task);
  const { error } = await db.from(SERIES).update(template).eq("id", task.series_id);
  if (error) throw new Error(error.message);
  const later = (await copiesFrom(task.series_id, task.series_date)).filter((c) => c.id !== task.id && !c.done);
  // The reminder's due time depends on each copy's day.
  const results = await Promise.all(
    later.map((c) => {
      const remind_offset = template.start_time ? template.remind_offset : null;
      return db
        .from("tasks")
        .update({
          ...template,
          end_time: template.start_time ? template.end_time : null,
          remind_offset,
          remind_at: reminderTime({ list_key: c.list_key, start_time: template.start_time, remind_offset }),
          reminded_at: null,
        })
        .eq("id", c.id);
    }),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  version++;
  return later.length;
}

/**
 * A series that's down to one day (or none) isn't a repeat any more: its
 * task, if any, becomes an ordinary one (no ↻) and the series goes. Days
 * count whether or not their copy was made yet. Returns whether it did so.
 */
async function untangle(seriesId: string): Promise<boolean> {
  const db = client();
  const s = await loadSeries(seriesId);
  if (!s) return false;
  if (!s.ends_on) return false; // never-ending: always more days
  const { data: linked, error } = await db.from("tasks").select("series_date").eq("series_id", s.id);
  if (error) throw new Error(error.message);
  const days = new Set(linked.map((t) => t.series_date as string));
  const start = keyDate(s.starts_on)!;
  const skipped = new Set(s.skipped ?? []);
  for (let d = start; days.size < 2 && dateKey(d) <= s.ends_on; d = addDays(d, 1)) {
    if (!skipped.has(dateKey(d)) && fallsOn(s, start, d)) days.add(dateKey(d));
  }
  if (days.size > 1) return false;
  const { error: e1 } = await db.from("tasks").update({ series_id: null, series_date: null }).eq("series_id", s.id);
  if (e1) throw new Error(e1.message);
  const { error: e2 } = await db.from(SERIES).delete().eq("id", s.id);
  if (e2) throw new Error(e2.message);
  return true;
}

/**
 * Remembers that a deleted copy's day is skipped, so it isn't added again.
 * Returns true when that left the series a single task, now an ordinary one.
 */
export async function skipDay(seriesId: string, day: string): Promise<boolean> {
  const s = await loadSeries(seriesId);
  if (!s || s.skipped?.includes(day)) return false;
  const { error } = await client()
    .from(SERIES)
    .update({ skipped: [...(s.skipped ?? []), day] })
    .eq("id", seriesId);
  if (error) throw new Error(error.message);
  version++;
  return untangle(seriesId);
}

/**
 * Deletes the later copies not checked off and ends the series: from this
 * copy on ("this and later"), or after it (keepThis: "later ones").
 */
export async function deleteFrom(task: Task, keepThis = false): Promise<void> {
  if (!task.series_id || !task.series_date) return;
  const db = client();
  const s = await loadSeries(task.series_id);
  if (s && keepThis) {
    const later = (await copiesFrom(s.id, task.series_date)).filter((c) => c.id !== task.id);
    await deleteTasks(later.filter((c) => !c.done).map((c) => c.id));
    const { error } = await db.from(SERIES).update({ ends_on: task.series_date }).eq("id", s.id);
    if (error) throw new Error(error.message);
  } else if (s) {
    const later = await copiesFrom(s.id, task.series_date);
    await deleteTasks(later.filter((c) => c.id === task.id || !c.done).map((c) => c.id));
    // From its first day: the whole series goes (copies checked off stay, unlinked).
    const { error } =
      s.starts_on === task.series_date
        ? await db.from(SERIES).delete().eq("id", s.id)
        : await db
            .from(SERIES)
            .update({ ends_on: dateKey(addDays(keyDate(task.series_date)!, -1)) })
            .eq("id", s.id);
    if (error) throw new Error(error.message);
  } else if (!keepThis) {
    await deleteTasks([task.id]);
  }
  if (s) await untangle(s.id);
  version++;
}
