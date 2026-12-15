"use client";

import { supabase } from "./supabase";

/** The Supabase Edge Function that sends reminders (supabase/functions/send-reminders). */
export const REMINDER_FUNCTION = "send-reminders";

export type PushSupport =
  | "ok"
  /** iPhone/iPad Safari: web notifications only work from a Home Screen app. */
  | "ios-needs-install"
  | "unsupported";

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const ok = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (ok) return "ok";
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios ? "ios-needs-install" : "unsupported";
}

/** Registers the service worker (sw.js, next to the page). Safe to call repeatedly. */
export function registerServiceWorker(): Promise<ServiceWorkerRegistration> | null {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.register("sw.js", { scope: "./" });
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const reg = registerServiceWorker();
  if (!reg) throw new Error("This browser can't show notifications.");
  await reg;
  return navigator.serviceWorker.ready;
}

async function callFunction<T>(body: object): Promise<T> {
  const { data, error } = await supabase!.functions.invoke(REMINDER_FUNCTION, { body });
  if (error) {
    // Show the function's own message when it sent one.
    const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(detail?.error ?? error.message);
  }
  return data as T;
}

/** "AAA-_B" (base64url) -> bytes, as pushManager.subscribe wants the key. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** This device's subscription, if notifications are on here. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "ok") return null;
  const reg = await navigator.serviceWorker.getRegistration("./");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Asks permission, subscribes this device and saves it for the signed-in user. */
export async function enablePush(): Promise<void> {
  if (!supabase) throw new Error("Not configured.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked for this site. Allow them in your browser or phone settings, then try again."
        : "Notifications weren't allowed.",
    );
  }
  const reg = await registration();
  const { publicKey } = await callFunction<{ publicKey: string }>({ action: "public-key" });
  let sub = await reg.pushManager.getSubscription();
  // A subscription made with other keys can't receive our notifications.
  if (sub) {
    const existing = sub.options.applicationServerKey;
    const same =
      existing && btoa(String.fromCharCode(...new Uint8Array(existing))) === btoa(String.fromCharCode(...keyBytes(publicKey)));
    if (!same) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  const json = sub.toJSON();
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert({ endpoint: sub.endpoint, p256dh: json.keys!.p256dh, auth: json.keys!.auth }, { onConflict: "endpoint" });
  if (error) throw new Error(error.message);
}

/** Turns notifications off for this device. */
export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await supabase?.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

/** Sends a test notification to this device. */
export async function sendTestPush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) throw new Error("Notifications aren't on for this device.");
  const { sent } = await callFunction<{ sent: number }>({ action: "test", endpoint: sub.endpoint });
  if (!sent) {
    throw new Error(
      "The browser's push service didn't accept the test. Turn notifications off and on again here, then retry.",
    );
  }
}
