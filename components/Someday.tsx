import { SOMEDAY_LISTS, tasksIn, type Task, type TaskActions } from "@/lib/tasks";
import TaskList from "./TaskList";
import styles from "./Someday.module.css";

/** Undated lists shown below the week, for tasks without a day. */
export default function Someday({
  tasks,
  actions,
  rows,
}: {
  tasks: Task[];
  actions: TaskActions;
  rows: number;
}) {
  return (
    <section className={styles.section}>
      <div className={styles.grid}>
        {SOMEDAY_LISTS.map(({ key, name }) => (
          <div key={key}>
            <h2 className={styles.heading}>{name}</h2>
            <TaskList listKey={key} tasks={tasksIn(tasks, key)} minRows={rows} actions={actions} />
          </div>
        ))}
      </div>
    </section>
  );
}
