"use client";

import { createContext, useContext, useEffect, useState } from "react";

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
};

const DEFAULTS: Settings = { taskTap: "edit", phoneView: "week" };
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

  const update = (patch: Partial<Settings>) =>
    setSettings((s) => {
      const next = { ...s, ...patch };
      localStorage.setItem(STORAGE, JSON.stringify(next));
      return next;
    });

  return <SettingsContext.Provider value={{ settings, update }}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
