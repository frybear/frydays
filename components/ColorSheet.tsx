"use client";

import { TASK_COLORS, type Task } from "@/lib/tasks";
import Sheet from "./Sheet";
import sheet from "./Sheet.module.css";
import styles from "./ColorSheet.module.css";

/** Color picker: a row of swatches plus "no color". */
export default function ColorSheet({
  task,
  onChoose,
  onClose,
}: {
  task: Task;
  onChoose: (color: string | null) => void;
  onClose: () => void;
}) {
  return (
    <Sheet label="Task color" title="Color" subtitle={task.text} onDismiss={onClose}>
      <div className={styles.swatches}>
        <button
          className={`${styles.swatch} ${styles.none} ${task.color === null ? styles.current : ""}`}
          aria-label="No color"
          aria-pressed={task.color === null}
          onClick={() => onChoose(null)}
        />
        {TASK_COLORS.map((c) => (
          <button
            key={c}
            data-color={c}
            className={`${styles.swatch} ${task.color === c ? styles.current : ""}`}
            aria-label={c}
            aria-pressed={task.color === c}
            onClick={() => onChoose(c)}
          />
        ))}
      </div>
      <button className={sheet.cancel} onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}
