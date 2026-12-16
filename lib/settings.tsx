"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { TASK_COLORS } from "./tasks";
import { COATS, CURSORS, DEFAULT_COAT, DEFAULT_CURSOR, DEFAULT_FADE, FONTS, THEMES, WALLPAPERS, type CoatName, type CursorName, type FontName, type ThemeName, type WallpaperName } from "./appearance";
import { loadWallpaper, showWallpaper } from "./wallpaper";

export { COATS, CURSORS, DEFAULT_FADE, FONTS, THEMES, WALLPAPERS, type CursorName, type FontName, type ThemeName, type WallpaperName };

export type TaskColorName = (typeof TASK_COLORS)[number];

/** The built-in base colors (also in app/globals.css as --base-*). */
export const DEFAULT_COLORS: Record<TaskColorName, string> = {
  red: "#f0605d",
  orange: "#f5933b",
  yellow: "#eac624",
  green: "#3fb468",
  blue: "#3b8cf0",
  purple: "#9b6be0",
  gray: "#8b8d98",
};
export const DEFAULT_TINT = 22;

/** What each color means unless renamed in Settings. */
export const DEFAULT_LABELS: Record<TaskColorName, string> = {
  red: "Urgent",
  orange: "Important",
  yellow: "Waiting",
  green: "Health",
  blue: "Work",
  purple: "Personal",
  gray: "Optional",
};

/**
 * Per-device preferences, kept in this browser's localStorage (so a phone
 * and a computer can be set up differently).
 */
export type Settings = {
  /**
   * What clicking/tapping a task does:
   * "edit": edit it right away; its buttons are always shown.
   * "select": select it (showing its buttons); double-click/tap edits.
   */
  taskTap: "edit" | "select";
  /**
   * Layout on phone-sized screens:
   * "week": all days of the week stacked, each as tall as its tasks.
   * "day": one day at a time; swipe left/right to change day.
   */
  phoneView: "week" | "day";
  /** Custom base colors for task colors (only the changed ones). */
  taskColors: Partial<Record<TaskColorName, string>>;
  /** How strongly a task's color tints its row, in percent. */
  tint: number;
  /** Custom names for task colors (only the renamed ones). */
  colorLabels: Partial<Record<TaskColorName, string>>;
  /** The font everything is written in. */
  font: FontName;
  /** The color theme ("auto" follows the device's light/dark mode). */
  theme: ThemeName;
  /** A built-in gradient, "custom" (a picture stored by lib/wallpaper), or none. */
  wallpaper: WallpaperName;
  /** How much of the theme's background covers the wallpaper, in percent. */
  wallpaperFade: number;
  /** Whether the month calendar is shown above the week. */
  showCalendar: boolean;
  /** The mouse pointer: a cat paw, or the computer's own. */
  cursor: CursorName;
  /** The paw cursor's cat coat. */
  pawCoat: CoatName;
  /** How a completed task looks (see TaskList.module.css). */
  doneStyle: DoneStyle;
  /** Whether completed tasks are left out of the lists. */
  hideDone: boolean;
};

export const DONE_STYLES = [
  { value: "check", title: "Green check", detail: "A check in front, struck-through text, and its color fades." },
  { value: "circles", title: "Circles", detail: "Every task gets a circle to tick: empty while open, a green check when done." },
  { value: "faded", title: "Faded", detail: "No strike-through: the whole task turns pale." },
  { value: "classic", title: "Classic", detail: "Just struck-through gray text." },
] as const;
export type DoneStyle = (typeof DONE_STYLES)[number]["value"];

const DEFAULTS: Settings = { taskTap: "edit", phoneView: "week", taskColors: {}, tint: DEFAULT_TINT, colorLabels: {}, font: "system", theme: "auto", wallpaper: "none", wallpaperFade: DEFAULT_FADE, showCalendar: false, cursor: DEFAULT_CURSOR, pawCoat: DEFAULT_COAT, doneStyle: "check", hideDone: false };
const STORAGE = "frydays:settings";

