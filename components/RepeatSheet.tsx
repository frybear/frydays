"use client";

import { useEffect, useState } from "react";
import { keyDate, type Task } from "@/lib/tasks";
import {
  WEEKDAY_NAMES,
  applyToLater,
  deleteFrom,
  describeRule,
  loadSeries,
  ordinal,
  setRepeat,
  weekday,
  type Freq,
  type Rule,
  type Series,
} from "@/lib/repeat";
import Sheet from "./Sheet";
import styles from "./Sheet.module.css";

type Preset = "none" | "day" | "weekday" | "week" | "week2" | "month" | "year" | "custom";

const UNITS: { value: Freq; one: string; many: string }[] = [
  { value: "day", one: "day", many: "days" },
  { value: "week", one: "week", many: "weeks" },
  { value: "month", one: "month", many: "months" },
  { value: "year", one: "year", many: "years" },
];

/** The rule a preset stands for, counted from `day`. */
function presetRule(p: Exclude<Preset, "none" | "custom">, day: Date): Omit<Rule, "ends_on"> {
  const wd = [weekday(day)];
  switch (p) {
    case "day":
      return { freq: "day", every: 1, weekdays: null };
    case "weekday":
      return { freq: "week", every: 1, weekdays: [0, 1, 2, 3, 4] };
    case "week":
      return { freq: "week", every: 1, weekdays: wd };
    case "week2":
      return { freq: "week", every: 2, weekdays: wd };
    case "month":
      return { freq: "month", every: 1, weekdays: null };
    case "year":
      return { freq: "year", every: 1, weekdays: null };
  }
}

const sameRule = (a: Omit<Rule, "ends_on">, b: Omit<Rule, "ends_on">) =>
  a.freq === b.freq &&
  a.every === b.every &&
  (a.freq !== "week" || [...(a.weekdays ?? [])].sort().join() === [...(b.weekdays ?? [])].sort().join());

/** A series' rule, with a weekly rule's days spelled out. */
const ruleOf = (s: Series): Omit<Rule, "ends_on"> => ({
  freq: s.freq,
  every: s.every,
  weekdays: s.freq === "week" ? (s.weekdays?.length ? s.weekdays : [weekday(keyDate(s.starts_on)!)]) : null,
});

/** Which preset a series' rule matches, if any (as seen from `day`). */
function presetOf(s: Series, day: Date): Preset {
  const presets = ["day", "weekday", "week", "week2", "month", "year"] as const;
  return presets.find((p) => sameRule(presetRule(p, day), ruleOf(s))) ?? "custom";
}

/**
 * "Repeat…": how a day's task repeats (from that day on), and when it stops.
 * For a repeating task it also offers copying this day's version to the
 * later copies, and deleting this and the later ones.
 */
