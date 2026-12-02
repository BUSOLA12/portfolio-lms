'use client';

// Registration, with the guardian fields disclosed only when "I'm registering
// with a guardian" is chosen. Validated in the browser by the same schema the
// API validates with, then posted to POST /auth/register.

import { useState } from 'react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { PASSWORD_MIN, fieldErrors, registrationSchema } from '@platform/schemas';

import { Button } from '../../../components/elements/Button/Button.js';
import { Field } from '../../../components/elements/Field/Field.js';
import { Input } from '../../../components/elements/Input/Input.js';
import {
  ArrowIcon,
  AuthForm,
  AuthHero,
  AuthShell,
  FieldPair,
  QuietLink,
} from '../../../components/auth/AuthShell.js';
import { Notice, NoticeNumber } from '../../../components/auth/Notice.js';
import { PasswordInput } from '../../../components/auth/PasswordInput.js';
import { RoleChoice } from '../../../components/auth/RoleChoice.js';
import { fieldId, useFields } from '../../../components/auth/useFields.js';
import { authApi, minutesUntilRetry } from '../../../lib/api.js';
import styles from './register.module.css';

const FORM = 'register';

const EMPTY = {
  relationship: 'self',
  fullName: '',
  email: '',
  phone: '',
  password: '',
  guardian: { fullName: '', email: '', phone: '', relationship: '' },
};

// The order fields appear on screen, so focus lands on the first failure.
const ORDER = [
  'fullName',
  'email',
  'phone',
  'password',
  'guardian.fullName',
  'guardian.email',
  'guardian.phone',
  'guardian.relationship',
];

// Optional fields left blank are omitted rather than sent empty: the schema
// reads an empty phone as a phone that is too short.
function toPayload(values) {
  const payload = {
    relationship: values.relationship,
    fullName: values.fullName,
    email: values.email,
    password: values.password,
  };
  if (values.phone.trim()) payload.phone = values.phone;
  if (values.relationship === 'guardian') payload.guardian = { ...values.guardian };
  return payload;
}

export function RegisterScreen() {
  const form = useFields(FORM, EMPTY);
  const { values, value, onChange, errors, showErrors } = form;
  const [emailTaken, setEmailTaken] = useState(false);
  const [notice, setNotice] = useState(null);
  const [registered, setRegistered] = useState(null);

  const mutation = useMutation({
    mutationFn: authApi.register,
    onSuccess: (_data, payload) => setRegistered(payload),
    onError: (error) => {
      if (error.status === 422 || error.status === 409) {
        setEmailTaken(error.status === 409);
        showErrors(error.fields, ORDER);
      } else if (error.status === 429) {
        setNotice({ tone: 'warning', minutes: minutesUntilRetry(error) });
      } else {
        setNotice({ tone: 'error', message: error.message });
      }
    },
  });

  function submit() {
    const payload = toPayload(values);
    const parsed = registrationSchema.safeParse(payload);
    setNotice(null);
    setEmailTaken(false);

    if (!parsed.success) {
      showErrors(fieldErrors(parsed.error), ORDER);
      return;
    }

    mutation.mutate(parsed.data);
  }

  if (registered) return <Registered payload={registered} />;

  function field(path, label, input, extra = {}) {
    const id = fieldId(FORM, path);
    return (
      <Field
        id={id}
        label={label}
        error={errors[path]}
        hint={extra.hint}
        optional={extra.optional}
      >
        {(control) => input({ ...control, value: value(path), onChange: onChange(path) })}
      </Field>
    );
  }

  const emailError =
    emailTaken && errors.email ? (
      <>
        {errors.email} <Link href="/login">Log in instead</Link>
      </>
    ) : (
      errors.email
    );

  const guardian = values.relationship === 'guardian';

  return (
    <AuthShell
      wide
      headerLink={{ href: '/login', label: 'Log in' }}
      footer={{ text: 'Already have an account?', href: '/login', label: 'Log in' }}
    >
      <AuthHero art="register" title="Create your account">
        Join a cohort and start building real projects.
      </AuthHero>

      <AuthForm onSubmit={submit} aria-label="Create your account">
        {notice ? (
          <Notice
            tone={notice.tone}
            title={notice.tone === 'warning' ? 'Too many attempts' : undefined}
          >
            {notice.tone === 'warning' ? (
              <>
                For your security, try again in{' '}
                <NoticeNumber>{notice.minutes}</NoticeNumber> minutes.
              </>
            ) : (
              notice.message
            )}
          </Notice>
        ) : null}

        <FieldPair>
          {field('fullName', 'Full name', (p) => (
            <Input
              {...p}
              name="fullName"
              autoComplete="name"
              placeholder="Chiamaka Okafor"
            />
          ))}
          <Field id={fieldId(FORM, 'email')} label="Email" error={emailError}>
            {(control) => (
              <Input
                {...control}
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                value={value('email')}
                onChange={onChange('email')}
              />
            )}
          </Field>
        </FieldPair>

        <FieldPair>
          {field(
            'phone',
            'Phone',
            (p) => (
              <Input
                {...p}
                type="tel"
                name="phone"
                autoComplete="tel"
                placeholder="+234 801 234 5678"
              />
            ),
            { optional: true, hint: 'Only used for cohort reminders.' },
          )}
          {field(
            'password',
            'Password',
            (p) => (
              <PasswordInput {...p} name="password" autoComplete="new-password" />
            ),
            { hint: `At least ${PASSWORD_MIN} characters.` },
          )}
        </FieldPair>

        <RoleChoice
          value={values.relationship}
          onChange={(relationship) => form.setValues((v) => ({ ...v, relationship }))}
        />

        {/* Rendered only when chosen, not hidden: hidden fields would still be
            reachable by keyboard and read out by a screen reader. */}
        {guardian ? (
          <section className={styles.guardian} aria-labelledby="guardian-heading">
            <div className={styles['guardian-intro']}>
              <h2 id="guardian-heading" className={styles['guardian-title']}>
                Guardian details
              </h2>
              <p className={styles['guardian-text']}>
                We’ll email them an invite so they can follow your progress and pay for
                the cohort.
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
                <Input
                  {...p}
                  type="tel"
                  autoComplete="off"
                  placeholder="+234 803 555 0192"
                />
              ))}
              {field(
                'guardian.relationship',
                'Relationship to learner',
                (p) => (
                  <Input
                    {...p}
                    autoComplete="off"
                    placeholder="Mother, uncle, sponsor…"
                  />
                ),
                { optional: true },
              )}
            </FieldPair>
          </section>
        ) : null}

        <Button type="submit" block loading={mutation.isPending}>
          {mutation.isPending ? (
            'Creating your account…'
          ) : (
            <>
              Create account <ArrowIcon />
            </>
          )}
        </Button>
      </AuthForm>
    </AuthShell>
  );
}

function Registered({ payload }) {
  return (
    <AuthShell back={false} center>
      <AuthHero art="inbox" artSize={240} title="Check your inbox">
        We sent a confirmation link to {payload.email}.
      </AuthHero>

      {payload.relationship === 'guardian' ? (
        <Notice tone="success" title="Your guardian is invited too">
          {payload.guardian.fullName} will get an email at {payload.guardian.email} to
          join you.
        </Notice>
      ) : null}

      <QuietLink href="/login">Back to log in</QuietLink>
    </AuthShell>
  );
}
