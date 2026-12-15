import { dayName, isSameDay } from "@/lib/dates";
import type { Task, TaskActions } from "@/lib/tasks";
import TaskList from "./TaskList";
import styles from "./DayColumn.module.css";

type Props = {
  date: Date;
  today: Date;
  listKey: string;
  tasks: Task[];
  rows: number;
  actions: TaskActions;
};

export default function DayColumn({ date, today, listKey, tasks, rows, actions }: Props) {
  const isToday = isSameDay(date, today);
  const isPast = date < today && !isToday;

  return (
    <div className={`${styles.day} ${isPast ? styles.past : ""}`}>
      <div className={`${styles.heading} ${isToday ? styles.today : ""}`}>
        <span className={styles.date}>{date.getDate()}</span>
        <span className={styles.name}>{dayName(date)}</span>
      </div>
      <TaskList listKey={listKey} tasks={tasks} minRows={rows} actions={actions} />
    </div>
  );
}
