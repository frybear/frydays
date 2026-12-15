import { dayName, isSameDay } from "@/lib/dates";
import LinedList from "./LinedList";
import styles from "./DayColumn.module.css";

type Props = {
  date: Date;
  today: Date;
  rows: number;
};

export default function DayColumn({ date, today, rows }: Props) {
  const isToday = isSameDay(date, today);
  const isPast = date < today && !isToday;

  return (
    <div className={`${styles.day} ${isPast ? styles.past : ""}`}>
      <div className={`${styles.heading} ${isToday ? styles.today : ""}`}>
        <span className={styles.date}>{date.getDate()}</span>
        <span className={styles.name}>{dayName(date)}</span>
      </div>
      <LinedList rows={rows} />
    </div>
  );
}
