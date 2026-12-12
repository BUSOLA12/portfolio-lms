// The Greenate Learning header for public pages (step 1.14): the mark and
// name, with Log in and Register. Shared by the Greenate Learning home and the
// legal pages. A server component: it ships no JavaScript.

import Link from 'next/link';

import { LearningMark } from '../brand/LearningMark.js';
import styles from './LearningHeader.module.css';

export function LearningHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/learning" className={styles.wordmark}>
          {/* Drawn at 40 so it keeps its full detail; CSS sets the size. */}
          <LearningMark size={40} className={styles.mark} />
          {/* The Greenate Learning lockup (D24), as on the auth screens. */}
          <span>
            Greenate <span className={styles['wordmark-learning']}>Learning</span>
          </span>
        </Link>
        <nav aria-label="Account" className={styles.nav}>
          <Link href="/login" className={styles.login}>
            Log in
          </Link>
          <Link href="/register" className={styles.register}>
            Register
          </Link>
        </nav>
      </div>
    </header>
  );
}
