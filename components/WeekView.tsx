"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, startOfWeek, weekDays, weekTitle } from "@/lib/dates";
import { dateKey, tasksIn, useTasks } from "@/lib/tasks";
import { useLists } from "@/lib/lists";
import { useCalendarEvents, useCalendars } from "@/lib/calendars";
import { currentSubscription, registerServiceWorker } from "@/lib/push";
import { useSettings } from "@/lib/settings";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { useAuth } from "./AuthProvider";
import DayColumn from "./DayColumn";
import MonthCalendar from "./MonthCalendar";
import NotificationsSheet from "./NotificationsSheet";
import SettingsSheet from "./SettingsSheet";
import BackupSheet from "./BackupSheet";
import { SelectionProvider } from "./Selection";
import Someday from "./Someday";
import TaskDnd from "./TaskDnd";
import Yarn, { type YarnHandle } from "./Yarn";
import { TaskPanelsProvider } from "./TaskPanels";
import styles from "./WeekView.module.css";

const WEEKDAY_ROWS = 10;
const WEEKEND_ROWS = 4; // Sat + Sun share one column, so each gets fewer rows
const PHONE_DAY_ROWS = 8;
const PHONE_WEEK_ROWS = 1; // phone week view: just one empty line per day to add to
const PHONE_SOMEDAY_ROWS = 3;
const SOMEDAY_ROWS = 6;


// A horizontal swipe longer than this (px), and mostly sideways, changes day.
const SWIPE_MIN = 60;

