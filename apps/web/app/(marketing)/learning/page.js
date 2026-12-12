// /learning — the Greenate Learning home (step 1.14): the training's
// marketing page, whose one job is to get a visitor to register. Google's
// branding check reads it as the home page of the "Greenate Learning" sign-in.
// 9.2 gives it its full design later; this is the design approved for now.
//
// Every word on it was approved by the owner. Prices and dates stay off it:
// only one course has a price so far, and the catalogue (9.3) will show them.
//
// Static and server-rendered. The only motion is the course band, which holds
// still for anyone who has asked their device to reduce motion.

import Link from 'next/link';
import Image from 'next/image';

import { Button } from '../../../components/elements/Button/Button.js';
import { LearningFooter } from '../../../components/marketing/LearningFooter.js';
import { LearningHeader } from '../../../components/marketing/LearningHeader.js';
import { learningMetadata } from '../../../lib/brands.js';
import coding from './images/student-coding.webp';
import { LogoCollage } from './LogoCollage.js';
import styles from './learning.module.css';

export const dynamic = 'force-static';

const LEDE =
  'Live classes in mobile apps, web, AI and data. Learn with a cohort, catch up with recordings, and pay in instalments.';

export const metadata = {
  ...learningMetadata,
  description: LEDE,
};

const COURSES = [
  ['Mobile App Development', 'Build and publish apps for Android and iPhone.'],
  ['Web Development', 'Build modern websites and web apps, from the page to the server.'],
  ['Automation', 'Put repetitive work on autopilot with scripts and workflows.'],
  ['Data Analysis', 'Turn raw data into clear answers, charts and decisions.'],
  ['Machine Learning', 'Train models that learn from data and make predictions.'],
  ['Generative AI', 'Build chatbots and AI features with large language models.'],
  ['AI Engineering', 'Design, build and run AI systems inside real products.'],
];

const STEPS = [
  ['Create your account.', 'For yourself, or with a parent or guardian.'],
  ['Join a cohort.', 'A dated run of the course, with live classes.'],
  ['Learn live.', 'Every class is recorded, so you can catch up.'],
  ['Pay in instalments.', 'Each payment opens the next block of classes.'],
];

function Arrow() {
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
      focusable="false"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** One run of course names, each followed by a diamond. */
function CourseRun({ hidden = false }) {
  return (
    <ul className={styles['band-run']} aria-hidden={hidden || undefined}>
      {COURSES.map(([name]) => (
        <li key={name} className={styles['band-item']}>
          {name}
          <span className={styles['band-mark']} aria-hidden="true" />
        </li>
      ))}
    </ul>
  );
}

export default function LearningHome() {
  return (
    <div className={styles.page}>
      <LearningHeader />

      <main>
        <section className={styles.hero}>
          <div className={styles['hero-text']}>
            <span className={styles.eyebrow}>Greenate Learning</span>
            <h1 className={styles.title}>Learn the tech skills that build careers.</h1>
            <p className={styles.lede}>{LEDE}</p>
            <div className={styles.actions}>
              <Button as={Link} href="/register">
                Create your account <Arrow />
              </Button>
              <a href="#courses" className={styles['text-link']}>
                See the courses
              </a>
            </div>
          </div>
          <div className={styles['hero-art']}>
            <LogoCollage />
          </div>
        </section>

        {/* Moves sideways as a loop: two identical runs, the second hidden
            from screen readers, so the list is announced once. */}
        <section className={styles.band} aria-label="Courses at a glance">
          <div className={styles['band-track']}>
            <CourseRun />
            <CourseRun hidden />
          </div>
        </section>

        <section id="courses" className={styles.courses}>
          <div className={styles['courses-grid']}>
            <div className={styles['courses-intro']}>
              <span className={styles.label}>Courses</span>
              <h2 className={styles.heading}>What you can learn</h2>
            </div>
            {COURSES.map(([name, line], index) => (
              <article
                key={name}
                className={`${styles.card} ${index === 0 ? styles.featured : ''}`}
              >
                <span className={styles['card-number']}>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className={styles['card-title']}>{name}</h3>
                <p className={styles['card-text']}>{line}</p>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.steps}>
          <div className={styles['steps-intro']}>
            <h2 className={styles.heading}>How it works</h2>
            <div className={styles['steps-photo']}>
              <Image
                src={coding}
                alt=""
                fill
                sizes="(width >= 64rem) 400px, (width >= 40rem) 50vw, 100vw"
              />
            </div>
          </div>
          <ol className={styles.rail}>
            {STEPS.map(([title, text]) => (
              <li key={title} className={styles.step}>
                <span className={styles.knot} aria-hidden="true" />
                <div className={styles['step-text']}>
                  <h3 className={styles['step-title']}>{title}</h3>
                  <p className={styles['step-body']}>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.cta}>
          <div className={styles['cta-panel']}>
            <div className={styles['cta-text']}>
              <h2 className={styles.heading}>Ready to start?</h2>
              <p className={styles['cta-body']}>
                Creating an account is free, and you’ll be the first to hear when a cohort
                opens.
              </p>
            </div>
            <Button as={Link} href="/register" variant="accent">
              Create your account <Arrow />
            </Button>
          </div>
        </section>
      </main>

      <LearningFooter />
    </div>
  );
}
