"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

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
};

export type TaskFile = {
  /** Storage path: "<user id>/<task id>/<unique>-<name>". */
  path: string;
  name: string;
  size: number;
  type: string;
};

export const ATTACHMENTS_BUCKET = "attachments";

export type TaskPatch = Partial<Pick<Task, "text" | "done" | "list_key" | "position" | "color" | "notes" | "files">>;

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
};

/**
 * Task colors. Tasks store the name; the actual shades live in globals.css
 * (light and dark), so the palette can be restyled without touching data.
 */
export const TASK_COLORS = ["red", "orange", "yellow", "green", "blue", "purple", "gray"] as const;

export const SOMEDAY_LISTS = [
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

const COLUMNS = "id,list_key,position,text,done,color,notes,files";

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

  const load = useCallback(async () => {
    if (!supabase || !keysId) return;
    const { data, error } = await supabase
      .from("tasks")
      .select(COLUMNS)
      .in("list_key", keysId.split("|"))
      .order("position");
    if (error) setError(error.message);
    else setTasks(data as Task[]);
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
      const task: Task = { id: crypto.randomUUID(), list_key: listKey, position: last + 1, text, done: false, color: null, notes: null, files: [] };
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
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      supabase
        ?.from("tasks")
        .update(patch)
        .eq("id", id)
        .then(({ error }) => error && fail(error.message));
    },
    [fail],
  );

  const deleteTask = useCallback(
    (id: string) => {
      const files = tasksRef.current.find((t) => t.id === id)?.files ?? [];
      setTasks((prev) => prev.filter((t) => t.id !== id));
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
      updateTask(id, { list_key: listKey, position: last + 1 });
    },
    [keysId, fail, updateTask],
  );

  const previewMove = useCallback((id: string, listKey: string, index: number) => {
    const others = tasksIn(
      tasksRef.current.filter((t) => t.id !== id),
      listKey,
    );
    const before = others[index - 1]?.position;
    const after = others[index]?.position;
    const position =
      before === undefined
        ? after === undefined
          ? 1
          : after - 1
        : after === undefined
          ? before + 1
          : (before + after) / 2;
    const next = tasksRef.current.map((t) => (t.id === id ? { ...t, list_key: listKey, position } : t));
    tasksRef.current = next;
    setTasks(next);
  }, []);

  const saveMove = useCallback(
    (id: string, from: Task) => {
      const t = tasksRef.current.find((x) => x.id === id);
      if (!t || (t.list_key === from.list_key && t.position === from.position)) return;
      supabase
        ?.from("tasks")
        .update({ list_key: t.list_key, position: t.position })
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
  const moves: TaskMoves = { previewMove, saveMove, restore };
  return { tasks, loading, error, clearError: () => setError(null), actions, moves };
}

/** Parses a day's list key back into a local date (null for someday lists). */
export function keyDate(listKey: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(listKey);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** Tasks of one list, in order. */
export function tasksIn(tasks: Task[], listKey: string): Task[] {
  return tasks.filter((t) => t.list_key === listKey).sort((a, b) => a.position - b.position);
}
