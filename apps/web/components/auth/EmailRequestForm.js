'use client';

// "Enter your email and we'll send a link" — the request half of the password
// reset and of the guardian invitation resend (D19).
//
// Both endpoints answer identically whether or not the address exists, so this
// form has only two outcomes worth showing: sent, or asked too often. It never
// says whether an account was found.

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { fieldErrors } from '@platform/schemas';

import { Button } from '../elements/Button/Button.js';
import { Field } from '../elements/Field/Field.js';
import { Input } from '../elements/Input/Input.js';
import { minutesUntilRetry } from '../../lib/api.js';
import { ArrowIcon, AuthForm } from './AuthShell.js';
import { Notice, NoticeNumber } from './Notice.js';
import { fieldId, useFields } from './useFields.js';

/**
 * @param {object} props
 * @param {string} props.form          id prefix for the field
 * @param {import('zod').ZodType} props.schema  the endpoint's own schema
 * @param {(body: { email: string }) => Promise<unknown>} props.send
 * @param {() => void} props.onSent
 * @param {(locked: boolean) => void} [props.onLockChange]
 */
export function EmailRequestForm({
  form,
  schema,
  send,
  onSent,
  onLockChange,
  submitLabel,
  arrow = false,
  initialEmail = '',
}) {
  const { values, value, onChange, errors, showErrors } = useFields(form, {
    email: initialEmail,
  });
  const [lock, setLock] = useState(null);
  const [failure, setFailure] = useState(null);

  function updateLock(next) {
    setLock(next);
    onLockChange?.(Boolean(next));
  }

  const mutation = useMutation({
    mutationFn: send,
    onSuccess: onSent,
    onError: (error) => {
      if (error.status === 429) {
        updateLock({ minutes: minutesUntilRetry(error) });
        setTimeout(() => updateLock(null), (error.retryAfter ?? 60) * 1000);
      } else if (error.status === 422) {
        showErrors(error.fields, ['email']);
      } else {
        setFailure(error.message);
      }
    },
  });

  function submit() {
    const parsed = schema.safeParse(values);
    setFailure(null);

    if (!parsed.success) {
      showErrors(fieldErrors(parsed.error), ['email']);
      return;
    }

    mutation.mutate(parsed.data);
  }

  return (
    <AuthForm onSubmit={submit}>
      {lock ? (
        <Notice tone="warning" title="Too many requests">
          You’ve asked for several links. Try again in{' '}
          <NoticeNumber>{lock.minutes}</NoticeNumber> minutes.
        </Notice>
      ) : failure ? (
        <Notice tone="error">{failure}</Notice>
      ) : null}

      <Field id={fieldId(form, 'email')} label="Email" error={errors.email}>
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

      <Button type="submit" block loading={mutation.isPending} disabled={Boolean(lock)}>
        {submitLabel} {arrow && !lock && !mutation.isPending ? <ArrowIcon /> : null}
      </Button>
    </AuthForm>
  );
}
