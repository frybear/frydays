"use client";

import { useRef, useState } from "react";
import { exportBackup, importBackup, readBackup, type Backup } from "@/lib/backup";
import { useSettings, type Settings } from "@/lib/settings";
import Sheet from "./Sheet";
import styles from "./Sheet.module.css";

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Export everything to a file, or import a file made that way. */
export default function BackupSheet({ onClose }: { onClose: () => void }) {
  const { update } = useSettings();
  const [includeFiles, setIncludeFiles] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // A backup file that was picked, waiting for "add" or "replace".
  const [picked, setPicked] = useState<Backup | null>(null);
  const [applySettings, setApplySettings] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const run = async (work: () => Promise<void>) => {
    setProblem(null);
    setDone(null);
    try {
      await work();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const doExport = () =>
    run(async () => {
      const { blob, name } = await exportBackup(includeFiles, setBusy);
      download(blob, name);
      setDone(`Saved ${name}.`);
    });

  const pick = (file: File | undefined) =>
    file &&
    run(async () => {
      setPicked(await readBackup(file));
      setConfirmReplace(false);
    });

  const doImport = (mode: "merge" | "replace") =>
    run(async () => {
      if (!picked) return;
      if (mode === "replace") {
        // A safety copy of what's here now, in case the backup wasn't the right one.
        const { blob, name } = await exportBackup(includeFiles, setBusy);
        download(blob, name.replace("backup", "before-import"));
      }
      await importBackup(picked, mode, setBusy);
      if (applySettings && picked.settings) update(picked.settings as Partial<Settings>);
      setBusy("Done. Reloading…");
      setTimeout(() => window.location.reload(), 600);
    });

  const exported = picked && new Date(picked.exportedAt);
  const fileCount = picked ? picked.tasks.reduce((n, t) => n + (t.files?.length ?? 0), 0) : 0;
  const includedFiles = picked?.files ? Object.keys(picked.files).length : 0;

  return (
    <Sheet label="Backup" title="Backup" subtitle="Export or import all your tasks and lists" onDismiss={onClose}>
      {!picked && (
        <>
          <p className={styles.body}>
            Export saves a file with all your tasks, lists and this device&apos;s settings. Keep it somewhere safe;
            import it here to restore.
          </p>
          <label className={styles.check}>
            <input type="checkbox" checked={includeFiles} onChange={(e) => setIncludeFiles(e.target.checked)} />
            Include attached files (a bigger backup)
          </label>
          <div className={styles.buttonRow}>
            <button className={`${styles.cancel} ${styles.attach}`} disabled={!!busy} onClick={() => input.current?.click()}>
              Import…
            </button>
            <button className={styles.cancel} onClick={onClose}>
              Close
            </button>
            <button className={styles.primary} disabled={!!busy} onClick={doExport}>
              Export
            </button>
          </div>
        </>
      )}

      {picked && (
        <>
          <p className={styles.body}>
            Backup from{" "}
            <strong>
              {exported!.toLocaleDateString(undefined, { dateStyle: "medium" })}{" "}
              {exported!.toLocaleTimeString(undefined, { timeStyle: "short" })}
            </strong>
            : {picked.tasks.length} tasks, {picked.lists.length} lists
            {picked.calendars?.length ? `, ${picked.calendars.length} calendars` : ""}
            {picked.series?.length ? `, ${picked.series.length} repeating` : ""}
            {fileCount > 0 &&
              (includedFiles
                ? `, ${includedFiles} attached files`
                : `, ${fileCount} attached files (not included: they only open if they're still in this account)`)}
            .
          </p>
          {picked.settings && (
            <label className={styles.check}>
              <input type="checkbox" checked={applySettings} onChange={(e) => setApplySettings(e.target.checked)} />
              Also use its settings on this device (theme, font, colors…)
            </label>
          )}
          <p className={styles.hint}>
            <strong>Add missing</strong> keeps everything you have and adds the tasks and lists that aren&apos;t here.{" "}
            <strong>Replace everything</strong> deletes your current tasks and lists first (a copy of them is
            downloaded before that).
          </p>
          {confirmReplace && (
            <p className={styles.errorText} role="alert">
              This deletes every task and list in Frydays now and puts the backup&apos;s in their place. Press again to
              go ahead.
            </p>
          )}
          <div className={styles.buttonRow}>
            <button
              className={`${styles.cancel} ${styles.danger} ${styles.attach}`}
              disabled={!!busy}
              onClick={() => (confirmReplace ? doImport("replace") : setConfirmReplace(true))}
            >
              {confirmReplace ? "Yes, replace" : "Replace everything"}
            </button>
            <button className={styles.cancel} disabled={!!busy} onClick={() => setPicked(null)}>
              Back
            </button>
            <button className={styles.primary} disabled={!!busy} onClick={() => doImport("merge")}>
              Add missing
            </button>
          </div>
        </>
      )}

      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        hidden
        aria-label="Backup file to import"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {busy && (
        <p className={styles.hint} role="status">
          {busy}
        </p>
      )}
      {done && (
        <p className={styles.hint} role="status">
          {done}
        </p>
      )}
      {problem && (
        <p className={styles.errorText} role="alert">
          {problem}
        </p>
      )}
    </Sheet>
  );
}
