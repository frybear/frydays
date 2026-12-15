"use client";

import { useSettings, type Settings } from "@/lib/settings";
import Sheet from "./Sheet";
import sheet from "./Sheet.module.css";
import styles from "./SettingsSheet.module.css";

const TAP_OPTIONS: { value: Settings["taskTap"]; title: string; detail: string }[] = [
  {
    value: "edit",
    title: "Edit it",
    detail: "A single click or tap edits the task. Its ✓ and ⋯ buttons are always shown.",
  },
  {
    value: "select",
    title: "Select it first",
    detail: "A tap selects the task and shows its buttons; a double click or tap edits it.",
  },
];

/** Per-device preferences. Changes apply immediately. */
export default function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { settings, update } = useSettings();

  return (
    <Sheet label="Settings" title="Settings" subtitle="Saved on this device" onDismiss={onClose}>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>Tapping a task</legend>
        {TAP_OPTIONS.map((o) => (
          <label key={o.value} className={`${styles.option} ${settings.taskTap === o.value ? styles.chosen : ""}`}>
            <input
              type="radio"
              name="taskTap"
              value={o.value}
              checked={settings.taskTap === o.value}
              onChange={() => update({ taskTap: o.value })}
            />
            <span>
              <span className={styles.title}>{o.title}</span>
              <span className={styles.detail}>{o.detail}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className={sheet.buttonRow}>
        <button className={sheet.primary} onClick={onClose}>
          Done
        </button>
      </div>
    </Sheet>
  );
}
