"use client";

import { useState } from "react";
import { addDays } from "@/lib/dates";
import { dateKey, keyDate, type Task } from "@/lib/tasks";
import { useLists, type List } from "@/lib/lists";
import Sheet from "./Sheet";
import styles from "./Sheet.module.css";

/** A list key as people read it: "Wed, Dec 16" or "Ideas". */
export function describeList(listKey: string, lists: List[]): string {
  const d = keyDate(listKey);
  if (d) return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  return lists.find((l) => l.key === listKey)?.name ?? listKey;
}

/** "Move to…": today, tomorrow, a week later, any date, or a someday list. */
export default function MoveSheet({
  task,
  today,
  onMove,
  onClose,
}: {
  task: Task;
  today: Date;
  onMove: (listKey: string) => void;
  onClose: () => void;
}) {
  const { lists } = useLists();
  const [picked, setPicked] = useState(keyDate(task.list_key) ? task.list_key : dateKey(today));
  const base = keyDate(task.list_key) ?? today;
  const quick = [
    { label: "Today", key: dateKey(today) },
    { label: "Tomorrow", key: dateKey(addDays(today, 1)) },
    { label: "Next week", key: dateKey(addDays(base, 7)) },
  ];

  return (
    <Sheet label="Move task" title="Move to…" subtitle={task.text} onDismiss={onClose}>
      <div className={styles.chips}>
        {quick.map((q) => (
          <button
            key={q.label}
            className={styles.chip}
            disabled={q.key === task.list_key}
            onClick={() => onMove(q.key)}
          >
            {q.label}
            <span className={styles.chipSub}>{describeList(q.key, lists)}</span>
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
          onClick={() => onMove(picked)}
        >
          Move
        </button>
      </div>

      <div className={styles.chips}>
        {lists.map((l) => (
          <button
            key={l.key}
            className={styles.chip}
            disabled={l.key === task.list_key}
            onClick={() => onMove(l.key)}
          >
            {l.name}
          </button>
        ))}
      </div>

      <button className={styles.cancel} onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}
