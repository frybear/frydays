"use client";

import { useEffect, useState } from "react";
import { currentSubscription, disablePush, enablePush, pushSupport, sendTestPush } from "@/lib/push";
import Sheet from "./Sheet";
import styles from "./Sheet.module.css";

/**
 * Turns reminder notifications on or off for this device, with a test
 * button. Explains the Home Screen step on iPhone and iPad.
 */
export default function NotificationsSheet({
  onChange,
  onClose,
}: {
  /** Told whether this device now gets notifications. */
  onChange: (on: boolean) => void;
  onClose: () => void;
}) {
  const support = pushSupport();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    currentSubscription().then((s) => setOn(!!s));
  }, []);

  async function run(action: () => Promise<void>, done: string, nowOn?: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      if (nowOn !== undefined) {
        setOn(nowOn);
        onChange(nowOn);
      }
      setMessage({ text: done });
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true });
    }
    setBusy(false);
  }

  return (
    <Sheet label="Notifications" title="Notifications" onDismiss={onClose}>
      {support === "ios-needs-install" && (
        <p className={styles.body}>
          On iPhone and iPad, notifications only work from the Home Screen app. In Safari, tap{" "}
          <strong>Share</strong> → <strong>Add to Home Screen</strong>, open Frydays from there, sign in, and
          come back here.
        </p>
      )}
      {support === "unsupported" && (
        <p className={styles.body}>This browser can&apos;t show notifications from websites.</p>
      )}
      {support === "ok" && (
        <p className={styles.body}>
          {on === null
            ? "Checking…"
            : on
              ? "Reminders will be sent to this device, even when Frydays is closed."
              : "Get reminders on this device, even when Frydays is closed. Turn this on for each device you want them on."}
        </p>
      )}

      {message && <p className={message.error ? styles.errorText : styles.hint}>{message.text}</p>}

      <div className={styles.buttonRow}>
        {support === "ok" && on && (
          <>
            <button
              className={`${styles.cancel} ${styles.attach}`}
              disabled={busy}
              onClick={() => run(disablePush, "Notifications are off for this device.", false)}
            >
              Turn off
            </button>
            <button
              className={styles.cancel}
              disabled={busy}
              onClick={() => run(sendTestPush, "Test sent. It should arrive in a few seconds.")}
            >
              Send test
            </button>
          </>
        )}
        {support === "ok" && on === false && (
          <button
            className={styles.primary}
            disabled={busy}
            onClick={() => run(enablePush, "Notifications are on for this device.", true)}
          >
            {busy ? "Turning on…" : "Turn on"}
          </button>
        )}
        <button className={styles.cancel} onClick={onClose}>
          Close
        </button>
      </div>
    </Sheet>
  );
}
