// The Greenate Tech mark: the rail's diamond knot as a solid badge, with the
// G cut out of it and a small ochre knot where the G's bar ends.
//
// Coloured from semantic tokens, so it follows the theme and a rebrand like
// every other element. The cut-out G shows the surface behind the badge, which
// defaults to the page; a badge placed on another surface sets --brand-mark-cut.
//
// Decorative by default, since it usually sits beside the written name. Pass
// `title` when the mark stands alone and has to be announced.

import styles from './BrandMark.module.css';

export function BrandMark({ size = 28, title, className }) {
  const classes = [styles.mark];
  if (className) classes.push(className);

  return (
    <svg
      className={classes.join(' ')}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <rect
        className={styles.badge}
        x="12"
        y="12"
        width="40"
        height="40"
        rx="10"
        transform="rotate(45 32 32)"
      />
      <path
        className={styles.cut}
        d="M40.4 24.9 A11 11 0 1 0 43 32 H37.5"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className={styles.knot}
        x="31.2"
        y="29.2"
        width="5.6"
        height="5.6"
        rx="1.3"
        transform="rotate(45 34 32)"
      />
    </svg>
  );
}
