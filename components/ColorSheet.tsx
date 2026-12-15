"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { TASK_COLORS, type Task, type TaskActions } from "@/lib/tasks";
import sheet from "./MoveSheet.module.css";
import styles from "./ColorSheet.module.css";

const ColorContext = createContext<(task: Task) => void>(() => {});

/** Opens the color picker for a task. */
export const useColorTask = () => useContext(ColorContext);

/** Provides the color picker panel: a row of swatches plus "none". */
export function ColorProvider({ actions, children }: { actions: TaskActions; children: React.ReactNode }) {
  const [task, setTask] = useState<Task | null>(null);

  useEffect(() => {
    if (!task) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setTask(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [task]);

  function choose(color: string | null) {
    if (task && color !== task.color) actions.updateTask(task.id, { color });
    setTask(null);
  }

  return (
    <ColorContext.Provider value={setTask}>
      {children}

      {task && (
        <div className={sheet.backdrop} onClick={() => setTask(null)}>
          <div
            className={sheet.sheet}
            role="dialog"
            aria-modal="true"
            aria-label="Task color"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={sheet.header}>
              <h2 className={sheet.title}>Color</h2>
              <p className={sheet.taskText}>{task.text}</p>
            </div>

            <div className={styles.swatches}>
              <button
                className={`${styles.swatch} ${styles.none} ${task.color === null ? styles.current : ""}`}
                aria-label="No color"
                aria-pressed={task.color === null}
                onClick={() => choose(null)}
              />
              {TASK_COLORS.map((c) => (
                <button
                  key={c}
                  data-color={c}
                  className={`${styles.swatch} ${task.color === c ? styles.current : ""}`}
                  aria-label={c}
                  aria-pressed={task.color === c}
                  onClick={() => choose(c)}
                />
              ))}
            </div>

            <button className={sheet.cancel} onClick={() => setTask(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </ColorContext.Provider>
  );
}
