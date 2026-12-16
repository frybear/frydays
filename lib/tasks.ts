"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { parseLeadingTime } from "./time";
import { aheadRange, fillRepeats, skipDay } from "./repeat";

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

  // The task being dragged, kept across loads (see TaskMoves.pin).
  const pinned = useRef<string | null>(null);
  // Only the latest load counts, so quickly flipping weeks can't show an
  // older week's answer last.
  const loadId = useRef(0);

  const load = useCallback(async () => {
    if (!supabase || !keysId) return;
    const id = ++loadId.current;
    // Repeating tasks get their copies on the days shown (and the next two
    // weeks, for reminders) before the lists are read.
    const days = keysId.split("|").filter((k) => keyDate(k)).sort();
    const ranges: [string, string][] = [aheadRange()];
    if (days.length) ranges.push([days[0], days[days.length - 1]]);
    const repeatError = await fillRepeats(ranges).then(
      () => null,
      (e: Error) => e.message,
    );
    if (id !== loadId.current) return;
    const { data, error } = await supabase
      .from("tasks")
      .select(COLUMNS)
      .in("list_key", keysId.split("|"))
      .order("position");
    if (id !== loadId.current) return;
    if (error) setError(error.message);
    else if (repeatError) setError(`Couldn't add repeating tasks: ${repeatError}`);
    if (!error) {
      // The dragged task stays as it is locally (it may be previewed in
      // a list, or come from a week no longer shown).
      const keep = pinned.current && tasksRef.current.find((t) => t.id === pinned.current);
      const next = keep ? [...(data as Task[]).filter((t) => t.id !== keep.id), keep] : (data as Task[]);
      tasksRef.current = next;
      setTasks(next);
    }
    setLoading(false);
  }, [keysId]);

  useEffect(() => {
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
      tasksRef.current = [...tasksRef.current, task];
      setTasks((prev) => [...prev, task]);
      supabase
        ?.from("tasks")
        .insert(task)
        .then(({ error }) => error && fail(error.message));
    },
    [fail],
  );

  const updateTask = useCallback(
    (id: string, patch: TaskPatch) => {
      const old = tasksRef.current.find((t) => t.id === id);
      const full = withReminder(old, patch);
      const next = tasksRef.current.map((t) => (t.id === id ? { ...t, ...full } : t));
      tasksRef.current = next;
      setTasks(next);
      supabase
        ?.from("tasks")
        .update(full)
        .eq("id", id)
        .then(({ error }) => error && fail(error.message));
    },
    [fail],
  );

  const deleteTask = useCallback(
    (id: string) => {
      const task = tasksRef.current.find((t) => t.id === id);
      const files = task?.files ?? [];
      tasksRef.current = tasksRef.current.filter((t) => t.id !== id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      // A repeating task's day stays empty instead of getting a new copy.
      if (task?.series_id && task.series_date) {
        skipDay(task.series_id, task.series_date).catch((e: Error) => setError(e.message));
      }
      supabase
        ?.from("tasks")
        .delete()
        .eq("id", id)
        .then(({ error }) => {
          if (error) return fail(error.message);
          // Remove the task's attachments too, so they don't use up storage.
          if (files.length) {
            supabase!.storage
              .from(ATTACHMENTS_BUCKET)
              .remove(files.map((f) => f.path))
              .then(({ error }) => error && setError(error.message));
          }
        });
    },
    [fail],
  );

  const moveTo = useCallback(
    async (id: string, listKey: string) => {
      const task = tasksRef.current.find((t) => t.id === id);
      if (!task || task.list_key === listKey) return;
      let last: number;
      if (keysId.split("|").includes(listKey)) {
        // The target list is on screen, so its positions are known.
        last = Math.max(0, ...tasksRef.current.filter((t) => t.list_key === listKey).map((t) => t.position));
      } else {
        // Another week: ask the server for the list's last position.
        const { data, error } = await supabase!
          .from("tasks")
          .select("position")
          .eq("list_key", listKey)
          .order("position", { ascending: false })
          .limit(1);
        if (error) return fail(error.message);
        last = data[0]?.position ?? 0;
      }
      updateTask(id, { list_key: listKey, position: last + 1, ...untimedIfSomeday(listKey) });
    },
    [keysId, fail, updateTask],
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
    const next = tasksRef.current.map((t) => (t.id === id ? { ...moved, position } : t));
    tasksRef.current = next;
    setTasks(next);
  }, []);

  const saveMove = useCallback(
    (id: string, from: Task) => {
      const t = tasksRef.current.find((x) => x.id === id);
      if (!t || (t.list_key === from.list_key && t.position === from.position)) return;
      supabase
        ?.from("tasks")
        .update({
          list_key: t.list_key,
          position: t.position,
          start_time: t.start_time,
          end_time: t.end_time,
          ...withReminder(t, { list_key: t.list_key }),
        })
        .eq("id", id)
        .then(({ error }) => error && fail(error.message));
    },
    [fail],
  );

  const restore = useCallback((snapshot: Task[]) => {
    tasksRef.current = snapshot;
    setTasks(snapshot);
  }, []);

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
