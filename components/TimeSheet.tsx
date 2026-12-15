"use client";

import { useState } from "react";
import { hhmm } from "@/lib/time";
import type { Task, TaskPatch } from "@/lib/tasks";
import Sheet from "./Sheet";
import styles from "./Sheet.module.css";

const QUICK = ["09:00", "12:00", "15:00", "18:00"];

/** Reminder choices: minutes before the start time. */
export const REMINDERS: { minutes: number; label: string }[] = [
  { minutes: 0, label: "At start time" },
  { minutes: 5, label: "5 minutes before" },
  { minutes: 10, label: "10 minutes before" },
  { minutes: 15, label: "15 minutes before" },
  { minutes: 30, label: "30 minutes before" },
  { minutes: 60, label: "1 hour before" },
  { minutes: 1440, label: "1 day before" },
];

/**
 * Set or clear a task's start time, optional end time and reminder.
 * notificationsOn says whether this device gets notifications, to hint
 * at turning them on when a reminder is chosen.
 */
export default function TimeSheet({
  task,
  notificationsOn,
  onSave,
  onClose,
}: {
  task: Task;
  notificationsOn: boolean;
  onSave: (patch: TaskPatch) => void;
  onClose: () => void;
}) {
  const [start, setStart] = useState(hhmm(task.start_time));
  const [end, setEnd] = useState(hhmm(task.end_time));
  const [remind, setRemind] = useState(task.remind_offset === null ? "" : String(task.remind_offset));
  const endInvalid = !!start && !!end && end <= start;

  const save = (s = start, e = end) => {
    onSave({
      start_time: s || null,
      end_time: s && e && e > s ? e : null,
      remind_offset: s && remind !== "" ? Number(remind) : null,
    });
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

      <label className={styles.timeField}>
        Reminder
        <select
          className={styles.date}
          value={remind}
          disabled={!start}
          onChange={(e) => setRemind(e.target.value)}
        >
          <option value="">None</option>
          {REMINDERS.map((r) => (
            <option key={r.minutes} value={r.minutes}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      {remind !== "" && !notificationsOn && (
        <p className={styles.hint}>Turn on notifications for this device with the 🔔 button at the top to get it.</p>
      )}

      <div className={styles.chips}>
        {QUICK.map((t) => (
          <button key={t} className={styles.chip} onClick={() => save(t, "")} title="Save with this start time">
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
