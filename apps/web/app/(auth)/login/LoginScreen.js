'use client';

// Login. A wrong address and a wrong password get the same message — the API
// answers both with one 401 (1.8), and this screen never guesses which.
// After too many attempts the form locks until the limit's window has passed.
//
// "Continue with Google" sits above the form (D25). When Google sign-in comes
// back here unfinished, the page passes the outcome in and it is said once.

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { fieldErrors, loginSchema } from '@platform/schemas';

import { Button } from '../../../components/elements/Button/Button.js';
import { Field } from '../../../components/elements/Field/Field.js';
import { Input } from '../../../components/elements/Input/Input.js';
import {
  ArrowIcon,
  AuthForm,
  AuthHero,
  AuthShell,
  QuietLink,
} from '../../../components/auth/AuthShell.js';
import { Notice, NoticeNumber } from '../../../components/auth/Notice.js';
import { PasswordInput } from '../../../components/auth/PasswordInput.js';
import { fieldId, useFields } from '../../../components/auth/useFields.js';
import { GoogleSignIn } from '../../../components/auth/GoogleSignIn.js';
import { authApi, minutesUntilRetry } from '../../../lib/api.js';

const FORM = 'login';
const ORDER = ['email', 'password'];

const GOOGLE_NOTICES = {
  failed: {
    tone: 'error',
    text: 'We couldn’t sign you in with Google. Try again, or log in with your email and password.',
  },
  unavailable: {
    tone: 'warning',
    text: 'Google sign-in isn’t available right now. Log in with your email and password.',
  },
};

export function LoginScreen({ inApp = null, googleOutcome = null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { values, value, onChange, errors, showErrors } = useFields(FORM, {
    email: '',
    password: '',
  });
  const [notice, setNotice] = useState(null);
  const [lock, setLock] = useState(null);
  const [googleNotice, setGoogleNotice] = useState(GOOGLE_NOTICES[googleOutcome] ?? null);

  // Unlock when the limit's window has passed, rather than leaving a disabled
  // button that only a reload would clear.
  useEffect(() => {
    if (!lock) return undefined;
    const timer = setTimeout(() => setLock(null), lock.seconds * 1000);
    return () => clearTimeout(timer);
  }, [lock]);

  const mutation = useMutation({
    mutationFn: authApi.login,
    onSuccess: (data) => {
      queryClient.setQueryData(['me'], data);
      router.push('/dashboard');
    },
    onError: (error) => {
      if (error.status === 401) {
        setNotice('That email and password don’t match. Check them and try again.');
      } else if (error.status === 429) {
        setLock({ seconds: error.retryAfter ?? 60, minutes: minutesUntilRetry(error) });
      } else if (error.status === 422) {
        showErrors(error.fields, ORDER);
      } else {
        setNotice(error.message);
      }
    },
  });

  function submit() {
    const parsed = loginSchema.safeParse(values);
    setNotice(null);
    setGoogleNotice(null);

    if (!parsed.success) {
      showErrors(fieldErrors(parsed.error), ORDER);
      return;
    }

    mutation.mutate(parsed.data);
  }

  return (
    <AuthShell
      footer={{ text: 'New here?', href: '/register', label: 'Create an account' }}
    >
      <AuthHero art={lock ? 'locked' : 'login'} title="Welcome back">
        Log in to pick up where you left off.
      </AuthHero>

      <GoogleSignIn inApp={inApp} />

      <AuthForm onSubmit={submit} aria-label="Log in">
        {lock ? (
          <Notice tone="warning" title="Too many attempts">
            For your security, try again in <NoticeNumber>{lock.minutes}</NoticeNumber>{' '}
            minutes.
          </Notice>
        ) : notice ? (
          <Notice tone="error">{notice}</Notice>
        ) : googleNotice ? (
          <Notice tone={googleNotice.tone}>{googleNotice.text}</Notice>
        ) : null}

        <Field id={fieldId(FORM, 'email')} label="Email" error={errors.email}>
          {(control) => (
            <Input
              {...control}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              value={value('email')}
              onChange={onChange('email')}
            />
          )}
        </Field>

        <Field id={fieldId(FORM, 'password')} label="Password" error={errors.password}>
          {(control) => (
            <PasswordInput
              {...control}
              name="password"
              autoComplete="current-password"
              value={value('password')}
              onChange={onChange('password')}
            />
          )}
        </Field>

        <QuietLink href="/reset" align="end">
          Forgot password?
        </QuietLink>

        <Button type="submit" block loading={mutation.isPending} disabled={Boolean(lock)}>
          Log in {lock || mutation.isPending ? null : <ArrowIcon />}
        </Button>

        {lock ? <QuietLink href="/reset">Reset your password instead</QuietLink> : null}
      </AuthForm>
    </AuthShell>
  );
}
