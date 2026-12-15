"use client";

import type { Task } from "@/lib/tasks";
import styles from "./TaskMenu.module.css";

export type MenuChoice = "notes" | "color" | "move" | "delete";

/**
 * The ⋯ menu of a task. On desktop it drops down from the button (above it
 * when there's no room below); on phones it slides up from the bottom.
 */
export default function TaskMenu({
  task,
  anchor,
  onChoose,
  onClose,
}: {
  task: Task;
  anchor: DOMRect;
  onChoose: (choice: MenuChoice) => void;
  onClose: () => void;
}) {
  const below = anchor.bottom + 220 < window.innerHeight;
  const place: Record<string, string> = {
    "--menu-right": `${window.innerWidth - anchor.right}px`,
    ...(below
      ? { "--menu-top": `${anchor.bottom + 4}px` }
      : { "--menu-bottom": `${window.innerHeight - anchor.top + 4}px` }),
  };

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={styles.menu}
        style={place as React.CSSProperties}
        role="menu"
        aria-label="Task actions"
        onClick={(e) => e.stopPropagation()}
      >
        <p className={styles.taskText}>{task.text}</p>
        <button role="menuitem" className={styles.item} autoFocus onClick={() => onChoose("notes")}>
          <span className={styles.icon} aria-hidden>
            ≡
          </span>
          {task.notes || task.files?.length ? "Notes & files" : "Add notes or files"}
        </button>
        <button role="menuitem" className={styles.item} onClick={() => onChoose("color")}>
          <span className={styles.icon} aria-hidden>
            <span className={styles.dot} data-color={task.color ?? undefined} />
          </span>
          Color
        </button>
        <button role="menuitem" className={styles.item} onClick={() => onChoose("move")}>
          <span className={styles.icon} aria-hidden>
            →
          </span>
          Move to…
        </button>
        <button role="menuitem" className={`${styles.item} ${styles.danger}`} onClick={() => onChoose("delete")}>
          <span className={styles.icon} aria-hidden>
            ×
          </span>
          Delete
        </button>
      </div>
    </div>
  );
}
