import LinedList from "./LinedList";
import styles from "./Someday.module.css";

const LISTS = ["Someday", "Ideas", "Shopping", "Notes"];

/** Undated lists shown below the week, for tasks without a day. */
export default function Someday() {
  return (
    <section className={styles.section}>
      <div className={styles.grid}>
        {LISTS.map((name) => (
          <div key={name}>
            <h2 className={styles.heading}>{name}</h2>
            <LinedList rows={6} />
          </div>
        ))}
      </div>
    </section>
  );
}
