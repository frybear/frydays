// Supabase Edge Function: sends due task reminders as push notifications.
//
// Called every minute by the pg_cron job in schema.sql, and by the app:
//   { "action": "public-key" }            -> { publicKey } (created on first use)
//   { "action": "test", "endpoint": ... } -> sends a test notification to that device
//   {}                                     -> sends every reminder that is due
//
// It needs no secrets of its own: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
// are provided to every Edge Function, and the signing keys live in the
// push_keys table, which only this function can read. Nothing it does is
// harmful to trigger, so it runs without a signed-in user ("verify JWT" off).

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

// Identifies the sender to push services (Apple, Google, Mozilla) if they
// need to get in touch. Must be an https:// URL or a mailto: address.
const CONTACT = "https://frybear.github.io/frydays/";

// Reminders more than this late (e.g. after an outage) are skipped, not sent.
const STALE_MS = 60 * 60 * 1000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

type Keys = { public_key: string; private_key: string };
type Sub = { endpoint: string; p256dh: string; auth: string };

/** The signing keys, created and stored the first time they're needed. */
async function keys(): Promise<Keys> {
  const read = () => db.from("push_keys").select("public_key, private_key").eq("id", 1).maybeSingle();
  const { data, error } = await read();
  if (error) throw error;
  if (data) return data;
  const k = webpush.generateVAPIDKeys();
  await db
    .from("push_keys")
    .upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: "id", ignoreDuplicates: true });
  // Read back, in case another call created them at the same moment.
  const again = await read();
  if (again.error || !again.data) throw again.error ?? new Error("Could not create push keys");
  return again.data;
}

/** "14:30:00" -> "2:30 PM" */
function clock(t: string): string {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Sends to one device; forgets the device if the push service says it's gone. */
async function push(sub: Sub, payload: object): Promise<boolean> {
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 60 * 60 },
    );
    return true;
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    else console.error("push failed", status, (e as Error).message);
    return false;
  }
}

async function sendDue(): Promise<number> {
  const now = Date.now();
  const { data: due, error } = await db
    .from("tasks")
    .select("id, user_id, text, start_time, end_time, remind_offset")
    .is("reminded_at", null)
    .eq("done", false)
    .lte("remind_at", new Date(now).toISOString())
    .gte("remind_at", new Date(now - STALE_MS).toISOString())
    .limit(200);
  if (error) throw error;
  let sent = 0;
  for (const t of due ?? []) {
    // Claim the reminder first, so overlapping runs never send it twice.
    const { data: claimed } = await db
      .from("tasks")
      .update({ reminded_at: new Date().toISOString() })
      .eq("id", t.id)
      .is("reminded_at", null)
      .select("id");
    if (!claimed?.length) continue;

    const { data: subs } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", t.user_id);
    const when = t.start_time ? (t.end_time ? `${clock(t.start_time)}–${clock(t.end_time)}` : clock(t.start_time)) : "";
    const lead = t.remind_offset ? `in ${t.remind_offset >= 60 ? `${t.remind_offset / 60} h` : `${t.remind_offset} min`}` : "now";
    const payload = { title: t.text, body: when ? `${when} · starts ${lead}` : "", tag: t.id };
    for (const s of subs ?? []) if (await push(s, payload)) sent++;
  }
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const body = await req.json().catch(() => ({}));
    const k = await keys();
    webpush.setVapidDetails(CONTACT, k.public_key, k.private_key);

    if (body.action === "public-key") return json({ publicKey: k.public_key });

    if (body.action === "test") {
      const { data: sub } = await db
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .eq("endpoint", String(body.endpoint ?? ""))
        .maybeSingle();
      if (!sub) return json({ error: "This device isn't registered for notifications." }, 404);
      const ok = await push(sub, { title: "Frydays", body: "Notifications are working.", tag: "test" });
      return json({ sent: ok ? 1 : 0 });
    }

    return json({ sent: await sendDue() });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
