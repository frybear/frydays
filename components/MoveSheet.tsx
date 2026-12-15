"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { addDays } from "@/lib/dates";
import { SOMEDAY_LISTS, dateKey, keyDate, type Task, type TaskActions } from "@/lib/tasks";
import styles from "./MoveSheet.module.css";

const MoveContext = createContext<(task: Task) => void>(() => {});

/** Opens the "Move to…" panel for a task. */
export const useMoveTask = () => useContext(MoveContext);

function describe(listKey: string): string {
  const d = keyDate(listKey);
  if (d) return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  return SOMEDAY_LISTS.find((l) => l.key === listKey)?.name ?? listKey;
}

/**
 * Provides the "Move to…" panel: quick choices (today, tomorrow, a week
 * later), any date, or a someday list. Shows a short confirmation after.
 */
export function MoveProvider({
  actions,
  today,
  children,
}: {
  actions: TaskActions;
  today: Date | null;
  children: React.ReactNode;
}) {
  const [task, setTask] = useState<Task | null>(null);
  const [picked, setPicked] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!task) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setTask(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [task]);

  function open(t: Task) {
    setPicked(keyDate(t.list_key) ? t.list_key : today ? dateKey(today) : "");
    setTask(t);
  }

  function move(listKey: string) {
    if (!task) return;
    if (listKey !== task.list_key) {
      actions.moveTo(task.id, listKey);
      setNotice(`Moved to ${describe(listKey)}`);
    }
    setTask(null);
  }

  const base = (task && keyDate(task.list_key)) || today;
  const quick =
    today && base
      ? [
          { label: "Today", key: dateKey(today) },
          { label: "Tomorrow", key: dateKey(addDays(today, 1)) },
          { label: "Next week", key: dateKey(addDays(base, 7)) },
        ]
      : [];

  return (
    <MoveContext.Provider value={open}>
      {children}

      {task && (
        <div className={styles.backdrop} onClick={() => setTask(null)}>
          <div
            className={styles.sheet}
            role="dialog"
            aria-modal="true"
            aria-label="Move task"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.header}>
              <h2 className={styles.title}>Move to…</h2>
              <p className={styles.taskText}>{task.text}</p>
            </div>

            <div className={styles.chips}>
              {quick.map((q) => (
                <button
                  key={q.label}
                  className={styles.chip}
                  disabled={q.key === task.list_key}
                  onClick={() => move(q.key)}
                >
                  {q.label}
                  <span className={styles.chipSub}>{describe(q.key)}</span>
                </button>
              ))}
            </div>

            <div className={styles.pickRow}>
              <input
                className={styles.date}
                type="date"
                aria-label="Pick a date"
                value={picked}
                onChange={(e) => setPicked(e.target.value)}
              />
              <button
                className={styles.primary}
                disabled={!picked || picked === task.list_key}
                onClick={() => move(picked)}
              >
                Move
              </button>
            </div>

            <div className={styles.chips}>
              {SOMEDAY_LISTS.map((l) => (
                <button
                  key={l.key}
                  className={styles.chip}
                  disabled={l.key === task.list_key}
                  onClick={() => move(l.key)}
                >
                  {l.name}
                </button>
              ))}
            </div>

            <button className={styles.cancel} onClick={() => setTask(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className={styles.notice} role="status">
          {notice}
        </div>
      )}
    </MoveContext.Provider>
  );
}
