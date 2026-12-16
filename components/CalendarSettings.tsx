"use client";

import { useState } from "react";
import { checkCalendar, useCalendars } from "@/lib/calendars";
import { TASK_COLORS } from "@/lib/tasks";
import { colorLabel, useSettings } from "@/lib/settings";
import styles from "./SettingsSheet.module.css";
import sheet from "./Sheet.module.css";

/** Settings: the calendars whose events show in the planner. */
export default function CalendarSettings() {
  const { calendars, addCalendar, updateCalendar, removeCalendar } = useCalendars();
  const { settings } = useSettings();
  const [adding, setAdding] = useState(false);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>("blue");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const add = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const found = await checkCalendar(url.trim());
      await addCalendar({ url: url.trim(), name: name.trim() || found.name || "Calendar", color });
      setAdding(false);
      setUrl("");
      setName("");
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const swatches = (value: string, onPick: (c: string) => void, label: string) => (
    <div className={styles.calColors} role="radiogroup" aria-label={label}>
      {TASK_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={colorLabel(settings, c)}
          title={colorLabel(settings, c)}
          className={`${styles.calSwatch} ${value === c ? styles.calSwatchOn : ""}`}
          data-color={c}
          onClick={() => onPick(c)}
        />
      ))}
    </div>
  );

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>
        Calendars<span className={styles.note}> · saved to your account</span>
      </legend>
      <p className={styles.hint}>
        Events from Google Calendar, iCloud, Outlook and others show (read-only) above your tasks.
      </p>

      {calendars.map((c) => (
        <div key={c.id} className={styles.calRow}>
          <div className={styles.calHead}>
            <span className={styles.calName}>{c.name}</span>
            {removing === c.id ? (
              <>
                <button className={`${styles.reset} ${styles.calDanger}`} onClick={() => removeCalendar(c.id)}>
                  Remove
                </button>
                <button className={styles.reset} onClick={() => setRemoving(null)}>
                  Keep
                </button>
              </>
            ) : (
              <button className={styles.reset} onClick={() => setRemoving(c.id)} aria-label={`Remove ${c.name}`}>
                Remove…
              </button>
            )}
          </div>
          {swatches(c.color, (color) => updateCalendar(c.id, { color }), `${c.name} color`)}
        </div>
      ))}

      {!adding ? (
        <div>
          <button className={sheet.cancel} onClick={() => setAdding(true)}>
            + Add a calendar
          </button>
        </div>
      ) : (
        <form
          className={styles.calForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (url.trim() && !busy) add();
          }}
        >
          <input
            className={styles.labelInput}
            aria-label="Calendar link"
            placeholder="Private iCal link (https://… or webcal://…)"
            value={url}
            autoFocus
            onChange={(e) => setUrl(e.target.value)}
          />
          <input
            className={styles.labelInput}
            aria-label="Calendar name"
            placeholder="Name (optional)"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {swatches(color, setColor, "New calendar color")}
          <details className={styles.calHelp}>
            <summary>Where do I find the link?</summary>
            <p>
              <strong>Google Calendar</strong> (on a computer): Settings → pick the calendar under “Settings for my
              calendars” → <em>Integrate calendar</em> → copy <em>Secret address in iCal format</em>.
            </p>
            <p>
              <strong>iCloud</strong>: in the Calendar app, share the calendar and turn on <em>Public Calendar</em>,
              then copy the link (webcal://…). Anyone with the link can see it, so keep it to yourself.
            </p>
            <p>
              <strong>Outlook</strong>: Settings → Calendar → <em>Shared calendars</em> → <em>Publish a calendar</em> →
              copy the ICS link.
            </p>
          </details>
          {problem && (
            <p className={sheet.errorText} role="alert">
              {problem}
            </p>
          )}
          <div className={sheet.buttonRow}>
            <button type="button" className={sheet.cancel} onClick={() => setAdding(false)}>
              Cancel
            </button>
            <button type="submit" className={sheet.primary} disabled={!url.trim() || busy}>
              {busy ? "Checking…" : "Add"}
            </button>
          </div>
        </form>
      )}
    </fieldset>
  );
}
