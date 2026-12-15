"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { DEFAULT_LISTS } from "./tasks";

/**
 * The undated lists below the week ("Someday", "Shopping", ...). They are
 * stored per account in the `lists` table, so every device shows the same
 * ones. Tasks refer to a list by its `key` ("someday:<something>"), which
 * never changes, so renaming a list doesn't touch its tasks.
 */
export type List = { id: string; key: string; name: string; position: number };

type Ctx = {
  lists: List[];
  /** Set when the lists couldn't be loaded or saved. */
  error: string | null;
  clearError: () => void;
  addList: (name: string) => void;
  renameList: (id: string, name: string) => void;
  /** Move a list one place earlier (-1) or later (1). */
  shiftList: (id: string, dir: -1 | 1) => void;
  /** Remove the list itself (its tasks are deleted by the caller). */
  removeList: (id: string) => void;
};

const fallback = DEFAULT_LISTS.map((l, i) => ({ id: l.key, key: l.key, name: l.name, position: i + 1 }));
const ListsContext = createContext<Ctx>({
  lists: fallback,
  error: null,
  clearError: () => {},
  addList: () => {},
  renameList: () => {},
  shiftList: () => {},
  removeList: () => {},
});

export function ListsProvider({ children }: { children: React.ReactNode }) {
  const [lists, setLists] = useState<List[]>([]);
  const [error, setError] = useState<string | null>(null);
  const listsRef = useRef(lists);
  listsRef.current = lists;

  const load = useCallback(async () => {
    if (!supabase) return setLists(fallback);
    const { data, error } = await supabase.from("lists").select("id, key, name, position").order("position");
    if (error) {
      // E.g. the table hasn't been created yet: show the built-in lists.
      setLists(fallback);
      return setError(error.message);
    }
    if (data.length) return setLists(data as List[]);
    // A new account: start with the built-in lists. ignoreDuplicates (on
    // user_id + key) makes a repeated first load harmless.
    const { error: seedError } = await supabase
      .from("lists")
      .upsert(
        DEFAULT_LISTS.map((l, i) => ({ key: l.key, name: l.name, position: i + 1 })),
        { onConflict: "user_id,key", ignoreDuplicates: true },
      );
    if (seedError) {
      setLists(fallback);
      return setError(seedError.message);
    }
    const again = await supabase.from("lists").select("id, key, name, position").order("position");
    setLists(again.error ? fallback : (again.data as List[]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = useCallback(
    (query: PromiseLike<{ error: { message: string } | null }> | undefined) =>
      query?.then(({ error }) => {
        if (error) {
          setError(error.message);
          load();
        }
      }),
    [load],
  );

  const addList = useCallback(
    (name: string) => {
      const list: List = {
        id: crypto.randomUUID(),
        key: `someday:${crypto.randomUUID()}`,
        name,
        position: Math.max(0, ...listsRef.current.map((l) => l.position)) + 1,
      };
      setLists((prev) => [...prev, list]);
      save(supabase?.from("lists").insert(list));
    },
    [save],
  );

  const renameList = useCallback(
    (id: string, name: string) => {
      setLists((prev) => prev.map((l) => (l.id === id ? { ...l, name } : l)));
      save(supabase?.from("lists").update({ name }).eq("id", id));
    },
    [save],
  );

  const shiftList = useCallback(
    (id: string, dir: -1 | 1) => {
      const all = listsRef.current;
      const i = all.findIndex((l) => l.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= all.length) return;
      // Swap the two positions.
      const a = all[i];
      const b = all[j];
      setLists((prev) =>
        prev
          .map((l) => (l.id === a.id ? { ...l, position: b.position } : l.id === b.id ? { ...l, position: a.position } : l))
          .sort((x, y) => x.position - y.position),
      );
      save(supabase?.from("lists").update({ position: b.position }).eq("id", a.id));
      save(supabase?.from("lists").update({ position: a.position }).eq("id", b.id));
    },
    [save],
  );

  const removeList = useCallback(
    (id: string) => {
      setLists((prev) => prev.filter((l) => l.id !== id));
      save(supabase?.from("lists").delete().eq("id", id));
    },
    [save],
  );

  return (
    <ListsContext.Provider
      value={{ lists, error, clearError: () => setError(null), addList, renameList, shiftList, removeList }}
    >
      {children}
    </ListsContext.Provider>
  );
}

export const useLists = () => useContext(ListsContext);
