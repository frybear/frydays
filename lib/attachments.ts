"use client";

import { supabase } from "./supabase";
import { ATTACHMENTS_BUCKET, type TaskFile } from "./tasks";

/** The free Supabase plan's per-file limit (the bucket is set to the same). */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
/** Photos are scaled down so their longer side is at most this many pixels. */
const MAX_IMAGE_SIDE = 2000;
const SHRINKABLE = ["image/jpeg", "image/png", "image/webp"];

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Scales a large photo down to MAX_IMAGE_SIDE and re-encodes it (JPEG stays
 * JPEG at 85% quality; PNG/WebP keep their format, so transparency survives).
 * Anything else, or a photo that wouldn't get smaller, is returned unchanged.
 */
async function shrinkImage(file: File): Promise<Blob> {
  if (!SHRINKABLE.includes(file.type)) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file; // not decodable here: upload as is
  }
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 1024 * 1024) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, file.type, file.type === "image/png" ? undefined : 0.85),
  );
  return blob && blob.size < file.size ? blob : file;
}

/** Uploads one file for a task. Returns its entry, or throws with a readable message. */
export async function uploadFile(userId: string, taskId: string, file: File): Promise<TaskFile> {
  if (!supabase) throw new Error("Storage is not configured.");
  const body = await shrinkImage(file);
  if (body.size > MAX_FILE_BYTES) {
    throw new Error(`${file.name} is ${formatSize(body.size)}; the limit is ${formatSize(MAX_FILE_BYTES)}.`);
  }
  const safeName = file.name.replace(/[^\w.\-]+/g, "_").slice(-80) || "file";
  const path = `${userId}/${taskId}/${crypto.randomUUID()}-${safeName}`;
  const type = body.type || file.type || "application/octet-stream";
  const { error } = await supabase.storage.from(ATTACHMENTS_BUCKET).upload(path, body, { contentType: type });
  if (error) throw new Error(`${file.name}: ${error.message}`);
  return { path, name: file.name, size: body.size, type };
}

/**
 * Opens a file in a new tab through a link that works for 5 minutes. The tab
 * is opened before the link is fetched, so browsers treat it as a click and
 * don't block it as a pop-up.
 */
export async function openFile(file: TaskFile): Promise<void> {
  const tab = window.open("", "_blank");
  const { data, error } = await supabase!.storage.from(ATTACHMENTS_BUCKET).createSignedUrl(file.path, 300);
  if (error || !data) {
    tab?.close();
    throw new Error(error?.message ?? "Couldn't open the file.");
  }
  if (tab) tab.location.href = data.signedUrl;
  else window.location.href = data.signedUrl;
}

export async function removeFile(file: TaskFile): Promise<void> {
  const { error } = await supabase!.storage.from(ATTACHMENTS_BUCKET).remove([file.path]);
  if (error) throw new Error(error.message);
}
