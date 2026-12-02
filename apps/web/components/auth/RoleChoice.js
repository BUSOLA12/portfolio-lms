// RoleChoice — "Who is registering?", as two selectable cards.
//
// Native radio inputs underneath, so arrow keys, form semantics and screen
// readers behave as they do for any radio group; the cards are only their
// labels. Values are the registration schema's discriminant: `self` and
// `guardian`.

import styles from './RoleChoice.module.css';

const OPTIONS = [
  {
    value: 'self',
    title: 'I’m the learner',
    detail: 'I’ll manage my own account and payments.',
    icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0',
  },
  {
    value: 'guardian',
    title: 'I’m registering with a guardian',
    detail: 'A parent or sponsor will pay and follow along.',
    icon: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 6',
  },
];

export function RoleChoice({ name = 'relationship', value, onChange }) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Who is registering?</legend>
      <div className={styles.options}>
        {OPTIONS.map((option) => {
          const checked = value === option.value;
          return (
            <label
              key={option.value}
              className={checked ? `${styles.option} ${styles.checked}` : styles.option}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                className={styles.input}
              />
              <span className={styles.icon} aria-hidden="true">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={option.icon} />
                </svg>
              </span>
              <span className={styles.copy}>
                <span className={styles.title}>{option.title}</span>
                <span className={styles.detail}>{option.detail}</span>
              </span>
              <span className={styles.radio} aria-hidden="true" />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
