// The Greenate Learning mark: a graduation cap over a G, above an open book.
// Drawn from the Greenate Learning logo canvas and recoloured to the design
// system (D24): the cap and left page in --brand-ink, the G and right page in
// --brand-green, so it follows the theme.
//
// Below 40 pixels it switches to the compact drawing the canvas specifies: no
// tassel, and heavier strokes, because thin detail turns to blur at that size.
//
// Decorative by default, since it usually sits beside the written name. Pass
// `title` when the mark stands alone and has to be announced.

import styles from './BrandMark.module.css';

const COMPACT_BELOW = 40;

export function LearningMark({ size = 32, title, className }) {
  const compact = size < COMPACT_BELOW;
  const classes = [styles.mark];
  if (className) classes.push(className);

  return (
    <svg
      className={classes.join(' ')}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <polygon className={styles['learning-ink']} points="60,6 104,22 60,38 16,22" />
      {compact ? null : (
        <>
          <path
            className={styles['learning-ink-line']}
            d="M92 28.5 V43"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          <circle className={styles['learning-ink']} cx="92" cy="46" r="3.6" />
        </>
      )}
      <path
        className={styles['learning-green-line']}
        d="M75.32 58.14 A20 20 0 1 0 80 71 H62"
        strokeWidth={compact ? 12 : 9}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        className={styles['learning-ink-line']}
        d="M14 94 Q38 96 58 110"
        strokeWidth={compact ? 9 : 6}
        strokeLinecap="round"
        fill="none"
      />
      <path
        className={styles['learning-green-line']}
        d="M62 110 Q82 96 106 94"
        strokeWidth={compact ? 9 : 6}
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
