"use client";

import { TASK_COLORS, type Task } from "@/lib/tasks";
import { colorLabel, useSettings } from "@/lib/settings";
import Sheet from "./Sheet";
import sheet from "./Sheet.module.css";
import styles from "./ColorSheet.module.css";

/** Color picker: each color with its name (see Settings), plus "no color". */
export default function ColorSheet({
  task,
  onChoose,
  onClose,
}: {
  task: Task;
  onChoose: (color: string | null) => void;
  onClose: () => void;
}) {
  const { settings } = useSettings();
  return (
    <Sheet label="Task color" title="Color" subtitle={task.text} onDismiss={onClose}>
      <div className={styles.choices}>
        <button
          className={`${styles.choice} ${task.color === null ? styles.current : ""}`}
          aria-pressed={task.color === null}
          onClick={() => onChoose(null)}
        >
          <span className={`${styles.swatch} ${styles.none}`} aria-hidden />
          No color
        </button>
        {TASK_COLORS.map((c) => (
          <button
            key={c}
            className={`${styles.choice} ${task.color === c ? styles.current : ""}`}
            aria-pressed={task.color === c}
            onClick={() => onChoose(c)}
          >
            <span className={styles.swatch} data-color={c} aria-hidden />
            {colorLabel(settings, c)}
          </button>
        ))}
      </div>
      <button className={sheet.cancel} onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}
