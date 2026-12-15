"use client";

import { useEffect, useState } from "react";
import { addDays, startOfWeek, weekDays, weekTitle } from "@/lib/dates";
import { useAuth } from "./AuthProvider";
import DayColumn from "./DayColumn";
import Someday from "./Someday";
import styles from "./WeekView.module.css";

const WEEKDAY_ROWS = 10;
const WEEKEND_ROWS = 4; // Sat + Sun share one column, so each gets fewer rows

export default function WeekView() {
  const { signOut } = useAuth();
  // "Today" is resolved in the browser (the page is statically exported,
  // so the build date would otherwise be baked into the HTML).
  const [today, setToday] = useState<Date | null>(null);
  const [weekStart, setWeekStart] = useState<Date | null>(null);

  useEffect(() => {
    const now = new Date();
    setToday(now);
    setWeekStart(startOfWeek(now));
  }, []);

  const days = weekStart ? weekDays(weekStart) : [];
  const [mon, tue, wed, thu, fri, sat, sun] = days;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{weekStart ? weekTitle(weekStart) : " "}</h1>
        <nav className={styles.nav}>
          <button
            className={styles.navButton}
            aria-label="Previous week"
            onClick={() => setWeekStart((w) => w && addDays(w, -7))}
          >
            ‹
          </button>
          <button
            className={styles.todayButton}
            onClick={() => today && setWeekStart(startOfWeek(today))}
          >
            Today
          </button>
          <button
            className={styles.navButton}
            aria-label="Next week"
            onClick={() => setWeekStart((w) => w && addDays(w, 7))}
          >
            ›
          </button>
          <button className={styles.todayButton} onClick={signOut}>
            Sign out
          </button>
        </nav>
      </header>

      {weekStart && today && (
        <section className={styles.week}>
          {[mon, tue, wed, thu, fri].map((d) => (
            <DayColumn key={d.toISOString()} date={d} today={today} rows={WEEKDAY_ROWS} />
          ))}
          <div className={styles.weekend}>
            <DayColumn date={sat} today={today} rows={WEEKEND_ROWS} />
            <DayColumn date={sun} today={today} rows={WEEKEND_ROWS} />
          </div>
        </section>
      )}

      <Someday />
    </main>
  );
}
