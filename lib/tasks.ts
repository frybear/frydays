"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { parseLeadingTime } from "./time";
import { aheadRange, fillRepeats, skipDay } from "./repeat";
import { addDays } from "./dates";

export type Task = {
  id: string;
  list_key: string;
  position: number;
  text: string;
  done: boolean;
  /** A palette name from TASK_COLORS, or null for none. */
  color: string | null;
  /** Longer free-text notes, or null. */
  notes: string | null;
  /** Attached files, stored in the "attachments" storage bucket. */
  files: TaskFile[];
  /** Start time of a day's task ("HH:MM[:SS]"), or null if untimed. */
  start_time: string | null;
  /** Optional end time, only set together with start_time. */
  end_time: string | null;
  /** Reminder: minutes before start_time (0 = at the start), or null for none. */
  remind_offset: number | null;
  /** When the reminder is due (UTC ISO), derived from the day, time and offset. */
  remind_at: string | null;
  /** A repeating task's series (lib/repeat.ts), or null. */
  series_id: string | null;
  /** The day this copy of the series is for (it keeps it when moved). */
  series_date: string | null;
};

export type TaskFile = {
  /** Storage path: "<user id>/<task id>/<unique>-<name>". */
  path: string;
  name: string;
  size: number;
  type: string;
};

export const ATTACHMENTS_BUCKET = "attachments";

export type TaskPatch = Partial<Pick<Task, "text" | "done" | "list_key" | "position" | "color" | "notes" | "files" | "start_time" | "end_time" | "remind_offset">>;

export type TaskActions = {
  addTask: (listKey: string, text: string) => void;
  updateTask: (id: string, patch: TaskPatch) => void;
  deleteTask: (id: string) => void;
  /** Move a task to the end of another list (a date or someday list). */
  moveTo: (id: string, listKey: string) => void;
};

/** Used by drag-and-drop: preview moves locally, then save or undo. */
export type TaskMoves = {
  /** Local only: put a task at `index` of `listKey` (index counted without the task). */
  previewMove: (id: string, listKey: string, index: number) => void;
  /** Save a task's current list and position if they differ from `from`. */
  saveMove: (id: string, from: Task) => void;
  /** Undo previews by restoring an earlier snapshot. */
  restore: (snapshot: Task[]) => void;
  /**
   * Keep a task (the one being dragged) when other lists load, e.g. while a
   * drag flips to another week; null to stop.
   */
  pin: (id: string | null) => void;
  /** Load the shown lists again from the server (dropping local previews). */
  reload: () => void;
};

/**
 * Task colors. Tasks store the name; the actual shades live in globals.css
 * (light and dark), so the palette can be restyled without touching data.
 */
export const TASK_COLORS = ["red", "orange", "yellow", "green", "blue", "purple", "gray"] as const;

/** The undated lists a new account starts with (see lib/lists.tsx). */
export const DEFAULT_LISTS = [
  { key: "someday:someday", name: "Someday" },
  { key: "someday:ideas", name: "Ideas" },
  { key: "someday:shopping", name: "Shopping" },
  { key: "someday:notes", name: "Notes" },
];

/** A day's list key, e.g. "2026-12-15" (local date, not UTC). */
export function dateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Lists read ahead within this long aren't read ahead again. */
const PREFETCH_FRESH_MS = 60_000;

const COLUMNS =
  "id,list_key,position,text,done,color,notes,files,start_time,end_time,remind_offset,remind_at,series_id,series_date";

/**
 * Loads the tasks for the given lists and exposes optimistic add / update /
 * delete. Local state changes immediately; if a write fails, the error is
 * shown and the lists are reloaded from the server.
 */
