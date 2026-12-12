// The footer for Greenate Learning's public pages (step 1.14): the company,
// and the Privacy Policy and Terms. A server component.

import Link from 'next/link';

import styles from './LearningFooter.module.css';

export function LearningFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <span>© Greenate Tech</span>
        <LegalLinks />
      </div>
    </footer>
  );
}

/** "Privacy · Terms", also shown under every auth screen. */
export function LegalLinks({ className }) {
  const classes = [styles.legal];
  if (className) classes.push(className);

  return (
    <nav aria-label="Legal" className={classes.join(' ')}>
      <Link href="/privacy" className={styles.link}>
        Privacy
      </Link>
      <span aria-hidden="true">·</span>
      <Link href="/terms" className={styles.link}>
        Terms
      </Link>
    </nav>
  );
}
