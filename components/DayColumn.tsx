import { dayName, isSameDay } from "@/lib/dates";
import type { Task, TaskActions } from "@/lib/tasks";
import type { CalEvent } from "@/lib/calendars";
import EventList from "./EventList";
import TaskList from "./TaskList";
import styles from "./DayColumn.module.css";

type Props = {
  date: Date;
  today: Date;
  listKey: string;
  tasks: Task[];
  rows: number;
  actions: TaskActions;
  /** Calendar events on this day, shown above the tasks. */
  events?: CalEvent[];
};

export default function DayColumn({ date, today, listKey, tasks, rows, actions, events = [] }: Props) {
  const isToday = isSameDay(date, today);
  const isPast = date < today && !isToday;

  return (
    <div className={`${styles.day} ${isPast ? styles.past : ""}`}>
      <div className={`${styles.heading} ${isToday ? styles.today : ""}`}>
        <span className={styles.date}>{date.getDate()}</span>
        <span className={styles.name}>{dayName(date)}</span>
      </div>
      <EventList events={events} day={date} />
      <TaskList listKey={listKey} tasks={tasks} minRows={rows} actions={actions} />
    </div>
  );
}
