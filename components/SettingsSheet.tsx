"use client";

import { useEffect, useRef, useState } from "react";
import { COATS, CURSORS, DONE_STYLES, DEFAULT_COLORS, DEFAULT_LABELS, DEFAULT_FADE, DEFAULT_TINT, FONTS, THEMES, WALLPAPERS, useSettings, type Settings, type TaskColorName } from "@/lib/settings";
import { TASK_COLORS } from "@/lib/tasks";
import { legSvg } from "@/lib/appearance";
import { clearWallpaper, loadWallpaper, saveWallpaper, showWallpaper } from "@/lib/wallpaper";
import CalendarSettings from "./CalendarSettings";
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

const PHONE_OPTIONS: { value: Settings["phoneView"]; title: string; detail: string }[] = [
  {
    value: "week",
    title: "All days",
    detail: "The whole week, one day under another. Swipe or use the arrows to change week.",
  },
  {
    value: "day",
    title: "One day at a time",
    detail: "Less clutter. Swipe left or right, or use the arrows, to change day.",
  },
];

const SHOW_DONE_OPTIONS: { value: "show" | "hide"; title: string; detail: string }[] = [
  { value: "show", title: "Show", detail: "Completed tasks stay in their day or list." },
  { value: "hide", title: "Hide", detail: "A task disappears a moment after you check it off. Switch back to Show to see them again." },
];

