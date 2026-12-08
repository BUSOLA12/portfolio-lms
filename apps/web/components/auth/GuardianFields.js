'use client';

// The guardian details, shown when "I'm registering with a guardian" is chosen.
// Shared by registration (1.11) and the "Finish your account" screen after
// Google (1.19), so the two forms ask the same thing in the same words.
//
// Rendered only when chosen, never hidden: hidden fields would still be
// reachable by keyboard and read out by a screen reader. The caller decides
// whether to render it at all.

import { Field } from '../elements/Field/Field.js';
import { Input } from '../elements/Input/Input.js';
import { FieldPair } from './AuthShell.js';
import { fieldId } from './useFields.js';
import styles from './GuardianFields.module.css';

/**
 * @param {object} props
 * @param {string} props.form    the form's id prefix, as passed to useFields
 * @param {object} props.fields  what useFields returned
 */
export function GuardianFields({ form, fields }) {
  const { value, onChange, errors } = fields;

  function field(path, label, input, extra = {}) {
    return (
      <Field
        id={fieldId(form, path)}
        label={label}
        error={errors[path]}
        optional={extra.optional}
      >
        {(control) => input({ ...control, value: value(path), onChange: onChange(path) })}
      </Field>
    );
  }

  const headingId = `${form}-guardian-heading`;

  return (
    <section className={styles.guardian} aria-labelledby={headingId}>
      <div className={styles['guardian-intro']}>
        <h2 id={headingId} className={styles['guardian-title']}>
          Guardian details
        </h2>
        <p className={styles['guardian-text']}>
          We’ll email them an invite so they can follow your progress and pay for the
          cohort.
        </p>
      </div>
      <FieldPair>
        {field('guardian.fullName', 'Guardian full name', (p) => (
          <Input {...p} autoComplete="off" placeholder="Ngozi Okafor" />
        ))}
        {field('guardian.email', 'Guardian email', (p) => (
          <Input
            {...p}
            type="email"
            inputMode="email"
            autoComplete="off"
            placeholder="guardian@example.com"
          />
        ))}
      </FieldPair>
      <FieldPair>
        {field('guardian.phone', 'Guardian phone', (p) => (
          <Input {...p} type="tel" autoComplete="off" placeholder="+234 803 555 0192" />
        ))}
        {field(
          'guardian.relationship',
          'Relationship to learner',
          (p) => (
            <Input {...p} autoComplete="off" placeholder="Mother, uncle, sponsor…" />
          ),
          { optional: true },
        )}
      </FieldPair>
    </section>
  );
}

/** The guardian fields, in the order they appear: where focus goes on an error. */
export const GUARDIAN_ORDER = [
  'guardian.fullName',
  'guardian.email',
  'guardian.phone',
  'guardian.relationship',
];

export const EMPTY_GUARDIAN = { fullName: '', email: '', phone: '', relationship: '' };
