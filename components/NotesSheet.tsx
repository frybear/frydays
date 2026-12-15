"use client";

import { useRef, useState } from "react";
import { formatSize, openFile, removeFile, uploadFile } from "@/lib/attachments";
import type { Task, TaskFile } from "@/lib/tasks";
import { useAuth } from "./AuthProvider";
import Sheet from "./Sheet";
import styles from "./Sheet.module.css";

/**
 * A task's notes and attached files. Notes: Save (or Ctrl/Cmd+Enter, or
 * clicking outside) keeps the text; Cancel and Escape discard it. Files are
 * saved as soon as they finish uploading or are removed.
 */
export default function NotesSheet({
  task,
  onSave,
  onFilesChange,
  onClose,
}: {
  task: Task;
  onSave: (notes: string | null) => void;
  onFilesChange: (files: TaskFile[]) => void;
  onClose: () => void;
}) {
  const { session } = useAuth();
  const [value, setValue] = useState(task.notes ?? "");
  const [files, setFiles] = useState<TaskFile[]>(task.files ?? []);
  const [uploading, setUploading] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Latest list, so several uploads finishing at once don't overwrite each other.
  const filesRef = useRef(files);
  const picker = useRef<HTMLInputElement>(null);

  const setAndSave = (next: TaskFile[]) => {
    filesRef.current = next;
    setFiles(next);
    onFilesChange(next);
  };

  async function attach(list: FileList | null) {
    if (!list || !session) return;
    setError(null);
    await Promise.all(
      Array.from(list).map(async (file) => {
        const id = `${file.name}-${crypto.randomUUID()}`;
        setUploading((u) => [...u, id]);
        try {
          const entry = await uploadFile(session.user.id, task.id, file);
          setAndSave([...filesRef.current, entry]);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setUploading((u) => u.filter((x) => x !== id));
        }
      }),
    );
  }

  async function remove(file: TaskFile) {
    setError(null);
    try {
      await removeFile(file);
      setAndSave(filesRef.current.filter((f) => f.path !== file.path));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const save = () => {
    const notes = value.trim() ? value.replace(/\s+$/, "") : null;
    if (notes !== task.notes) onSave(notes);
    onClose();
  };

  return (
    <Sheet label="Task notes and files" title="Notes & files" subtitle={task.text} onDismiss={save}>
      <textarea
        className={styles.notes}
        autoFocus
        rows={6}
        placeholder="Add details, links, a checklist…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
        }}
      />

      {(files.length > 0 || uploading.length > 0) && (
        <ul className={styles.files}>
          {files.map((f) => (
            <li key={f.path} className={styles.file}>
              <button
                className={styles.fileName}
                title={`Open ${f.name}`}
                onClick={() => openFile(f).catch((e) => setError((e as Error).message))}
              >
                <span className={styles.fileIcon} aria-hidden>
                  {f.type.startsWith("image/") ? "▣" : "▤"}
                </span>
                <span className={styles.fileLabel}>{f.name}</span>
              </button>
              <span className={styles.fileSize}>{formatSize(f.size)}</span>
              <button className={styles.fileRemove} aria-label={`Remove ${f.name}`} onClick={() => remove(f)}>
                ×
              </button>
            </li>
          ))}
          {uploading.map((id) => (
            <li key={id} className={`${styles.file} ${styles.fileUploading}`}>
              Uploading {id.replace(/-[0-9a-f-]{36}$/, "")}…
            </li>
          ))}
        </ul>
      )}

      {error && <p className={styles.errorText}>{error}</p>}

      <div className={styles.buttonRow}>
        <button className={`${styles.cancel} ${styles.attach}`} onClick={() => picker.current?.click()}>
          Attach files
        </button>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            attach(e.target.files);
            e.target.value = "";
          }}
        />
        <button className={styles.cancel} onClick={onClose}>
          Cancel
        </button>
        <button className={styles.primary} onClick={save}>
          Save
        </button>
      </div>
    </Sheet>
  );
}
