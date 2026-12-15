"use client";

import { useRef, useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import type { Task, TaskActions } from "@/lib/tasks";
import { useColorTask } from "./ColorSheet";
import { useMoveTask } from "./MoveSheet";
import { useSelection } from "./Selection";
import type { DropData } from "./TaskDnd";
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
 * adding). Click a task to select it (showing its buttons), double-click
 * or double-tap to edit it; clearing its text deletes it.
 */
export default function TaskList({ listKey, tasks, minRows, actions }: Props) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const used = tasks.length + (adding ? 1 : 0);
  const fillers = Math.max(minRows - used, 1); // always one empty line to click
  const drop: DropData = { type: "list", listKey };
  const { setNodeRef } = useDroppable({ id: `list:${listKey}`, data: drop });

  return (
    <ul className={styles.list} ref={setNodeRef}>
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
  // The row is both draggable and a drop target (dropping onto a task
  // places the dragged one above or below it).
  const drop: DropData = { type: "task", listKey: task.list_key };
  const drag = useDraggable({ id: task.id });
  const { setNodeRef: setDropRef } = useDroppable({ id: task.id, data: drop });
  const { selectedId, select } = useSelection();
  const openMove = useMoveTask();
  const openColor = useColorTask();
  const selected = selectedId === task.id;
  // Double-tap detection done by hand: mobile browsers don't reliably send
  // dblclick, but they do send a click per tap.
  const lastTap = useRef(0);

  function onTap() {
    const now = Date.now();
    if (now - lastTap.current < 400) {
      lastTap.current = 0;
      select(null);
      onEdit();
    } else {
      lastTap.current = now;
      select(task.id);
    }
  }

  return (
    <li
      ref={(el) => {
        drag.setNodeRef(el);
        setDropRef(el);
      }}
      {...drag.attributes}
      {...drag.listeners}
      data-task-id={task.id}
      data-color={task.color ?? undefined}
      onClick={onTap}
      onKeyDown={(e) => {
        if (e.key === "Enter") onEdit();
      }}
      className={`${styles.row} ${styles.task} ${task.done ? styles.done : ""} ${
        task.color ? styles.colored : ""
      } ${
        selected ? styles.selected : ""
      } ${drag.isDragging ? styles.placeholder : ""}`}
    >
      <span className={styles.text} title={task.text}>
        {task.text}
      </span>
      <span className={styles.controls}>
        <button
          className={styles.iconButton}
          aria-label={task.done ? "Mark not done" : "Mark done"}
          onClick={(e) => {
            e.stopPropagation();
            actions.updateTask(task.id, { done: !task.done });
          }}
        >
          {task.done ? "↺" : "✓"}
        </button>
        <button
          className={styles.iconButton}
          aria-label="Color"
          onClick={(e) => {
            e.stopPropagation();
            select(null);
            openColor(task);
          }}
        >
          <span className={styles.colorDot} data-color={task.color ?? undefined} />
        </button>
        <button
          className={styles.iconButton}
          aria-label="Move to…"
          onClick={(e) => {
            e.stopPropagation();
            select(null);
            openMove(task);
          }}
        >
          →
        </button>
        <button
          className={styles.iconButton}
          aria-label="Delete task"
          onClick={(e) => {
            e.stopPropagation();
            actions.deleteTask(task.id);
          }}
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
