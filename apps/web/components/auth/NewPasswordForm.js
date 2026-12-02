'use client';

// Choose a password, twice — the guardian claim (1.7) and the password reset
// (1.8). Both post a token and a password, both apply D16 through the shared
// schema, and both answer a dead link the same way: a 422 naming `token`.
//
// The confirmation field never leaves the browser. It catches a typo on a
// phone keyboard; the API has no use for it.

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { PASSWORD_MIN, fieldErrors } from '@platform/schemas';

import { Button } from '../elements/Button/Button.js';
import { Field } from '../elements/Field/Field.js';
import { minutesUntilRetry } from '../../lib/api.js';
import { ArrowIcon, AuthForm } from './AuthShell.js';
import { Notice, NoticeNumber } from './Notice.js';
import { PasswordInput } from './PasswordInput.js';
import { fieldId, useFields } from './useFields.js';

const ORDER = ['password', 'confirm'];

export function NewPasswordForm({
  form,
  token,
  schema,
  send,
  onDone,
  onLinkDead,
  passwordLabel,
  confirmLabel,
  submitLabel,
  arrow = false,
}) {
  const { values, value, onChange, errors, showErrors } = useFields(form, {
    password: '',
    confirm: '',
  });
  const [notice, setNotice] = useState(null);

  const mutation = useMutation({
    mutationFn: send,
    onSuccess: onDone,
    onError: (error) => {
      if (error.status === 422 && 'token' in error.fields) {
        onLinkDead();
      } else if (error.status === 422) {
        showErrors(error.fields, ORDER);
      } else if (error.status === 429) {
        setNotice({ tone: 'warning', minutes: minutesUntilRetry(error) });
      } else {
        setNotice({ tone: 'error', message: error.message });
      }
    },
  });

  function submit() {
    const parsed = schema.safeParse({ token, password: values.password });
    setNotice(null);

    const fields = parsed.success ? {} : fieldErrors(parsed.error);
    if (!fields.password && values.confirm !== values.password) {
      fields.confirm = 'These passwords don’t match.';
    }
    if (fields.token) {
      onLinkDead();
      return;
    }
    if (Object.keys(fields).length > 0) {
      showErrors(fields, ORDER);
      return;
    }

    mutation.mutate(parsed.data);
  }

  return (
    <AuthForm onSubmit={submit}>
      {notice ? (
        <Notice
          tone={notice.tone}
          title={notice.tone === 'warning' ? 'Too many attempts' : undefined}
        >
          {notice.tone === 'warning' ? (
            <>
              Try again in <NoticeNumber>{notice.minutes}</NoticeNumber> minutes.
            </>
          ) : (
            notice.message
          )}
        </Notice>
      ) : null}

      <Field
        id={fieldId(form, 'password')}
        label={passwordLabel}
        hint={`At least ${PASSWORD_MIN} characters.`}
        error={errors.password}
      >
        {(control) => (
          <PasswordInput
            {...control}
            name="password"
            autoComplete="new-password"
            value={value('password')}
            onChange={onChange('password')}
          />
        )}
      </Field>

      <Field id={fieldId(form, 'confirm')} label={confirmLabel} error={errors.confirm}>
        {(control) => (
          <PasswordInput
            {...control}
            name="confirm"
            autoComplete="new-password"
            value={value('confirm')}
            onChange={onChange('confirm')}
          />
        )}
      </Field>

      <Button type="submit" block loading={mutation.isPending}>
        {submitLabel} {arrow && !mutation.isPending ? <ArrowIcon /> : null}
      </Button>
    </AuthForm>
  );
}
