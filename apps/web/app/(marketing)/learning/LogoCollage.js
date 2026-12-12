// The hero's picture: the Greenate Learning mark (D24) drawn large, with
// student photos inside its shapes. The cap stays solid ink, as in the mark;
// the G holds one photo and each page of the book another.
//
// The photos are illustrations, not real students, so they carry empty alt
// text: the heading beside them says everything they do.

import Image from 'next/image';

import headphones from './images/student-headphones.webp';
import laptop from './images/students-laptop.webp';
import phone from './images/students-phone.webp';
import styles from './LogoCollage.module.css';

export function LogoCollage() {
  return (
    <div className={styles.collage}>
      <div className={styles.halo} aria-hidden="true" />
      <div className={styles.cap} aria-hidden="true" />
      <div className={`${styles.photo} ${styles.g}`}>
        <Image src={headphones} alt="" fill sizes="180px" />
      </div>
      <div className={`${styles.photo} ${styles['page-left']}`}>
        <Image src={laptop} alt="" fill sizes="210px" />
      </div>
      <div className={`${styles.photo} ${styles['page-right']}`}>
        <Image src={phone} alt="" fill sizes="210px" />
      </div>
      {/* The tassel and the G's stroke, drawn over the photos. Coordinates
          follow LearningMark's 120-unit drawing, scaled to this frame. */}
      <svg
        className={styles.lines}
        viewBox="0 0 480 490"
        aria-hidden="true"
        focusable="false"
      >
        <path className={styles.tassel} d="M371 98 V150" />
        <circle className={styles['tassel-end']} cx="371" cy="160" r="11" />
        <path className={styles.stroke} d="M324.3 189.3 A110 110 0 1 0 350 260 H300" />
      </svg>
    </div>
  );
}
