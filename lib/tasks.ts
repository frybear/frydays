"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

export type Task = {
  id: string;
  list_key: string;
  position: number;
  text: string;
  done: boolean;
};

export type TaskPatch = Partial<Pick<Task, "text" | "done" | "list_key" | "position">>;

export type TaskActions = {
  addTask: (listKey: string, text: string) => void;
  updateTask: (id: string, patch: TaskPatch) => void;
  deleteTask: (id: string) => void;
};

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

const COLUMNS = "id,list_key,position,text,done";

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
      const task: Task = { id: crypto.randomUUID(), list_key: listKey, position: last + 1, text, done: false };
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
      setTasks((prev) => prev.filter((t) => t.id !== id));
      supabase
        ?.from("tasks")
        .delete()
        .eq("id", id)
        .then(({ error }) => error && fail(error.message));
    },
    [fail],
  );

  const actions: TaskActions = { addTask, updateTask, deleteTask };
  return { tasks, loading, error, clearError: () => setError(null), actions };
}

/** Tasks of one list, in order. */
export function tasksIn(tasks: Task[], listKey: string): Task[] {
  return tasks.filter((t) => t.list_key === listKey).sort((a, b) => a.position - b.position);
}
