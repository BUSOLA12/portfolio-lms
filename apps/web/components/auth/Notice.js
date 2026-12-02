// Notice — an inline message above a form: wrong details, too many attempts,
// a guardian invited.
//
// Not a fifth state. Like Toast, it reports what just happened rather than
// where a learner has got to, so its three tones borrow the existing state
// tokens — overdue for an error, active for a warning, done for success — and
// the platform still publishes exactly four.

import styles from './Notice.module.css';

const TONES = {
  error: { className: styles.error, glyph: '!' },
  warning: { className: styles.warning, glyph: '!' },
  success: { className: styles.success, glyph: '✓' },
};

export function Notice({ tone = 'error', title, children }) {
  const { className, glyph } = TONES[tone] ?? TONES.error;

  return (
    <div
      className={`${styles.notice} ${className}`}
      // A refusal interrupts; a confirmation waits its turn.
      role={tone === 'success' ? 'status' : 'alert'}
    >
      <span className={styles.glyph} aria-hidden="true">
        {glyph}
      </span>
      <div className={styles.text}>
        {title ? <p className={styles.title}>{title}</p> : null}
        <p className={styles.body}>{children}</p>
      </div>
    </div>
  );
}

/** A number inside a notice, set in mono — the countdown in "try again in 12 minutes". */
export function NoticeNumber({ children }) {
  return <span className={styles.number}>{children}</span>;
}
