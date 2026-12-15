"use client";

import { useEffect, useRef, useState } from "react";
import { useLists, type List } from "@/lib/lists";
import { tasksIn, type Task, type TaskActions } from "@/lib/tasks";
import ListSheet from "./ListSheet";
import TaskList from "./TaskList";
import styles from "./Someday.module.css";

/**
 * Undated lists shown below the week, for tasks without a day. They sit in
 * one row that scrolls sideways when there are more than fit ("row"), or
 * one under another ("stack", the phone's all-days layout).
 */
export default function Someday({
  tasks,
  actions,
  rows,
  layout,
}: {
  tasks: Task[];
  actions: TaskActions;
  rows: number;
  layout: "row" | "stack";
}) {
  const { lists, error, clearError } = useLists();
  // The list being edited, or "new" while creating one.
  const [editing, setEditing] = useState<List | "new" | null>(null);

  // Whether the row can scroll further left / right (for the ‹ › buttons).
  const scroller = useRef<HTMLDivElement>(null);
  const [canScroll, setCanScroll] = useState({ left: false, right: false });
  useEffect(() => {
    const el = scroller.current;
    if (!el || layout !== "row") return setCanScroll({ left: false, right: false });
    const check = () =>
      setCanScroll({
        left: el.scrollLeft > 1,
        right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
      });
    check();
    el.addEventListener("scroll", check, { passive: true });
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", check);
      observer.disconnect();
    };
  }, [layout, lists.length]);

  // Scroll by about one screenful of lists, keeping a column's edge aligned.
  const scroll = (dir: -1 | 1) => {
    const el = scroller.current;
    if (!el) return;
    const column = el.firstElementChild as HTMLElement | null;
    const step = column ? column.offsetWidth + 24 : el.clientWidth;
    const columns = Math.max(1, Math.floor((el.clientWidth + 24) / step));
    el.scrollBy({ left: dir * step * columns, behavior: "smooth" });
  };

  const scrolls = canScroll.left || canScroll.right;
  const editingList = editing && editing !== "new" ? editing : undefined;
  const editingTasks = editingList ? tasks.filter((t) => t.list_key === editingList.key) : [];

  return (
    <section className={styles.section} aria-label="Lists">
      <div className={styles.toolbar}>
        {error && (
          <p className={styles.error} role="alert">
            Couldn&apos;t save lists: {error}{" "}
            <button className={styles.link} onClick={clearError}>
              Dismiss
            </button>
          </p>
        )}
        {scrolls && (
          <>
            <button
              className={styles.tool}
              aria-label="Scroll lists left"
              disabled={!canScroll.left}
              onClick={() => scroll(-1)}
            >
              ‹
            </button>
            <button
              className={styles.tool}
              aria-label="Scroll lists right"
              disabled={!canScroll.right}
              onClick={() => scroll(1)}
            >
              ›
            </button>
          </>
        )}
        <button className={styles.tool} onClick={() => setEditing("new")}>
          + New list
        </button>
      </div>

      <div ref={scroller} className={layout === "row" ? styles.row : styles.stack}>
        {lists.map((list) => (
          <div key={list.id} className={styles.column}>
            <div className={styles.heading}>
              <h2 className={styles.name}>{list.name}</h2>
              <button
                className={styles.edit}
                aria-label={`Edit list ${list.name}`}
                title="Rename, move or delete"
                onClick={() => setEditing(list)}
              >
                ⋯
              </button>
            </div>
            <TaskList listKey={list.key} tasks={tasksIn(tasks, list.key)} minRows={rows} actions={actions} />
          </div>
        ))}
        {lists.length === 0 && <p className={styles.empty}>No lists. Add one with “+ New list”.</p>}
      </div>

      {editing && (
        <ListSheet
          list={editingList}
          taskCount={editingTasks.length}
          onDeleteTasks={() => editingTasks.forEach((t) => actions.deleteTask(t.id))}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}
