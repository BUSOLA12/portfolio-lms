'use client';

// Email verification landing. Opened from the confirmation email, it posts the
// token once — in the body, never the query string, per 1.12 — and shows the
// outcome. It signs no one in: verifying an address is not logging in.
//
// The API gives one answer for an unknown, expired or already-used link, so
// this screen does too. There is no resend here: no endpoint re-sends a
// verification email yet.

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';

import { Button } from '../../../components/elements/Button/Button.js';
import {
  ArrowIcon,
  AuthHero,
  AuthShell,
  QuietLink,
} from '../../../components/auth/AuthShell.js';
import { Notice, NoticeNumber } from '../../../components/auth/Notice.js';
import { authApi, minutesUntilRetry } from '../../../lib/api.js';
import styles from '../auth.module.css';

export function VerifyScreen({ token }) {
  const mutation = useMutation({ mutationFn: authApi.verifyEmail });
  const sent = useRef(false);

  // Once only. Development runs effects twice under StrictMode, and a second
  // post would burn the token and report the first success as a failure.
  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    mutation.mutate({ token });
  }, [token, mutation]);

  if (!token || mutation.error?.status === 422) return <LinkExpired />;

  if (mutation.isSuccess) {
    return (
      <AuthShell back={false} center>
        <AuthHero
          art="verified"
          artSize={240}
          badge="Email verified"
          title="You’re all set"
        >
          Your email is confirmed. Log in to see your cohort.
        </AuthHero>
        <Button as={Link} href="/login" block>
          Log in <ArrowIcon />
        </Button>
      </AuthShell>
    );
  }

  if (mutation.isError) {
    const { error } = mutation;
    return (
      <AuthShell back={false} center>
        <AuthHero art="verifying" artSize={240} title="We couldn’t check your link" />
        <Notice tone={error.status === 429 ? 'warning' : 'error'}>
          {error.status === 429 ? (
            <>
              Too many tries. Try again in{' '}
              <NoticeNumber>{minutesUntilRetry(error)}</NoticeNumber> minutes.
            </>
          ) : (
            error.message
          )}
        </Notice>
        <Button block onClick={() => mutation.mutate({ token })}>
          Try again
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell back={false} center>
      <AuthHero art="verifying" artSize={240} title="Verifying your email">
        This only takes a moment.
      </AuthHero>
      <p className={styles.progress} role="status">
        <span className={styles.spinner} aria-hidden="true" />
        Checking your link…
      </p>
    </AuthShell>
  );
}

function LinkExpired() {
  return (
    <AuthShell back={false} center>
      <AuthHero art="expired" artSize={220} title="This link has expired">
        It may have expired or already been used. If you’ve already verified your email,
        you can log in.
      </AuthHero>
      <QuietLink href="/login">Back to log in</QuietLink>
    </AuthShell>
  );
}
