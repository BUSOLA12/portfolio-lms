'use client';

// The frame every auth screen shares: a top bar with the wordmark, one centred
// column, and a footer link. On a phone the column runs edge to edge; from a
// tablet up it sits on a raised surface.

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Badge } from '../elements/Badge/Badge.js';
import { LearningMark } from '../brand/LearningMark.js';
import { LegalLinks } from '../marketing/LearningFooter.js';
import { HaloArt } from './HaloArt.js';
import styles from './AuthShell.module.css';

function BackButton() {
  const router = useRouter();

  // A screen opened from an email link has no history to go back to, so it
  // falls back to the home page rather than doing nothing.
  function goBack() {
    if (window.history.length > 1) router.back();
    else router.push('/');
  }

  return (
    <button type="button" className={styles.back} onClick={goBack} aria-label="Back">
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M19 12H5M11 6l-6 6 6 6" />
      </svg>
    </button>
  );
}

export function Wordmark() {
  return (
    <Link href="/learning" className={styles.wordmark}>
      <LearningMark size={30} />
      <span>
        Greenate <span className={styles['wordmark-learning']}>Learning</span>
      </span>
    </Link>
  );
}

/**
 * @param {object} props
 * @param {boolean} [props.back]   show the back button (phones only)
 * @param {{ href: string, label: string }} [props.headerLink]
 * @param {{ text: string, href: string, label: string }} [props.footer]
 * @param {boolean} [props.wide]   the wider desktop panel, for two-column forms
 * @param {boolean} [props.center] centre a short status screen vertically
 */
export function AuthShell({
  back = true,
  headerLink,
  footer,
  wide = false,
  center = false,
  children,
}) {
  const classes = [styles.shell];
  if (wide) classes.push(styles.wide);
  if (center) classes.push(styles.center);

  return (
    <div className={classes.join(' ')}>
      <header className={styles.header}>
        <span className={styles.slot}>{back ? <BackButton /> : null}</span>
        <Wordmark />
        <span className={`${styles.slot} ${styles['slot-end']}`}>
          {headerLink ? (
            <Link href={headerLink.href} className={styles['header-link']}>
              {headerLink.label}
            </Link>
          ) : null}
        </span>
      </header>

      <main className={styles.main}>
        <div className={styles.panel}>{children}</div>
      </main>

      {footer ? (
        <p className={styles.footer}>
          {footer.text}{' '}
          <Link href={footer.href} className={styles['footer-link']}>
            {footer.label}
          </Link>
        </p>
      ) : null}

      {/* On every auth screen: the policies anyone signing up agrees to. */}
      <LegalLinks className={styles.legal} />
    </div>
  );
}

/** Illustration, optional badge, headline and one line of support. */
export function AuthHero({ art, artSize = 168, badge, title, children }) {
  return (
    <div className={styles.hero}>
      {art ? <HaloArt variant={art} size={artSize} /> : null}
      <div className={styles['hero-text']}>
        {badge ? <Badge state="done">{badge}</Badge> : null}
        <h1 className={styles.title}>{title}</h1>
        {children ? <p className={styles.lede}>{children}</p> : null}
      </div>
    </div>
  );
}

/** The vertical stack every auth form uses. */
export function AuthForm({ onSubmit, children, ...props }) {
  function handleSubmit(event) {
    event.preventDefault();
    onSubmit?.(event);
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate {...props}>
      {children}
    </form>
  );
}

/** Two fields side by side from a tablet up; stacked on a phone. */
export function FieldPair({ children }) {
  return <div className={styles.pair}>{children}</div>;
}

/** A text link that reads as a quiet action — "Forgot password?". */
export function QuietLink({ href, align = 'center', children }) {
  return (
    <div className={align === 'end' ? styles['quiet-row-end'] : styles['quiet-row']}>
      <Link href={href} className={styles['quiet-link']}>
        {children}
      </Link>
    </div>
  );
}

export function ArrowIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