export function useTasks(listKeys: string[]) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const keysId = listKeys.join("|");
  // Latest tasks, readable synchronously (e.g. two quick adds in a row).
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const keysRef = useRef(keysId);
  keysRef.current = keysId;

  // Lists seen or fetched ahead, so switching weeks shows them at once
  // (then they're read again). `at`: when the server was last asked.
  const cache = useRef(new Map<string, { at: number; tasks: Task[] }>());
  const remember = useCallback((list: Task[]) => {
    const shown = keysRef.current.split("|");
    for (const k of shown) cache.current.set(k, { at: cache.current.get(k)?.at ?? 0, tasks: list.filter((t) => t.list_key === k) });
    // Tasks moved to a list that isn't shown go into its saved copy too.
    for (const t of list) {
      const other = !shown.includes(t.list_key) && cache.current.get(t.list_key);
      if (other) other.tasks = [...other.tasks.filter((x) => x.id !== t.id), t];
    }
  }, []);
  /** Sets the tasks (state, ref and cache together). */
  const commit = useCallback(
    (next: Task[]) => {
      tasksRef.current = next;
      setTasks(next);
      remember(next);
    },
    [remember],
  );

  // The task being dragged, kept across loads (see TaskMoves.pin).
  const pinned = useRef<string | null>(null);
  // Only the latest load counts, so quickly flipping weeks can't show an
  // older week's answer last.
  const loadId = useRef(0);

  // Saves still on their way. A list read meanwhile may miss them, so it's
  // read again once they're done.
  const pending = useRef(0);
  const readAgain = useRef(false);
  const loadRef = useRef<() => void>(() => {});
  const write = useCallback(<T,>(request: PromiseLike<T>): Promise<T> => {
    pending.current++;
    return Promise.resolve(request).finally(() => {
      pending.current--;
      if (!pending.current && readAgain.current) {
        readAgain.current = false;
        loadRef.current();
      }
    });
  }, []);

  /** Reads lists from the server, with repeating tasks' copies made first. */
  const read = useCallback(async (keys: string[]) => {
    const days = keys.filter((k) => keyDate(k)).sort();
    const ranges: [string, string][] = [aheadRange()];
    if (days.length) ranges.push([days[0], days[days.length - 1]]);
    const query = () => supabase!.from("tasks").select(COLUMNS).in("list_key", keys).order("position");
    // Both at once; read again only if copies had to be made.
    const [filled, first] = await Promise.all([
      fillRepeats(ranges).then(
        (added) => ({ added, error: null }),
        (e: Error) => ({ added: 0, error: e.message }),
      ),
      query(),
    ]);
    const result = filled.added > 0 ? await query() : first;
    return { data: result.data as Task[] | null, error: result.error?.message ?? null, repeatError: filled.error };
  }, []);

  /** Reads the lists before and after the shown ones (a week or a day) ahead of time. */
  const prefetch = useCallback(
    async (keys: string[]) => {
      const days = keys.filter((k) => keyDate(k)).sort();
      if (!days.length) return;
      const span = days.length;
      const shift = (n: number) => days.map((k) => dateKey(addDays(keyDate(k)!, n)));
      const stale = (k: string) => Date.now() - (cache.current.get(k)?.at ?? 0) > PREFETCH_FRESH_MS;
      const ahead = [...shift(span), ...shift(-span)].filter(stale);
      if (!ahead.length) return;
      const { data } = await read(ahead).catch(() => ({ data: null }));
      if (!data) return;
      const shown = keysRef.current.split("|");
      const at = Date.now();
      for (const k of ahead) {
        if (!shown.includes(k)) cache.current.set(k, { at, tasks: data.filter((t) => t.list_key === k) });
      }
    },
    [read],
  );

  const load = useCallback(async () => {
    if (!supabase || !keysId) return;
    const id = ++loadId.current;
    const keys = keysId.split("|");
    const saving = pending.current > 0;
    const { data, error, repeatError } = await read(keys);
    if (id !== loadId.current) return;
    if (saving || pending.current > 0) readAgain.current = true;
    if (error) setError(error);
    else if (repeatError) setError(`Couldn't add repeating tasks: ${repeatError}`);
    if (data) {
      // The dragged task stays as it is locally (it may be previewed in
      // a list, or come from a week no longer shown).
      const keep = pinned.current && tasksRef.current.find((t) => t.id === pinned.current);
      const at = Date.now();
      for (const k of keys) cache.current.set(k, { at, tasks: [] });
      commit(keep ? [...data.filter((t) => t.id !== keep.id), keep] : data);
      prefetch(keys);
    }
    setLoading(false);
  }, [keysId, read, commit, prefetch]);

  // A new week (or day): show what's saved of it straight away, then read it.
  useLayoutEffect(() => {
    const keys = keysId.split("|");
    const saved = keys.flatMap((k) => cache.current.get(k)?.tasks ?? []);
    const keep = pinned.current && tasksRef.current.find((t) => t.id === pinned.current);
    if (saved.length || keep) commit(keep ? [...saved.filter((t) => t.id !== keep.id), keep] : saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keysId]);

  useEffect(() => {
    loadRef.current = load;
    setLoading(true);
    load();
  }, [load]);

  const fail = useCallback(
    (message: string) => {
      setError(message);
      load();
    },
    [load],
  );

  const addTask = useCallback(
    (listKey: string, text: string) => {
      const inList = tasksRef.current.filter((t) => t.list_key === listKey);
      const last = Math.max(0, ...inList.map((t) => t.position));
      // "9:30 Dentist" on a day becomes a 9:30 task called "Dentist".
      const timed = keyDate(listKey) ? parseLeadingTime(text) : null;
      const task: Task = {
        id: crypto.randomUUID(),
        list_key: listKey,
        position: last + 1,
        text: timed ? timed.rest : text,
        done: false,
        color: null,
        notes: null,
        files: [],
        start_time: timed ? timed.time : null,
        end_time: null,
        remind_offset: null,
        remind_at: null,
        series_id: null,
        series_date: null,
      };
      commit([...tasksRef.current, task]);
      if (supabase)
        write(supabase.from("tasks").insert(task)).then(({ error }) => error && fail(error.message));
    },
    [fail, commit, write],
  );

  const updateTask = useCallback(
    (id: string, patch: TaskPatch) => {
      const old = tasksRef.current.find((t) => t.id === id);
      const full = withReminder(old, patch);
      commit(tasksRef.current.map((t) => (t.id === id ? { ...t, ...full } : t)));
      if (supabase)
        write(supabase.from("tasks").update(full).eq("id", id)).then(({ error }) => error && fail(error.message));
    },
    [fail, commit, write],
  );

  const deleteTask = useCallback(
    (id: string) => {
      const task = tasksRef.current.find((t) => t.id === id);
      const files = task?.files ?? [];
      commit(tasksRef.current.filter((t) => t.id !== id));
      if (supabase)
        write(supabase.from("tasks").delete().eq("id", id)).then(({ error }) => {
          if (error) return fail(error.message);
          // A repeating task's day stays empty instead of getting a new copy.
          // If that leaves a single copy, it's read again to drop its ↻.
          if (task?.series_id && task.series_date) {
            write(skipDay(task.series_id, task.series_date)).then(
              (untangled) => untangled && loadRef.current(),
              (e: Error) => setError(e.message),
            );
          }
          // Remove the task's attachments too, so they don't use up storage.
          if (files.length) {
            supabase!.storage
              .from(ATTACHMENTS_BUCKET)
              .remove(files.map((f) => f.path))
              .then(({ error }) => error && setError(error.message));
          }
        });
    },
    [fail, commit, write],
  );

  const moveTo = useCallback(
    async (id: string, listKey: string) => {
      const task = tasksRef.current.find((t) => t.id === id);
      if (!task || task.list_key === listKey) return;
      let last: number;
      const saved = cache.current.get(listKey);
      if (keysId.split("|").includes(listKey)) {
        // The target list is on screen, so its positions are known.
        last = Math.max(0, ...tasksRef.current.filter((t) => t.list_key === listKey).map((t) => t.position));
      } else if (saved) {
        // Read ahead (e.g. next week): close enough to put it at the end.
        last = Math.max(0, ...saved.tasks.map((t) => t.position));
      } else {
        // Another week: ask the server for the list's last position. This
        // counts as saving already, so a week read meanwhile is read again.
        const { error } = await write(
          supabase!
            .from("tasks")
            .select("position")
            .eq("list_key", listKey)
            .order("position", { ascending: false })
            .limit(1)
            .then((answer) => {
              // The move starts saving before the lookup stops counting.
              if (!answer.error) {
                const position = (answer.data[0]?.position ?? 0) + 1;
                updateTask(id, { list_key: listKey, position, ...untimedIfSomeday(listKey) });
              }
              return answer;
            }),
        );
        if (error) fail(error.message);
        return;
      }
      updateTask(id, { list_key: listKey, position: last + 1, ...untimedIfSomeday(listKey) });
    },
    [keysId, fail, updateTask, write],
  );

  const previewMove = useCallback((id: string, listKey: string, index: number) => {
    const self = tasksRef.current.find((t) => t.id === id);
    if (!self) return;
    const moved = { ...self, list_key: listKey, ...untimedIfSomeday(listKey) };
    const others = tasksIn(
      tasksRef.current.filter((t) => t.id !== id),
      listKey,
    );
    let position: number;
    if (moved.start_time) {
      // A timed task's place within its day comes from its time.
      if (self.list_key === listKey) return;
      position = Math.max(0, ...others.map((t) => t.position)) + 1;
    } else {
      // Untimed tasks are placed among the untimed ones, below the timed.
      const untimed = others.filter((t) => !t.start_time);
      const i = Math.min(Math.max(index - (others.length - untimed.length), 0), untimed.length);
      const before = untimed[i - 1]?.position;
      const after = untimed[i]?.position;
      position =
        before === undefined
          ? after === undefined
            ? 1
            : after - 1
          : after === undefined
            ? before + 1
            : (before + after) / 2;
    }
    if (self.list_key === listKey && self.position === position) return;
    commit(tasksRef.current.map((t) => (t.id === id ? { ...moved, position } : t)));
  }, [commit]);

  const saveMove = useCallback(
    (id: string, from: Task) => {
      const t = tasksRef.current.find((x) => x.id === id);
      if (!t || (t.list_key === from.list_key && t.position === from.position) || !supabase) return;
      write(
        supabase
          .from("tasks")
        .update({
          list_key: t.list_key,
          position: t.position,
          start_time: t.start_time,
          end_time: t.end_time,
          ...withReminder(t, { list_key: t.list_key }),
        })
          .eq("id", id),
      ).then(({ error }) => error && fail(error.message));
    },
    [fail, write],
  );

  const restore = useCallback((snapshot: Task[]) => commit(snapshot), [commit]);

  const actions: TaskActions = { addTask, updateTask, deleteTask, moveTo };
  const pin = useCallback((id: string | null) => {
    pinned.current = id;
  }, []);

  const moves: TaskMoves = { previewMove, saveMove, restore, pin, reload: load };
  return { tasks, loading, error, clearError: () => setError(null), actions, moves };
}

