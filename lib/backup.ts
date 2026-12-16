/**
 * Backups: everything in the account (tasks, lists, repeats, calendars), this device's
 * settings, and optionally the attached files, in one JSON file.
 */
import { supabase } from "./supabase";
import { ATTACHMENTS_BUCKET, type TaskFile } from "./tasks";

const APP = "frydays";
const VERSION = 1;
/** Rows per request (the API returns at most 1000 at a time). */
const PAGE = 1000;
/** Rows per insert when importing. */
const BATCH = 500;

type Row = Record<string, unknown> & { id: string };
type TaskRow = Row & { list_key: string; files?: TaskFile[] | null };
type ListRow = Row & { key: string; name: string };

export type Backup = {
  app: typeof APP;
  version: number;
  exportedAt: string;
  tasks: TaskRow[];
  lists: ListRow[];
  /** Subscribed calendars (their private links); missing in older backups. */
  calendars?: Row[];
  /** Repeating tasks' series (lib/repeat.ts); missing in older backups. */
  series?: Row[];
  /** This device's settings when exported (theme, font, colors, ...). */
  settings?: Record<string, unknown>;
  /** Attached files by storage path, if they were included. */
  files?: Record<string, { type: string; data: string }>;
};

export type Progress = (message: string) => void;

function client() {
  if (!supabase) throw new Error("Not connected to the database.");
  return supabase;
}

/** Every row of a table (row-level security limits it to this account). */
async function fetchAll<T>(table: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client()
      .from(table)
      .select("*")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Couldn't read ${table}: ${error.message}`);
    rows.push(...(data as T[]));
    if (data.length < PAGE) return rows;
  }
}

/** Drops the owner (an import belongs to whoever imports it). */
function strip<T extends Row>(row: T): T {
  const { user_id: _owner, ...rest } = row;
  return rest as T;
}

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const fromBase64 = (data: string, type: string) => {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type });
};

const filesOf = (tasks: TaskRow[]) => tasks.flatMap((t) => t.files ?? []);

/** Builds a backup and returns it as a file to download. */
export async function exportBackup(includeFiles: boolean, progress: Progress): Promise<{ blob: Blob; name: string }> {
  progress("Reading tasks…");
  const tasks = (await fetchAll<TaskRow>("tasks")).map(strip);
  progress("Reading lists…");
  const lists = (await fetchAll<ListRow>("lists")).map(strip);
  progress("Reading calendars…");
  const calendars = (await fetchAll<Row>("calendars").catch(() => [])).map(strip);
  progress("Reading repeating tasks…");
  const series = (await fetchAll<Row>("task_series").catch(() => [])).map(strip);
  const backup: Backup = {
    app: APP,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    tasks,
    lists,
    calendars,
    series,
    settings: JSON.parse(localStorage.getItem("frydays:settings") ?? "{}"),
  };
  if (includeFiles) {
    backup.files = {};
    const files = filesOf(tasks);
    for (const [i, f] of files.entries()) {
      progress(`Reading attached files… ${i + 1} of ${files.length}`);
      const { data, error } = await client().storage.from(ATTACHMENTS_BUCKET).download(f.path);
      if (error) throw new Error(`Couldn't read ${f.name}: ${error.message}`);
      backup.files[f.path] = { type: f.type || data.type, data: await toBase64(data) };
    }
  }
  const day = backup.exportedAt.slice(0, 10);
  return {
    blob: new Blob([JSON.stringify(backup)], { type: "application/json" }),
    name: `frydays-backup-${day}.json`,
  };
}

/** Reads a backup file, or throws if it isn't one. */
export async function readBackup(file: File): Promise<Backup> {
  let parsed: Backup;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error("That file isn't a Frydays backup (it isn't JSON).");
  }
  if (parsed?.app !== APP || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.lists)) {
    throw new Error("That file isn't a Frydays backup.");
  }
  if (parsed.version > VERSION) throw new Error("That backup is from a newer version of Frydays.");
  return parsed;
}

async function insertAll(table: string, rows: Row[], merge: boolean, conflict: string) {
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    const { error } = merge
      ? await client().from(table).upsert(chunk, { onConflict: conflict, ignoreDuplicates: true })
      : await client().from(table).insert(chunk);
    if (error) throw new Error(`Couldn't save ${table}: ${error.message}`);
  }
}

/**
 * Imports a backup into this account.
 * "merge": adds the tasks and lists that aren't here yet; nothing is changed or removed.
 * "replace": deletes all current tasks, repeats, lists (and calendars, if the backup has them) first (and attached
 * files no longer used), then adds the backup's.
 */
export async function importBackup(backup: Backup, mode: "merge" | "replace", progress: Progress) {
  const db = client();
  const { data: auth } = await db.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) throw new Error("Sign in first.");

  // Attached files live under "<user id>/…"; point them at this account.
  const own = (path: string) => `${uid}/${path.split("/").slice(1).join("/")}`;
  const tasks = backup.tasks.map((t) => ({
    ...strip(t),
    files: (t.files ?? []).map((f) => ({ ...f, path: own(f.path) })),
  }));
  const lists = backup.lists.map(strip);

  let oldFiles: TaskFile[] = [];
  if (mode === "replace") {
    progress("Removing current tasks and lists…");
    oldFiles = filesOf(await fetchAll<TaskRow>("tasks"));
    const t = await db.from("tasks").delete().not("id", "is", null);
    if (t.error) throw new Error(`Couldn't remove tasks: ${t.error.message}`);
    // Otherwise the old repeats would add their copies again.
    const r = await db.from("task_series").delete().not("id", "is", null);
    if (r.error) throw new Error(`Couldn't remove repeating tasks: ${r.error.message}`);
    const l = await db.from("lists").delete().not("id", "is", null);
    if (l.error) throw new Error(`Couldn't remove lists: ${l.error.message}`);
    if (backup.calendars) {
      const c = await db.from("calendars").delete().not("id", "is", null);
      if (c.error) throw new Error(`Couldn't remove calendars: ${c.error.message}`);
    }
  }

  progress("Adding lists…");
  await insertAll("lists", lists, mode === "merge", "user_id,key");
  if (backup.calendars?.length) {
    progress("Adding calendars…");
    await insertAll("calendars", backup.calendars.map(strip), mode === "merge", "id");
  }
  if (backup.series?.length) {
    // Before the tasks, which point at them.
    progress("Adding repeating tasks…");
    await insertAll("task_series", backup.series.map(strip), mode === "merge", "id");
  }
  progress(`Adding ${tasks.length} tasks…`);
  await insertAll("tasks", tasks, mode === "merge", "id");

  const files = Object.entries(backup.files ?? {});
  for (const [i, [path, f]] of files.entries()) {
    progress(`Restoring attached files… ${i + 1} of ${files.length}`);
    const { error } = await db.storage
      .from(ATTACHMENTS_BUCKET)
      .upload(own(path), fromBase64(f.data, f.type), { contentType: f.type, upsert: false });
    // Already there (e.g. restoring into the same account): keep it.
    if (error && !/exists|duplicate/i.test(error.message)) throw new Error(`Couldn't restore a file: ${error.message}`);
  }

  if (oldFiles.length) {
    const kept = new Set(filesOf(tasks).map((f) => f.path));
    const unused = oldFiles.map((f) => f.path).filter((p) => !kept.has(p));
    if (unused.length) await db.storage.from(ATTACHMENTS_BUCKET).remove(unused);
  }
}
