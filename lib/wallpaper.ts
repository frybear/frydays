/**
 * A custom wallpaper picture, kept in this browser's IndexedDB (per device,
 * like the other settings; too big for localStorage). It's shown by setting
 * the --wallpaper CSS variable (see app/globals.css).
 */

const DB = "frydays";
const STORE = "files";
const KEY = "wallpaper";
/** Long edge of the stored picture, in pixels: enough for big screens. */
const MAX_SIDE = 2560;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = op(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).finally(() => db.close()) as Promise<T>;
}

export const loadWallpaper = () => run<Blob | undefined>("readonly", (s) => s.get(KEY));
export const clearWallpaper = () => run("readwrite", (s) => s.delete(KEY));

/** Shrinks a picture to MAX_SIDE (as a JPEG) and stores it. */
export async function saveWallpaper(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff"; // transparent areas would turn black in a JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that picture"))), "image/jpeg", 0.85),
  );
  await run("readwrite", (s) => s.put(blob, KEY));
  return blob;
}

let shownUrl: string | null = null;

/** Shows a stored picture as the wallpaper (or clears it with null). */
export function showWallpaper(blob: Blob | null | undefined) {
  if (shownUrl) URL.revokeObjectURL(shownUrl);
  shownUrl = blob ? URL.createObjectURL(blob) : null;
  const root = document.documentElement.style;
  if (shownUrl) root.setProperty("--wallpaper", `url("${shownUrl}")`);
  else root.removeProperty("--wallpaper");
}