/** Parses a day's list key back into a local date (null for someday lists). */
export function keyDate(listKey: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(listKey);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/**
 * Tasks of one list, in display order: timed tasks first, by start time;
 * then untimed tasks in the order they were arranged.
 */
export function tasksIn(tasks: Task[], listKey: string): Task[] {
  return tasks
    .filter((t) => t.list_key === listKey)
    .sort((a, b) => {
      if (a.start_time && b.start_time) {
        return a.start_time.slice(0, 5).localeCompare(b.start_time.slice(0, 5)) || a.position - b.position;
      }
      if (a.start_time || b.start_time) return a.start_time ? -1 : 1;
      return a.position - b.position;
    });
}

/** When a task's reminder is due, as a UTC ISO time, or null for none. */
export function reminderTime(t: Pick<Task, "list_key" | "start_time" | "remind_offset">): string | null {
  const day = keyDate(t.list_key);
  if (!day || !t.start_time || t.remind_offset === null) return null;
  const [h, m] = t.start_time.split(":").map(Number);
  day.setHours(h, m, 0, 0); // the device's local time zone
  return new Date(day.getTime() - t.remind_offset * 60_000).toISOString();
}

/**
 * Adds the reminder columns to a patch when it changes something they depend
 * on (day, time or offset): a fresh due time, and "not sent yet".
 */
function withReminder(old: Task | undefined, patch: TaskPatch): Record<string, unknown> {
  if (!old || !("list_key" in patch || "start_time" in patch || "remind_offset" in patch)) return patch;
  const merged = { ...old, ...patch };
  // Without a time there is nothing to remind about.
  const remind_offset = merged.start_time ? merged.remind_offset : null;
  return { ...patch, remind_offset, remind_at: reminderTime({ ...merged, remind_offset }), reminded_at: null };
}

/** Someday lists have no dates, so a task moved there loses its time. */
function untimedIfSomeday(listKey: string): Partial<Task> {
  return keyDate(listKey) ? {} : { start_time: null, end_time: null };
}
