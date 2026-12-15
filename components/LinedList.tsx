import styles from "./LinedList.module.css";

/** An empty notebook-style list. Rows will later hold tasks. */
export default function LinedList({ rows }: { rows: number }) {
  return (
    <ul className={styles.list}>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className={styles.row} />
      ))}
    </ul>
  );
}
