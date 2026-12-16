"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { keyDate, type Task, type TaskActions } from "@/lib/tasks";
import { formatRange, parseLeadingTime } from "@/lib/time";
import { useSettings } from "@/lib/settings";
import { useSelection } from "./Selection";
import { useTaskPanels } from "./TaskPanels";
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
  const shown = useShownTasks(tasks);

  const used = shown.length + (adding ? 1 : 0);
  const fillers = Math.max(minRows - used, 1); // always one empty line to click
  const drop: DropData = { type: "list", listKey };
  const { setNodeRef } = useDroppable({ id: `list:${listKey}`, data: drop });

  return (
    <ul className={styles.list} ref={setNodeRef}>
      {shown.map(({ task, leaving }) =>
        task.id === editingId ? (
          <li key={task.id} className={styles.row}>
            <TaskInput
              initial={task.text}
              onCommit={(text) => {
                const timed = keyDate(task.list_key)
                  ? parseLeadingTime(text)
                  : null;
                if (!text) actions.deleteTask(task.id);
                else if (timed)
                  actions.updateTask(task.id, {
                    text: timed.rest,
                    start_time: timed.time,
                    end_time: null,
                  });
                else if (text !== task.text)
                  actions.updateTask(task.id, { text });
                setEditingId(null);
              }}
              onCancel={() => setEditingId(null)}
            />
          </li>
        ) : (
          <TaskRow
            key={task.id}
            task={task}
            leaving={leaving}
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

/**
 * The tasks to show. With "hide completed tasks" on, a completed task is
 * left out, but one checked off here stays a moment (leaving: fading out)
 * so you see it happen.
 */
function useShownTasks(tasks: Task[]): { task: Task; leaving: boolean }[] {
  const { settings } = useSettings();
  const seenOpen = useRef(new Set<string>());
  const [leaving, setLeaving] = useState<string[]>([]);

  // Before paint, so a just-completed task never blinks out and back.
  useLayoutEffect(() => {
    const done = tasks
      .filter((t) => t.done && seenOpen.current.has(t.id))
      .map((t) => t.id);
    seenOpen.current = new Set(tasks.filter((t) => !t.done).map((t) => t.id));
    if (!settings.hideDone || done.length === 0) return;
    setLeaving((l) => [...l, ...done]);
    // Not cleared when the tasks change again (a save's reply re-renders
    // them), or the task would never leave.
    setTimeout(
      () => setLeaving((l) => l.filter((id) => !done.includes(id))),
      LEAVE_MS,
    );
  }, [tasks, settings.hideDone]);

  if (!settings.hideDone)
    return tasks.map((task) => ({ task, leaving: false }));
  return tasks
    .filter((t) => !t.done || leaving.includes(t.id))
    .map((task) => ({ task, leaving: task.done }));
}

const LEAVE_MS = 1300;

function TaskRow({
  task,
  leaving = false,
  onEdit,
  actions,
}: {
  task: Task;
  leaving?: boolean;
  onEdit: () => void;
  actions: TaskActions;
}) {
  // The row is both draggable and a drop target (dropping onto a task
  // places the dragged one above or below it).
  const drop: DropData = { type: "task", listKey: task.list_key };
  const drag = useDraggable({ id: task.id });
  const { setNodeRef: setDropRef } = useDroppable({ id: task.id, data: drop });
  const { selectedId, select } = useSelection();
  const { openMenu, openNotes } = useTaskPanels();
  const selected = selectedId === task.id;
  // Double-tap detection done by hand: mobile browsers don't reliably send
  // dblclick, but they do send a click per tap.
  const lastTap = useRef(0);
  // The check pops in only when the task is checked off here, not every
  // time a completed task is shown.
  const wasDone = useRef(task.done);
  const justDone = task.done && !wasDone.current;
  useEffect(() => {
    wasDone.current = task.done;
  }, [task.done]);
  // "edit": a single tap edits and the buttons are always shown.
  const { settings } = useSettings();
  const tapEdits = settings.taskTap === "edit";
  const circles = settings.doneStyle === "circles";

  function onTap() {
    if (tapEdits) {
      onEdit();
      return;
    }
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
      } ${leaving ? styles.leaving : ""} ${tapEdits ? styles.alwaysControls : ""} ${drag.isDragging ? styles.placeholder : ""} ${
        isCatTask(task.text) && !drag.isDragging ? styles.cat : ""
      }`}
    >
      {/*
        While dragged, the row is only the gap where the task will land, so
        it renders empty. Its content is added back on drop (rather than
        hidden and shown with CSS, which some browsers failed to repaint,
        leaving the text invisible after a move).
      */}
      {!drag.isDragging && (
        <>
          {isCatTask(task.text) && <CatEars />}
          {circles ? (
            <button
              className={styles.circle}
              aria-label={task.done ? "Mark not done" : "Mark done"}
              onClick={(e) => {
                e.stopPropagation();
                actions.updateTask(task.id, { done: !task.done });
              }}
            >
              {task.done ? <DoneMark pop={justDone} /> : <OpenMark />}
            </button>
          ) : (
            task.done && <DoneMark pop={justDone} />
          )}
          <span className={styles.text} title={task.text}>
            {task.start_time && (
              <span className={styles.time}>
                {task.remind_offset !== null && !task.done && (
                  <span
                    className={styles.bell}
                    role="img"
                    aria-label="Reminder set"
                  >
                    <BellIcon />
                  </span>
                )}
                {formatRange(task.start_time, task.end_time)}
              </span>
            )}
            {task.series_id && (
              <span
                className={styles.repeat}
                role="img"
                aria-label="Repeats"
                title="Repeats (⋯ → Repeat… to change)"
              >
                <RepeatIcon />
              </span>
            )}
            {task.text}
            {isCatTask(task.text) && <CatTail />}
          </span>
          {(task.notes || task.files?.length > 0) && (
            <button
              className={`${styles.iconButton} ${styles.noteIcon}`}
              aria-label={
                task.files?.length
                  ? `Notes and ${task.files.length} file(s)`
                  : "Notes"
              }
              title={[
                task.notes,
                task.files?.length
                  ? `${task.files.length} file(s) attached`
                  : "",
              ]
                .filter(Boolean)
                .join("\n\n")}
              onClick={(e) => {
                e.stopPropagation();
                select(null);
                openNotes(task);
              }}
            >
              {task.notes && <NotesIcon />}
              {task.files?.length > 0 && <ClipIcon />}
            </button>
          )}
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
              aria-label="More actions"
              aria-haspopup="menu"
              onClick={(e) => {
                e.stopPropagation();
                select(null);
                openMenu(task, e.currentTarget.getBoundingClientRect());
              }}
            >
              ⋯
            </button>
          </span>
        </>
      )}
    </li>
  );
}

/** Three short lines: the task has notes. */
function NotesIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
      <path
        d="M2 3.5h10M2 7h10M2 10.5h6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** A green check in a circle at the start of a completed task. */
export function DoneMark({ pop = false }: { pop?: boolean }) {
  return (
    <span
      className={`${styles.doneMark} ${pop ? styles.donePop : ""}`}
      role="img"
      aria-label="Done"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
        <circle cx="8" cy="8" r="8" fill="var(--done)" />
        <path
          d="M4.6 8.3l2.2 2.2 4.6-4.8"
          fill="none"
          stroke="#fff"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/** The empty circle in front of an open task (the "Circles" style). */
function OpenMark() {
  return (
    <span className={styles.doneMark} aria-hidden>
      <svg width="16" height="16" viewBox="0 0 16 16">
        <circle
          cx="8"
          cy="8"
          r="7"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>
    </span>
  );
}

/** A task about a cat (the word on its own: "cat", "cats", "cat's"; not "catalog"). */
export const isCatTask = (text: string) => /\bcats?\b/i.test(text);

/** Two pointed ears peeking up from a cat task's top-left corner. */
export function CatEars() {
  const ear = (
    <svg width="14" height="13" viewBox="0 0 11 10" aria-hidden>
      <path
        d="M0.8 9.6L4.6 0.8Q5.5 -0.6 6.4 0.8L10.2 9.6Z"
        fill="var(--cat-fur)"
      />
      <path d="M3.2 9.4L5.2 4Q5.5 3.3 5.8 4L7.8 9.4Z" fill="#f4a7b9" />
    </svg>
  );
  return (
    <span className={styles.catEars} aria-hidden>
      <span className={`${styles.catEar} ${styles.catEarLeft}`}>{ear}</span>
      <span className={`${styles.catEar} ${styles.catEarRight}`}>{ear}</span>
    </span>
  );
}

/** A curly tail at the end of a cat task's text, and a little trail of paw prints. */
export function CatTail() {
  const paw = (x: number, y: number, turn: number) => (
    <g transform={`translate(${x} ${y}) rotate(${turn} 5 5)`}>
      <ellipse cx="5" cy="6.6" rx="3" ry="2.5" />
      <circle cx="1.6" cy="3" r="1.1" />
      <circle cx="4" cy="1.5" r="1.1" />
      <circle cx="6.6" cy="1.6" r="1.1" />
      <circle cx="8.6" cy="3.2" r="1.1" />
    </g>
  );
  return (
    <>
      <span className={styles.catTail} aria-hidden>
        <svg width="18" height="14" viewBox="0 0 18 14">
          <path
            d="M1 11.5Q7 13.5 10.5 8.5Q13.5 4 11 2.2Q9 1 8.6 3.4"
            fill="none"
            stroke="var(--cat-fur)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className={styles.catPaws} aria-hidden>
        <svg width="26" height="14" viewBox="0 0 26 14" fill="currentColor">
          {paw(0, 4, 70)}
          {paw(13, 0, 100)}
        </svg>
      </span>
    </>
  );
}

/** Two arrows going round: a repeating task. */
function RepeatIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
      <path
        d="M2 5.2A4 4 0 0 1 9.3 3.4M10 6.8a4 4 0 0 1-7.3 1.8M9.6 1.4v2.3H7.3M2.4 10.6V8.3h2.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A small bell: the task has a reminder. */
function BellIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
      <path
        d="M6 1.5a3 3 0 0 0-3 3v2.2L2 8.5h8L9 6.7V4.5a3 3 0 0 0-3-3ZM4.8 10a1.2 1.2 0 0 0 2.4 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A paperclip: the task has attached files. */
function ClipIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
      <path
        d="M9.5 4.5 5.2 8.8a1.1 1.1 0 0 0 1.6 1.6l4.6-4.6a2.3 2.3 0 0 0-3.2-3.2L3.5 7.3a3.4 3.4 0 0 0 4.8 4.8l3.2-3.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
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

function TaskInput({
  initial,
  onCommit,
  onCancel,
  keepOpenOnEnter,
}: InputProps) {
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