export default function WeekView() {
  const { signOut } = useAuth();
  const phone = useMediaQuery("(max-width: 700px)");

  // "Today" is resolved in the browser (the page is statically exported,
  // so the build date would otherwise be baked into the HTML).
  const [today, setToday] = useState<Date | null>(null);
  // The day being looked at: the phone view shows it, the week view shows its week.
  const [current, setCurrent] = useState<Date | null>(null);
  // Which way the phone view last moved, for the slide-in animation.
  const [slide, setSlide] = useState<"next" | "prev" | null>(null);
  // Phones show all days stacked, or one day at a time (a setting).
  const { settings, update } = useSettings();
  const dayMode = phone && settings.phoneView === "day";
  const { lists } = useLists();

  useEffect(() => {
    const now = new Date();
    setToday(now);
    setCurrent(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  }, []);

  // Reminder notifications on this device: the service worker is registered
  // on every visit, so the browser keeps delivering reminders.
  const [notificationsOn, setNotificationsOn] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const yarn = useRef<YarnHandle>(null);
  const [showBackup, setShowBackup] = useState(false);
  useEffect(() => {
    registerServiceWorker()?.catch(() => {});
    currentSubscription()
      .then((s) => setNotificationsOn(!!s))
      .catch(() => {});
  }, []);

  const weekStart = current ? startOfWeek(current) : null;
  const days = weekStart ? weekDays(weekStart) : [];
  const [mon, tue, wed, thu, fri, sat, sun] = days;
  // The whole week is loaded even on a phone, so swiping within it is instant.
  const listKeys = weekStart ? [...days.map(dateKey), ...lists.map((l) => l.key)] : [];
  const { tasks, error, clearError, actions, moves } = useTasks(listKeys);
  const { byDay: eventsByDay, failed: calendarsFailed } = useCalendarEvents(days);
  const { calendars } = useCalendars();
  const [calendarNoticeOff, setCalendarNoticeOff] = useState(false);

  const step = (dir: 1 | -1) => {
    setSlide(dir === 1 ? "next" : "prev");
    setCurrent((c) => c && addDays(c, dir * (dayMode ? 1 : 7)));
  };
  const goToday = () => {
    if (!today) return;
    setSlide(null);
    setCurrent(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  };

  // Swipe detection for phones (a day, or a week in the week view). A drag (press and hold on a
  // task) also moves the finger sideways, so swipes are ignored during one.
  const dragging = useRef(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || dragging.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) >= SWIPE_MIN && Math.abs(dx) > 1.5 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
  };

  const day = (d: Date, rows: number) => (
    <DayColumn
      key={dateKey(d)}
      date={d}
      today={today!}
      listKey={dateKey(d)}
      tasks={tasksIn(tasks, dateKey(d))}
      rows={rows}
      actions={actions}
      events={eventsByDay.get(dateKey(d))}
    />
  );

  const title = !current
    ? " "
    : dayMode
      ? current.toLocaleDateString(undefined, { month: "long", year: "numeric" })
      : weekTitle(weekStart!);
  const unit = dayMode ? "day" : "week";

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{title}</h1>
        <nav className={styles.nav}>
          <button className={styles.navButton} aria-label={`Previous ${unit}`} onClick={() => step(-1)}>
            ‹
          </button>
          <button className={styles.todayButton} onClick={goToday}>
            Today
          </button>
          <button className={styles.navButton} aria-label={`Next ${unit}`} onClick={() => step(1)}>
            ›
          </button>
          <button
            className={`${styles.navButton} ${settings.showCalendar ? styles.pressed : ""}`}
            aria-label="Month calendar"
            aria-pressed={settings.showCalendar}
            title="Month calendar"
            onClick={() => update({ showCalendar: !settings.showCalendar })}
          >
            <CalendarIcon />
          </button>
          <button
            className={styles.navButton}
            aria-label={notificationsOn ? "Notifications (on)" : "Notifications"}
            title="Notifications"
            onClick={() => setShowNotifications(true)}
          >
            <span className={notificationsOn ? styles.bellOn : styles.bellOff}>🔔</span>
          </button>
          <button
            className={styles.navButton}
            aria-label="Ball of yarn"
            title="Ball of yarn (click or tap it to bat it; Esc puts them away)"
            onClick={(e) => yarn.current?.spawn(e.currentTarget.getBoundingClientRect())}
          >
            <YarnIcon />
          </button>
          <button
            className={styles.navButton}
            aria-label="Settings"
            title="Settings"
            onClick={() => setShowSettings(true)}
          >
            ⚙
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

      {calendarsFailed.length > 0 && !calendarNoticeOff && (
        <div className={styles.calendarNotice} role="status">
          {calendarsFailed
            .map((f) => {
              const name = calendars.find((c) => c.id === f.id)?.name;
              return name ? `Couldn't load “${name}”: ${f.error}` : `Couldn't load calendars: ${f.error}`;
            })
            .join(" ")}
          <button className={styles.todayButton} onClick={() => setCalendarNoticeOff(true)}>
            Dismiss
          </button>
        </div>
      )}

      <SelectionProvider>
        <TaskPanelsProvider
          actions={actions}
          today={today}
          notificationsOn={notificationsOn}
          onRepeatChanged={moves.reload}
        >
          <TaskDnd
            tasks={tasks}
            moves={moves}
            onDraggingChange={(d) => (dragging.current = d)}
            onEdge={step}
            unit={unit}
            moveTo={actions.moveTo}
          >
            {current && today && settings.showCalendar && (
              <MonthCalendar
                current={current}
                today={today}
                tasks={tasks}
                onPick={(d) => {
                  setSlide(null);
                  setCurrent(d);
                  // On a phone, get the calendar out of the way of the chosen week/day.
                  if (phone) update({ showCalendar: false });
                }}
              />
            )}

            {current && today && dayMode && (
              <section className={styles.dayView} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
                <div
                  key={dateKey(current)}
                  className={slide === "next" ? styles.fromRight : slide === "prev" ? styles.fromLeft : ""}
                >
                  {day(current, PHONE_DAY_ROWS)}
                </div>
              </section>
            )}

            {current && today && phone && !dayMode && (
              <section
                className={styles.phoneWeek}
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
              >
                <div
                  key={dateKey(weekStart!)}
                  className={slide === "next" ? styles.fromRight : slide === "prev" ? styles.fromLeft : ""}
                >
                  {days.map((d) => day(d, PHONE_WEEK_ROWS))}
                </div>
              </section>
            )}

            {current && today && !phone && (
              <section className={styles.week}>
                {[mon, tue, wed, thu, fri].map((d) => day(d, WEEKDAY_ROWS))}
                <div className={styles.weekend}>
                  {day(sat, WEEKEND_ROWS)}
                  {day(sun, WEEKEND_ROWS)}
                </div>
              </section>
            )}

            <Someday
              tasks={tasks}
              actions={actions}
              rows={phone ? PHONE_SOMEDAY_ROWS : SOMEDAY_ROWS}
              layout={phone && !dayMode ? "stack" : "row"}
            />
          </TaskDnd>
        </TaskPanelsProvider>
      </SelectionProvider>

      {showSettings && (
        <SettingsSheet
          onClose={() => setShowSettings(false)}
          onBackup={() => {
            setShowSettings(false);
            setShowBackup(true);
          }}
        />
      )}
      {showBackup && <BackupSheet onClose={() => setShowBackup(false)} />}

      {showNotifications && (
        <NotificationsSheet onChange={setNotificationsOn} onClose={() => setShowNotifications(false)} />
      )}
      <Yarn ref={yarn} />
    </main>
  );
}

/** A small pink ball of yarn with a loose end. */
function YarnIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 20 20" aria-hidden style={{ verticalAlign: "middle" }}>
      <path d="M13.6 14.2Q15.5 18.6 19 17" fill="none" stroke="#d26f8a" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="9" cy="9" r="7" fill="#f4a7b9" stroke="#d26f8a" strokeWidth="1.3" />
      <g fill="none" stroke="#d26f8a" strokeWidth="1.1" strokeLinecap="round">
        <path d="M2.6 7Q9 9.6 15.4 7M2.4 10.6Q9 13.2 15.6 10.6" />
        <path d="M6 2.6Q9.6 9 6.6 15.6M10.6 2.2Q13.6 8 12 15.4" />
      </g>
      <ellipse cx="6.4" cy="5.6" rx="1.8" ry="1.2" fill="#fff" opacity="0.5" />
    </svg>
  );
}

/** A small calendar page. */
function CalendarIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden style={{ verticalAlign: "middle" }}>
      <rect x="2" y="3" width="12" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="5.5" cy="9.5" r="0.9" fill="currentColor" />
      <circle cx="8" cy="9.5" r="0.9" fill="currentColor" />
      <circle cx="10.5" cy="9.5" r="0.9" fill="currentColor" />
    </svg>
  );
}
