"use client";

import { useState } from "react";
import { useLists, type List } from "@/lib/lists";
import Sheet from "./Sheet";
import styles from "./Sheet.module.css";

/**
 * Create an undated list, or rename, reorder or delete one. Deleting a list
 * that has tasks asks again, and deletes its tasks too (via onDeleteTasks).
 */
export default function ListSheet({
  list,
  taskCount = 0,
  onDeleteTasks,
  onClose,
}: {
  /** The list to edit; none to create a new one. */
  list?: List;
  taskCount?: number;
  onDeleteTasks?: () => void;
  onClose: () => void;
}) {
  const { lists, addList, renameList, shiftList, removeList } = useLists();
  const [name, setName] = useState(list?.name ?? "");
  const [confirming, setConfirming] = useState(false);
  const index = list ? lists.findIndex((l) => l.id === list.id) : -1;
  const trimmed = name.trim();

  const save = () => {
    if (!trimmed) return;
    if (!list) addList(trimmed);
    else if (trimmed !== list.name) renameList(list.id, trimmed);
    onClose();
  };

  const remove = () => {
    if (!list) return;
    if (taskCount > 0 && !confirming) return setConfirming(true);
    onDeleteTasks?.();
    removeList(list.id);
    onClose();
  };

  return (
    <Sheet label={list ? "Edit list" : "New list"} title={list ? "Edit list" : "New list"} onDismiss={onClose}>
      <form
        className={styles.pickRow}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          className={styles.date}
          aria-label="List name"
          placeholder="e.g. Groceries, Gift ideas, Books"
          maxLength={40}
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onClose()}
        />
      </form>

      {list && (
        <div className={styles.chips}>
          <button className={styles.chip} disabled={index <= 0} onClick={() => shiftList(list.id, -1)}>
            ← Move earlier
          </button>
          <button
            className={styles.chip}
            disabled={index < 0 || index >= lists.length - 1}
            onClick={() => shiftList(list.id, 1)}
          >
            Move later →
          </button>
        </div>
      )}

      {confirming && (
        <p className={styles.errorText} role="alert">
          “{list!.name}” has {taskCount} {taskCount === 1 ? "task" : "tasks"}. Deleting the list deletes{" "}
          {taskCount === 1 ? "it" : "them"} too.
        </p>
      )}

      <div className={styles.buttonRow}>
        {list && (
          <button className={`${styles.cancel} ${styles.danger} ${styles.attach}`} onClick={remove}>
            {confirming ? "Delete anyway" : "Delete list"}
          </button>
        )}
        <button className={styles.cancel} onClick={onClose}>
          Cancel
        </button>
        <button className={styles.primary} disabled={!trimmed} onClick={save}>
          {list ? "Save" : "Add list"}
        </button>
      </div>
    </Sheet>
  );
}
