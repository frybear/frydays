"use client";

import { createContext, useContext, useEffect, useState } from "react";

type Selection = { selectedId: string | null; select: (id: string | null) => void };

const SelectionContext = createContext<Selection>({ selectedId: null, select: () => {} });

/**
 * Which task is selected (tapped once). The selected task shows its done and
 * delete buttons, which is how touch screens reach them without hover.
 * Pressing anywhere outside a task clears the selection.
 */
export function SelectionProvider({ children }: { children: React.ReactNode }) {
  const [selectedId, select] = useState<string | null>(null);

  useEffect(() => {
    const clear = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.("[data-task-id]")) select(null);
    };
    document.addEventListener("pointerdown", clear);
    return () => document.removeEventListener("pointerdown", clear);
  }, []);

  return <SelectionContext.Provider value={{ selectedId, select }}>{children}</SelectionContext.Provider>;
}

export const useSelection = () => useContext(SelectionContext);