type Ctx = { settings: Settings; update: (patch: Partial<Settings>) => void };
const SettingsContext = createContext<Ctx>({ settings: DEFAULTS, update: () => {} });

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE) ?? "{}");
      setSettings({ ...DEFAULTS, ...saved });
    } catch {
      // Unreadable: keep the defaults.
    }
  }, []);

  // Apply the palette as CSS variables on the page (see app/globals.css).
  useEffect(() => {
    const root = document.documentElement.style;
    for (const name of TASK_COLORS) {
      const custom = settings.taskColors[name];
      if (custom) root.setProperty(`--base-${name}`, custom);
      else root.removeProperty(`--base-${name}`);
    }
    root.setProperty("--tint", `${settings.tint}%`);
  }, [settings.taskColors, settings.tint]);

  useEffect(() => {
    const font = FONTS.find((f) => f.value === settings.font);
    const root = document.documentElement.style;
    if (font && font.value !== "system") root.setProperty("--font", font.css);
    else root.removeProperty("--font");
  }, [settings.font]);

  // The theme: an attribute that selects its colors (see lib/appearance.ts).
  // The browser's bar color follows the page background.
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === "auto") delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
    const paintBar = () => {
      const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", bg));
    };
    paintBar();
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    dark.addEventListener("change", paintBar);
    return () => dark.removeEventListener("change", paintBar);
  }, [settings.theme]);

  // The wallpaper (CSS in app/globals.css). A custom picture is read from
  // this browser's storage; SettingsSheet shows a newly uploaded one itself.
  useEffect(() => {
    const root = document.documentElement;
    const { wallpaper } = settings;
    if (wallpaper === "none") {
      delete root.dataset.wallpaper;
      showWallpaper(null);
      return;
    }
    root.dataset.wallpaper = "";
    const preset = WALLPAPERS.find((w) => w.value === wallpaper);
    if (preset) {
      showWallpaper(null);
      root.style.setProperty("--wallpaper", preset.css);
    } else {
      let current = true;
      loadWallpaper()
        .then((blob) => current && showWallpaper(blob))
        .catch(() => {});
      return () => {
        current = false;
      };
    }
  }, [settings.wallpaper]);

  // The cursor (CSS from lib/appearance.ts). The paw clenches while the mouse
  // is held down and moved (a drag), except when selecting text in a field.
  useEffect(() => {
    const root = document.documentElement;
    if (settings.cursor === "normal") {
      delete root.dataset.cursor;
      return;
    }
    root.dataset.cursor = settings.cursor;
    let start: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      const typing = e.target instanceof Element && e.target.closest('input,textarea,[contenteditable="true"]');
      start = e.pointerType === "mouse" && e.button === 0 && !typing ? { x: e.clientX, y: e.clientY } : null;
    };
    const move = (e: PointerEvent) => {
      if (start && !("clench" in root.dataset) && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4) {
        root.dataset.clench = "";
      }
    };
    const up = () => {
      start = null;
      delete root.dataset.clench;
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("blur", up);
    return () => {
      up();
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("blur", up);
    };
  }, [settings.cursor]);

  useEffect(() => {
    document.documentElement.dataset.paw = settings.pawCoat;
  }, [settings.pawCoat]);

  useEffect(() => {
    document.documentElement.dataset.doneStyle = settings.doneStyle;
  }, [settings.doneStyle]);

  useEffect(() => {
    document.documentElement.style.setProperty("--wallpaper-fade", String(settings.wallpaperFade / 100));
  }, [settings.wallpaperFade]);

  const update = (patch: Partial<Settings>) =>
    setSettings((s) => {
      const next = { ...s, ...patch };
      localStorage.setItem(STORAGE, JSON.stringify(next));
      return next;
    });

  return <SettingsContext.Provider value={{ settings, update }}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);

/** The name a color goes by: the user's own, or the default label. */
export function colorLabel(settings: Settings, color: string): string {
  const name = color as TaskColorName;
  return settings.colorLabels[name]?.trim() || DEFAULT_LABELS[name] || color;
}
