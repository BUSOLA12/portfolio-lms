// HaloArt — the illustration that sits on the halo (D22).
//
// Built from shapes and icon strokes rather than shipped as images: it costs a
// few hundred bytes instead of a download on metered data, and it takes its
// colours from tokens, so it follows the theme and any rebrand.
//
// Drawn on a 240-unit stage and scaled to `size`. Decorative only — every
// screen says in text whatever the picture says.

import styles from './HaloArt.module.css';

const ICONS = {
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  key: 'M4 15a4 4 0 1 0 8 0 4 4 0 1 0-8 0M11 12l8-8M15.5 7.5l3 3',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  broken:
    'M9 15l-2 2a3 3 0 0 1-4-4l3-3M15 9l2-2a3 3 0 0 1 4 4l-3 3M8 5V3M5 8H3M16 19v2M19 16h2',
  spark: 'M12 4v4M12 16v4M4 12h4M16 12h4',
  shield: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z',
  code: 'M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6',
  send: 'M4 12l16-8-6 16-2.5-6.5z',
};

// [card icon, top chip, left chip, bottom chip, show people, solid card icon]
const VARIANTS = {
  register: ['code', 'user', 'mail', 'spark', true, false],
  login: ['lock', 'user', 'check', 'key', false, false],
  inbox: ['mail', 'check', 'user', 'spark', false, false],
  verifying: ['mail', 'clock', 'refresh', 'spark', false, false],
  verified: ['check', 'mail', 'user', 'spark', false, true],
  expired: ['broken', 'clock', 'refresh', 'send', false, false],
  guardian: ['shield', 'check', 'user', 'key', true, false],
  guardianDone: ['check', 'shield', 'user', 'spark', true, true],
  key: ['key', 'lock', 'mail', 'spark', false, false],
  locked: ['clock', 'lock', 'shield', 'spark', false, false],
  passwordDone: ['shield', 'check', 'lock', 'spark', false, true],
  send: ['send', 'mail', 'check', 'spark', false, false],
};

function Icon({ name, size }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

export function HaloArt({ variant = 'register', size = 168 }) {
  const [main, top, left, bottom, people, solid] = VARIANTS[variant] ?? VARIANTS.register;

  return (
    <div
      className={styles.art}
      style={{ '--art-size': `${size}px`, '--art-scale': size / 240 }}
      aria-hidden="true"
    >
      <div className={styles.stage}>
        <div className={styles.halo} />
        <div className={styles['layer-back']} />
        <div className={styles['layer-mid']} />

        <div className={styles.card}>
          <span className={solid ? `${styles.well} ${styles.solid}` : styles.well}>
            <Icon name={main} size={26} />
          </span>
          <span className={styles.bar} />
          {people ? (
            <span className={styles.people}>
              <span className={styles.person} />
              <span className={styles.person} />
            </span>
          ) : (
            <span className={`${styles.bar} ${styles['bar-short']}`} />
          )}
        </div>

        <span className={`${styles.chip} ${styles['chip-top']}`}>
          <Icon name={top} size={18} />
        </span>
        <span className={`${styles.chip} ${styles['chip-left']}`}>
          <Icon name={left} size={16} />
        </span>
        <span className={`${styles.chip} ${styles['chip-bottom']}`}>
          <Icon name={bottom} size={15} />
        </span>
        <span className={`${styles.speck} ${styles['speck-a']}`} />
        <span className={`${styles.speck} ${styles['speck-b']}`} />
      </div>
    </div>
  );
}