/** A group of radio-button cards for one setting. */
function Choice<T extends string>({
  legend,
  note,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  note?: string;
  name: string;
  options: { value: T; title: string; detail: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>
        {legend}
        {note && <span className={styles.note}> · {note}</span>}
      </legend>
      {options.map((o) => (
        <label key={o.value} className={`${styles.option} ${value === o.value ? styles.chosen : ""}`}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>
            <span className={styles.title}>{o.title}</span>
            <span className={styles.detail}>{o.detail}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** Per-device preferences. Changes apply immediately. */
export default function SettingsSheet({ onClose, onBackup }: { onClose: () => void; onBackup: () => void }) {
  const { settings, update } = useSettings();

  return (
    <Sheet label="Settings" title="Settings" subtitle="Saved on this device" onDismiss={onClose}>
      <Themes />

      <Wallpaper />

      <Choice
        legend="Tapping a task"
        name="taskTap"
        options={TAP_OPTIONS}
        value={settings.taskTap}
        onChange={(v) => update({ taskTap: v })}
      />
      <Choice
        legend="Phone layout"
        note="screens up to 700px wide"
        name="phoneView"
        options={PHONE_OPTIONS}
        value={settings.phoneView}
        onChange={(v) => update({ phoneView: v })}
      />

      <Choice
        legend="Completed tasks"
        name="doneStyle"
        options={[...DONE_STYLES]}
        value={settings.doneStyle}
        onChange={(v) => update({ doneStyle: v })}
      />
      <Choice
        legend="Show completed tasks"
        name="hideDone"
        options={SHOW_DONE_OPTIONS}
        value={settings.hideDone ? "hide" : "show"}
        onChange={(v) => update({ hideDone: v === "hide" })}
      />

      <Fonts />

      <Choice
        legend="Cursor"
        note="with a mouse or trackpad"
        name="cursor"
        options={[...CURSORS]}
        value={settings.cursor}
        onChange={(v) => update({ cursor: v })}
      />
      {settings.cursor === "paw" && <PawCoats />}

      <TaskColors />

      <CalendarSettings />

      <fieldset className={styles.group}>
        <legend className={styles.legend}>Backup</legend>
        <p className={styles.hint}>Save all your tasks and lists to a file, or restore them from one.</p>
        <div>
          <button className={sheet.cancel} onClick={onBackup}>
            Export or import…
          </button>
        </div>
      </fieldset>

      <div className={sheet.buttonRow}>
        <button className={sheet.primary} onClick={onClose}>
          Done
        </button>
      </div>
    </Sheet>
  );
}

const LIGHT = THEMES[1].vars;
const DARK = THEMES[2].vars;

/** Color themes, each shown as a tiny planner in its colors. */
function Themes() {
  const { settings, update } = useSettings();
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Theme</legend>
      <div className={styles.themes}>
        {THEMES.map((t) => {
          const v = t.vars ?? LIGHT;
          return (
            <label key={t.value} className={`${styles.theme} ${settings.theme === t.value ? styles.chosen : ""}`}>
              <input
                type="radio"
                name="theme"
                className={styles.hiddenRadio}
                value={t.value}
                checked={settings.theme === t.value}
                onChange={() => update({ theme: t.value })}
              />
              <span
                className={styles.themePreview}
                style={{
                  background: t.vars ? v.bg : `linear-gradient(135deg, ${LIGHT.bg} 50%, ${DARK.bg} 50%)`,
                  borderColor: v.line,
                }}
                aria-hidden
              >
                <span className={styles.themeDay} style={{ borderColor: v.accent }} />
                <span className={styles.themeTask} style={{ background: t.vars ? v.text : DARK.text, opacity: 0.55 }} />
                <span className={styles.themeTask} style={{ background: t.vars ? v.muted : DARK.muted, width: "45%" }} />
              </span>
              <span className={styles.themeName}>{t.title}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** A built-in gradient or the user's own picture behind the planner. */
function Wallpaper() {
  const { settings, update } = useSettings();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // A preview of the stored picture, for the "Your picture" tile.
  const [thumb, setThumb] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    loadWallpaper()
      .then((blob) => {
        if (blob) setThumb((url = URL.createObjectURL(blob)));
      })
      .catch(() => {});
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setProblem(null);
    try {
      const blob = await saveWallpaper(file);
      setThumb((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
      showWallpaper(blob);
      update({ wallpaper: "custom" });
    } catch {
      setProblem("Couldn't use that file. Try a JPEG or PNG picture.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    await clearWallpaper().catch(() => {});
    if (thumb) URL.revokeObjectURL(thumb);
    setThumb(null);
    if (settings.wallpaper === "custom") update({ wallpaper: "none" });
  };

  const tile = (value: string, title: string, background: string | undefined, onPick: () => void) => (
    <label key={value} className={`${styles.theme} ${settings.wallpaper === value ? styles.chosen : ""}`}>
      <input
        type="radio"
        name="wallpaper"
        className={styles.hiddenRadio}
        checked={settings.wallpaper === value}
        onChange={onPick}
      />
      <span className={`${styles.themePreview} ${styles.wallPreview}`} style={{ background }} aria-hidden>
        {value === "none" && <span className={styles.wallNone} />}
        {value === "custom" && !thumb && <span className={styles.wallPlus}>+</span>}
      </span>
      <span className={styles.themeName}>{title}</span>
    </label>
  );

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Wallpaper</legend>
      <div className={styles.themes}>
        {tile("none", "None", undefined, () => update({ wallpaper: "none" }))}
        {WALLPAPERS.map((w) => tile(w.value, w.title, w.css, () => update({ wallpaper: w.value })))}
        {tile(
          "custom",
          busy ? "Loading…" : "Your picture",
          thumb ? `center / cover no-repeat url("${thumb}")` : undefined,
          () => (thumb ? update({ wallpaper: "custom" }) : input.current?.click()),
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label="Upload a wallpaper picture"
        onChange={(e) => {
          upload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {problem && <p className={styles.hint}>{problem}</p>}
      <div className={styles.wallActions}>
        <button className={styles.reset} onClick={() => input.current?.click()} disabled={busy}>
          {thumb ? "Choose a different picture" : "Upload a picture"}
        </button>
        {thumb && (
          <button className={styles.reset} onClick={remove}>
            Remove picture
          </button>
        )}
      </div>
      {settings.wallpaper !== "none" && (
        <>
          <label className={styles.slider}>
            <span>Fade</span>
            <input
              type="range"
              min={0}
              max={90}
              step={1}
              value={settings.wallpaperFade}
              aria-label="Wallpaper fade"
              onChange={(e) => update({ wallpaperFade: Number(e.target.value) })}
            />
          </label>
          <p className={styles.hint}>
            How much of the theme covers the wallpaper. With a dark picture, a dark theme reads best.
            {settings.wallpaperFade !== DEFAULT_FADE && (
              <>
                {" "}
                <button className={styles.reset} onClick={() => update({ wallpaperFade: DEFAULT_FADE })}>
                  Reset
                </button>
              </>
            )}
          </p>
        </>
      )}
      <p className={styles.hint}>Pictures stay on this device and aren&apos;t uploaded anywhere.</p>
    </fieldset>
  );
}

/** The font choices, each shown in its own font. */
function Fonts() {
  const { settings, update } = useSettings();
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Font</legend>
      <div className={styles.fonts}>
        {FONTS.map((f) => (
          <label
            key={f.value}
            className={`${styles.option} ${styles.fontOption} ${settings.font === f.value ? styles.chosen : ""}`}
            style={{ fontFamily: f.css }}
          >
            <input
              type="radio"
              name="font"
              value={f.value}
              checked={settings.font === f.value}
              onChange={() => update({ font: f.value })}
            />
            <span>
              <span className={styles.title}>{f.title}</span>
              <span className={styles.detail}>{f.detail}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Pick the paw cursor's cat coat, each shown as the paw itself. */
function PawCoats() {
  const { settings, update } = useSettings();
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Paw color</legend>
      <div className={styles.coats}>
        {COATS.map((c) => (
          <label key={c.value} className={`${styles.coat} ${settings.pawCoat === c.value ? styles.coatOn : ""}`}>
            <input
              type="radio"
              name="pawCoat"
              value={c.value}
              checked={settings.pawCoat === c.value}
              onChange={() => update({ pawCoat: c.value })}
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`data:image/svg+xml,${encodeURIComponent(legSvg("rest", c.coat))}`} alt="" width={40} height={40} />
            <span>{c.title}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Pick each task color's base shade, and how strongly colors tint rows. */
function TaskColors() {
  const { settings, update } = useSettings();
  const changed =
    Object.keys(settings.taskColors).length > 0 ||
    Object.keys(settings.colorLabels).length > 0 ||
    settings.tint !== DEFAULT_TINT;
  const without = <T,>(map: Partial<Record<TaskColorName, T>>, name: TaskColorName) =>
    Object.fromEntries(Object.entries(map).filter(([k]) => k !== name)) as Partial<Record<TaskColorName, T>>;
  const setColor = (name: TaskColorName, value: string) =>
    update({
      taskColors:
        value.toLowerCase() === DEFAULT_COLORS[name]
          ? without(settings.taskColors, name)
          : { ...settings.taskColors, [name]: value },
    });
  // The default name is stored as "no custom name"; an empty field also
  // shows the default (see colorLabel) but stays empty while typing.
  const setLabel = (name: TaskColorName, value: string) =>
    update({
      colorLabels:
        value === DEFAULT_LABELS[name]
          ? without(settings.colorLabels, name)
          : { ...settings.colorLabels, [name]: value },
    });

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Task colors</legend>
      <p className={styles.hint}>Tap a color to change it; type to rename it.</p>
      <div className={styles.palette}>
        {TASK_COLORS.map((name) => (
          <div key={name} className={styles.paletteItem}>
            <span className={styles.preview} data-color={name} title={`Change ${name}`}>
              <input
                type="color"
                className={styles.colorInput}
                aria-label={`${name} color`}
                value={settings.taskColors[name] ?? DEFAULT_COLORS[name]}
                onChange={(e) => setColor(name, e.target.value)}
              />
            </span>
            <input
              type="text"
              className={styles.labelInput}
              aria-label={`${name} name`}
              placeholder={DEFAULT_LABELS[name]}
              maxLength={24}
              value={settings.colorLabels[name] ?? DEFAULT_LABELS[name]}
              onChange={(e) => setLabel(name, e.target.value)}
            />
          </div>
        ))}
      </div>
      <label className={styles.slider}>
        <span>Tint strength</span>
        <input
          type="range"
          min={8}
          max={50}
          step={1}
          value={settings.tint}
          onChange={(e) => update({ tint: Number(e.target.value) })}
        />
      </label>
      {changed && (
        <button
          className={styles.reset}
          onClick={() => update({ taskColors: {}, colorLabels: {}, tint: DEFAULT_TINT })}
        >
          Reset colors and names
        </button>
      )}
    </fieldset>
  );
}
