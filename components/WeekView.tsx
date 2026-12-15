"use client";

import { useEffect, useState } from "react";
import { addDays, startOfWeek, weekDays, weekTitle } from "@/lib/dates";
import { SOMEDAY_LISTS, dateKey, tasksIn, useTasks } from "@/lib/tasks";
import { useAuth } from "./AuthProvider";
import DayColumn from "./DayColumn";
import { SelectionProvider } from "./Selection";
import Someday from "./Someday";
import TaskDnd from "./TaskDnd";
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
  const listKeys = weekStart ? [...days.map(dateKey), ...SOMEDAY_LISTS.map((l) => l.key)] : [];
  const { tasks, error, clearError, actions, moves } = useTasks(listKeys);

  const day = (d: Date, rows: number) => (
    <DayColumn
      key={dateKey(d)}
      date={d}
      today={today!}
      listKey={dateKey(d)}
      tasks={tasksIn(tasks, dateKey(d))}
      rows={rows}
      actions={actions}
    />
  );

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

      {error && (
        <div className={styles.error} role="alert">
          Couldn&apos;t sync tasks: {error}
          <button className={styles.todayButton} onClick={clearError}>
            Dismiss
          </button>
        </div>
      )}

      <SelectionProvider>
        <TaskDnd tasks={tasks} moves={moves}>
          {weekStart && today && (
            <section className={styles.week}>
              {[mon, tue, wed, thu, fri].map((d) => day(d, WEEKDAY_ROWS))}
              <div className={styles.weekend}>
                {day(sat, WEEKEND_ROWS)}
                {day(sun, WEEKEND_ROWS)}
              </div>
            </section>
          )}

          <Someday tasks={tasks} actions={actions} />
        </TaskDnd>
      </SelectionProvider>
    </main>
  );
}