export default function RepeatSheet({
  task,
  onChanged,
  onClose,
}: {
  task: Task;
  /** After the repeat changed (tasks on screen should be read again), with a short message. */
  onChanged: (message: string) => void;
  onClose: () => void;
}) {
  const dayKey = task.series_date ?? task.list_key;
  const day = keyDate(dayKey)!;
  const [series, setSeries] = useState<Series | null>(null);
  const [loading, setLoading] = useState(!!task.series_id);
  const [preset, setPreset] = useState<Preset>(task.series_id ? "custom" : "week");
  const [freq, setFreq] = useState<Freq>("week");
  const [every, setEvery] = useState(1);
  const [weekdays, setWeekdays] = useState<number[]>([weekday(day)]);
  const [ends, setEnds] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Which delete is waiting for "Yes": from this copy on, or only after it. */
  const [confirmDelete, setConfirmDelete] = useState<"from" | "after" | null>(null);

  useEffect(() => {
    if (!task.series_id) return;
    loadSeries(task.series_id)
      .then((s) => {
        if (!s) return setPreset("none");
        setSeries(s);
        setPreset(presetOf(s, day));
        setFreq(s.freq);
        setEvery(s.every);
        if (s.freq === "week") setWeekdays(ruleOf(s).weekdays!);
        setEnds(s.ends_on ?? "");
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.series_id]);

  const rule: Rule | null =
    preset === "none"
      ? null
      : {
          ...(preset === "custom"
            ? { freq, every: Math.min(99, Math.max(1, every || 1)), weekdays: freq === "week" ? weekdays : null }
            : presetRule(preset, day)),
          ends_on: ends || null,
        };
  const unchanged = series
    ? rule !== null && sameRule(rule, ruleOf(series)) && rule.ends_on === series.ends_on
    : rule === null;
  const endsBeforeStart = !!ends && ends < dayKey;
  const noDays = rule?.freq === "week" && !rule.weekdays?.length;

  async function run(work: () => Promise<string>) {
    setBusy(true);
    setError(null);
    try {
      onChanged(await work());
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const save = () =>
    unchanged
      ? onClose()
      : run(async () => {
          await setRepeat(task, rule);
          if (!rule) return "Stopped repeating";
          const text = describeRule(rule, day);
          return `Repeats ${text[0].toLowerCase()}${text.slice(1)}`;
        });

  const names = WEEKDAY_NAMES("short");
  const dayLong = day.toLocaleDateString(undefined, { weekday: "long" });
  const dateText = day.toLocaleDateString(undefined, { month: "long", day: "numeric" });
  const options: { value: Preset; label: string }[] = [
    { value: "none", label: "Doesn't repeat" },
    { value: "day", label: "Every day" },
    { value: "weekday", label: "Every weekday (Monday to Friday)" },
    { value: "week", label: `Every week on ${dayLong}` },
    { value: "week2", label: `Every 2 weeks on ${dayLong}` },
    { value: "month", label: `Every month on the ${ordinal(day.getDate())}` },
    { value: "year", label: `Every year on ${dateText}` },
    { value: "custom", label: "Custom…" },
  ];

  return (
    <Sheet label="Repeat task" title="Repeat" subtitle={task.text} onDismiss={onClose}>
      {loading ? (
        <p className={styles.body}>Loading…</p>
      ) : (
        <>
          {series && (
            <p className={styles.body}>
              Now: {describeRule(series, keyDate(series.starts_on)!)}, since{" "}
              {keyDate(series.starts_on)!.toLocaleDateString(undefined, { month: "short", day: "numeric" })}.
              Changes here apply from this day on.
            </p>
          )}
          <label className={styles.timeField}>
            Repeats
            <select className={styles.date} value={preset} onChange={(e) => setPreset(e.target.value as Preset)}>
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          {preset === "custom" && (
            <>
              <div className={styles.timeRow}>
                <label className={styles.timeField}>
                  Every
                  <input
                    className={styles.date}
                    type="number"
                    min={1}
                    max={99}
                    value={every}
                    onChange={(e) => setEvery(Number(e.target.value))}
                  />
                </label>
                <label className={styles.timeField}>
                  <span aria-hidden>&nbsp;</span>
                  <select
                    className={styles.date}
                    aria-label="Unit"
                    value={freq}
                    onChange={(e) => setFreq(e.target.value as Freq)}
                  >
                    {UNITS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {every === 1 ? u.one : u.many}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {freq === "week" && (
                <div className={styles.weekdays} role="group" aria-label="On these days">
                  {names.map((n, i) => (
                    <button
                      key={i}
                      type="button"
                      className={`${styles.weekdayToggle} ${weekdays.includes(i) ? styles.weekdayOn : ""}`}
                      aria-pressed={weekdays.includes(i)}
                      onClick={() =>
                        setWeekdays((w) => (w.includes(i) ? w.filter((x) => x !== i) : [...w, i].sort()))
                      }
                    >
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {preset !== "none" && (
            <label className={styles.timeField}>
              Ends
              <div className={styles.pickRow}>
                <select
                  className={styles.date}
                  aria-label="Ends"
                  value={ends ? "on" : "never"}
                  onChange={(e) => setEnds(e.target.value === "on" ? dateIn(day, 3) : "")}
                >
                  <option value="never">Never</option>
                  <option value="on">On a date</option>
                </select>
                {ends && (
                  <input
                    className={styles.date}
                    type="date"
                    aria-label="Last day"
                    min={dayKey}
                    value={ends}
                    onChange={(e) => setEnds(e.target.value)}
                  />
                )}
              </div>
            </label>
          )}
          {endsBeforeStart && <p className={styles.errorText}>The last day can&apos;t be before this one.</p>}
          {noDays && <p className={styles.errorText}>Pick at least one day.</p>}

          {series && (
            <div className={styles.repeatExtras}>
              <p className={styles.hint}>
                Each day&apos;s copy can be changed, checked off, moved or deleted on its own.
              </p>
              <div className={styles.buttonRow}>
                <button
                  className={`${styles.cancel} ${styles.attach}`}
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const n = await applyToLater(task);
                      return n ? `Updated ${n} later ${n === 1 ? "copy" : "copies"}` : "Later copies will match this one";
                    })
                  }
                >
                  Use this version for later days
                </button>
                {confirmDelete ? (
                  <>
                    <span className={styles.confirmText}>
                      {confirmDelete === "after" ? "Delete the later copies?" : "Delete this and the later copies?"}
                    </span>
                    <button className={styles.cancel} onClick={() => setConfirmDelete(null)}>
                      Keep
                    </button>
                    <button
                      className={`${styles.cancel} ${styles.danger}`}
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await deleteFrom(task, confirmDelete === "after");
                          return confirmDelete === "after" ? "Deleted later copies" : "Deleted this and later copies";
                        })
                      }
                    >
                      Yes, delete
                    </button>
                  </>
                ) : (
                  <>
                    <button className={`${styles.cancel} ${styles.danger}`} onClick={() => setConfirmDelete("after")}>
                      Delete later…
                    </button>
                    <button className={`${styles.cancel} ${styles.danger}`} onClick={() => setConfirmDelete("from")}>
                      Delete this and later…
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {error && <p className={styles.errorText}>{error}</p>}

      <div className={styles.buttonRow}>
        <button className={styles.cancel} onClick={onClose}>
          Cancel
        </button>
        <button
          className={styles.primary}
          disabled={loading || busy || endsBeforeStart || noDays}
          onClick={save}
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </Sheet>
  );
}

/** A date some months after a day, as "YYYY-MM-DD" (a starting point for "Ends on"). */
function dateIn(day: Date, months: number) {
  const d = new Date(day.getFullYear(), day.getMonth() + months, day.getDate());
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${String(d.getDate()).padStart(2, "0")}`;
}
