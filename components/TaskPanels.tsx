"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { Task, TaskActions } from "@/lib/tasks";
import ColorSheet from "./ColorSheet";
import MoveSheet, { describeList } from "./MoveSheet";
import { useLists } from "@/lib/lists";
import NotesSheet from "./NotesSheet";
import TaskMenu, { type MenuChoice } from "./TaskMenu";
import TimeSheet from "./TimeSheet";
import RepeatSheet from "./RepeatSheet";
import styles from "./Sheet.module.css";

type Panel =
  | { kind: "menu"; task: Task; anchor: DOMRect }
  | { kind: "notes" | "time" | "repeat" | "color" | "move"; task: Task };

type Open = {
  openMenu: (task: Task, anchor: DOMRect) => void;
  openNotes: (task: Task) => void;
  /** Show a short confirmation at the bottom of the screen. */
  notify: (message: string) => void;
};

const PanelsContext = createContext<Open>({ openMenu: () => {}, openNotes: () => {}, notify: () => {} });

/** Opens a task's ⋯ menu or its notes. */
export const useTaskPanels = () => useContext(PanelsContext);

/**
 * Owns the task's ⋯ menu and the panels it leads to (notes, color, move),
 * plus the short confirmation shown after a move. Escape closes any of them.
 */
export function TaskPanelsProvider({
  actions,
  today,
  notificationsOn,
  onRepeatChanged,
  children,
}: {
  actions: TaskActions;
  today: Date | null;
  /** Whether this device gets reminder notifications (for a hint in the Time panel). */
  notificationsOn: boolean;
  /** A task's repeat changed: the tasks shown should be read again. */
  onRepeatChanged: () => void;
  children: React.ReactNode;
}) {
  const { lists } = useLists();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const close = () => setPanel(null);

  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPanel(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(t);
  }, [notice]);

  const open: Open = {
    openMenu: (task, anchor) => setPanel({ kind: "menu", task, anchor }),
    openNotes: (task) => setPanel({ kind: "notes", task }),
    notify: setNotice,
  };

  function choose(task: Task, choice: MenuChoice) {
    if (choice === "delete") {
      actions.deleteTask(task.id);
      close();
    } else {
      setPanel({ kind: choice, task });
    }
  }

  return (
    <PanelsContext.Provider value={open}>
      {children}

      {panel?.kind === "menu" && (
        <TaskMenu
          task={panel.task}
          anchor={panel.anchor}
          onChoose={(c) => choose(panel.task, c)}
          onClose={close}
        />
      )}

      {panel?.kind === "notes" && (
        <NotesSheet
          task={panel.task}
          onSave={(notes) => actions.updateTask(panel.task.id, { notes })}
          onFilesChange={(files) => actions.updateTask(panel.task.id, { files })}
          onClose={close}
        />
      )}

      {panel?.kind === "time" && (
        <TimeSheet
          task={panel.task}
          notificationsOn={notificationsOn}
          onSave={(patch) => actions.updateTask(panel.task.id, patch)}
          onClose={close}
        />
      )}

      {panel?.kind === "repeat" && (
        <RepeatSheet
          task={panel.task}
          onChanged={(message) => {
            onRepeatChanged();
            setNotice(message);
          }}
          onClose={close}
        />
      )}

      {panel?.kind === "color" && (
        <ColorSheet
          task={panel.task}
          onChoose={(color) => {
            if (color !== panel.task.color) actions.updateTask(panel.task.id, { color });
            close();
          }}
          onClose={close}
        />
      )}

      {panel?.kind === "move" && today && (
        <MoveSheet
          task={panel.task}
          today={today}
          onMove={(listKey) => {
            actions.moveTo(panel.task.id, listKey);
            setNotice(`Moved to ${describeList(listKey, lists)}`);
            close();
          }}
          onClose={close}
        />
      )}

      {notice && (
        <div className={styles.notice} role="status">
          {notice}
        </div>
      )}
    </PanelsContext.Provider>
  );
}
