"use client";

import { useState } from "react";
import { hhmm } from "@/lib/time";
import type { Task, TaskPatch } from "@/lib/tasks";
import Sheet from "./Sheet";
import styles from "./Sheet.module.css";

const QUICK = ["09:00", "12:00", "15:00", "18:00"];

/** Set or clear a task's start time and optional end time. */
export default function TimeSheet({
  task,
  onSave,
  onClose,
}: {
  task: Task;
  onSave: (patch: TaskPatch) => void;
  onClose: () => void;
}) {
  const [start, setStart] = useState(hhmm(task.start_time));
  const [end, setEnd] = useState(hhmm(task.end_time));
  const endInvalid = !!start && !!end && end <= start;

  const save = (s = start, e = end) => {
    onSave({ start_time: s || null, end_time: s && e && e > s ? e : null });
    onClose();
  };

  return (
    <Sheet label="Task time" title="Time" subtitle={task.text} onDismiss={onClose}>
      <div className={styles.timeRow}>
        <label className={styles.timeField}>
          Start
          <input
            className={styles.date}
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            autoFocus
          />
        </label>
        <label className={styles.timeField}>
          End
          <input
            className={styles.date}
            type="time"
            value={end}
            disabled={!start}
            aria-label="End time (optional)"
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      </div>
      {endInvalid && <p className={styles.errorText}>The end time must be after the start.</p>}

      <div className={styles.chips}>
        {QUICK.map((t) => (
          <button key={t} className={styles.chip} onClick={() => save(t, "")}>
            {new Date(`2000-01-01T${t}`).toLocaleTimeString(undefined, { hour: "numeric" })}
          </button>
        ))}
      </div>

      <div className={styles.buttonRow}>
        {task.start_time && (
          <button className={`${styles.cancel} ${styles.attach}`} onClick={() => save("", "")}>
            Remove time
          </button>
        )}
        <button className={styles.cancel} onClick={onClose}>
          Cancel
        </button>
        <button className={styles.primary} disabled={!start || endInvalid} onClick={() => save()}>
          Save
        </button>
      </div>
    </Sheet>
  );
}
