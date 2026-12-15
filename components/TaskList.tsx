"use client";

import { useRef, useState } from "react";
import type { Task, TaskActions } from "@/lib/tasks";
import styles from "./TaskList.module.css";

type Props = {
  listKey: string;
  tasks: Task[];
  /** The list is padded with empty lines up to this many rows. */
  minRows: number;
  actions: TaskActions;
};

/**
 * A notebook-style list. Click an empty line to add a task (Enter keeps
 * adding), click a task to edit it; clearing its text deletes it.
 */
export default function TaskList({ listKey, tasks, minRows, actions }: Props) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const used = tasks.length + (adding ? 1 : 0);
  const fillers = Math.max(minRows - used, 1); // always one empty line to click

  return (
    <ul className={styles.list}>
      {tasks.map((task) =>
        task.id === editingId ? (
          <li key={task.id} className={styles.row}>
            <TaskInput
              initial={task.text}
              onCommit={(text) => {
                if (!text) actions.deleteTask(task.id);
                else if (text !== task.text) actions.updateTask(task.id, { text });
                setEditingId(null);
              }}
              onCancel={() => setEditingId(null)}
            />
          </li>
        ) : (
          <TaskRow
            key={task.id}
            task={task}
            onEdit={() => {
              setAdding(false);
              setEditingId(task.id);
            }}
            actions={actions}
          />
        ),
      )}

      {adding && (
        <li className={styles.row}>
          <TaskInput
            initial=""
            keepOpenOnEnter
            onCommit={(text, viaEnter) => {
              if (text) actions.addTask(listKey, text);
              if (!text || !viaEnter) setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        </li>
      )}

      {Array.from({ length: fillers }, (_, i) => (
        <li
          key={`empty-${i}`}
          className={`${styles.row} ${styles.empty}`}
          onClick={() => {
            setEditingId(null);
            setAdding(true);
          }}
        />
      ))}
    </ul>
  );
}

function TaskRow({ task, onEdit, actions }: { task: Task; onEdit: () => void; actions: TaskActions }) {
  return (
    <li className={`${styles.row} ${styles.task} ${task.done ? styles.done : ""}`}>
      <span className={styles.text} onClick={onEdit} title={task.text}>
        {task.text}
      </span>
      <span className={styles.controls}>
        <button
          className={styles.iconButton}
          aria-label={task.done ? "Mark not done" : "Mark done"}
          onClick={() => actions.updateTask(task.id, { done: !task.done })}
        >
          {task.done ? "↺" : "✓"}
        </button>
        <button
          className={styles.iconButton}
          aria-label="Delete task"
          onClick={() => actions.deleteTask(task.id)}
        >
          ×
        </button>
      </span>
    </li>
  );
}

type InputProps = {
  initial: string;
  /** Called with the trimmed text; viaEnter is false when committed by blur. */
  onCommit: (text: string, viaEnter: boolean) => void;
  onCancel: () => void;
  /** Clear and stay focused after Enter, for typing several tasks in a row. */
  keepOpenOnEnter?: boolean;
};

function TaskInput({ initial, onCommit, onCancel, keepOpenOnEnter }: InputProps) {
  const [value, setValue] = useState(initial);
  // Set once Enter/Escape has handled the input, so the blur that follows
  // when it unmounts doesn't commit a second time.
  const finished = useRef(false);

  return (
    <input
      className={styles.input}
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const text = value.trim();
          if (keepOpenOnEnter && text) {
            setValue("");
            onCommit(text, true);
          } else {
            finished.current = true;
            onCommit(text, true);
          }
        } else if (e.key === "Escape") {
          finished.current = true;
          onCancel();
        }
      }}
      onBlur={() => {
        if (!finished.current) {
          finished.current = true;
          onCommit(value.trim(), false);
        }
      }}
    />
  );
}
