"use client";

import { useState } from "react";
import type { Task } from "@/lib/tasks";
import Sheet from "./Sheet";
import styles from "./Sheet.module.css";

/**
 * Edit a task's notes. Save (or Ctrl/Cmd+Enter, or clicking outside) keeps
 * the text; Cancel and Escape discard it. Empty notes are stored as none.
 */
export default function NotesSheet({
  task,
  onSave,
  onClose,
}: {
  task: Task;
  onSave: (notes: string | null) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(task.notes ?? "");
  const save = () => {
    const notes = value.trim() ? value.replace(/\s+$/, "") : null;
    if (notes !== task.notes) onSave(notes);
    onClose();
  };

  return (
    <Sheet label="Task notes" title="Notes" subtitle={task.text} onDismiss={save}>
      <textarea
        className={styles.notes}
        autoFocus
        rows={7}
        placeholder="Add details, links, a checklist…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
        }}
      />
      <div className={styles.buttonRow}>
        <button className={styles.cancel} onClick={onClose}>
          Cancel
        </button>
        <button className={styles.primary} onClick={save}>
          Save
        </button>
      </div>
    </Sheet>
  );
}
