"use client";

import styles from "./Sheet.module.css";

/**
 * A modal panel: centered on desktop, sliding up from the bottom on phones.
 * Clicking the backdrop calls onDismiss.
 */
export default function Sheet({
  label,
  title,
  subtitle,
  onDismiss,
  children,
}: {
  label: string;
  title: string;
  subtitle?: string;
  onDismiss: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.backdrop} onClick={onDismiss}>
      <div
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.header}>
          <h2 className={styles.title}>{title}</h2>
          {subtitle && <p className={styles.taskText}>{subtitle}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}
