'use client';

// Password reset (1.8). Without a token: ask for a link. With one: set the new
// password. Every confirmation is neutral, because the API never says whether
// an address has an account and this screen must not either.

import { useState } from 'react';
import Link from 'next/link';
import { passwordResetRequestSchema, passwordResetSchema } from '@platform/schemas';

import { Button } from '../../../components/elements/Button/Button.js';
import {
  ArrowIcon,
  AuthHero,
  AuthShell,
  QuietLink,
} from '../../../components/auth/AuthShell.js';
import { EmailRequestForm } from '../../../components/auth/EmailRequestForm.js';
import { NewPasswordForm } from '../../../components/auth/NewPasswordForm.js';
import { authApi } from '../../../lib/api.js';
import styles from '../auth.module.css';

const toRegister = { text: 'New here?', href: '/register', label: 'Create an account' };

export function ResetScreen({ token }) {
  const [view, setView] = useState(token ? 'set' : 'request');
  const [locked, setLocked] = useState(false);

  if (view === 'sent') {
    return (
      <AuthShell back={false} center>
        <AuthHero art="inbox" artSize={240} title="Check your inbox">
          If that address has an account, we’ve sent a link. It works for one hour.
        </AuthHero>
        <button
          type="button"
          className={styles['quiet-button']}
          onClick={() => setView('request')}
        >
          Didn’t get it? Try again
        </button>
      </AuthShell>
    );
  }

  if (view === 'done') {
    return (
      <AuthShell back={false} center>
        <AuthHero art="passwordDone" artSize={240} badge="Saved" title="Password changed">
          You’ve been signed out on all devices.
        </AuthHero>
        <Button as={Link} href="/login" block>
          Log in <ArrowIcon />
        </Button>
      </AuthShell>
    );
  }

  if (view === 'set') {
    return (
      <AuthShell>
        <AuthHero art="key" title="Set a new password" />
        <NewPasswordForm
          form="reset"
          token={token}
          schema={passwordResetSchema}
          send={authApi.completePasswordReset}
          onDone={() => setView('done')}
          onLinkDead={() => setView('expired')}
          passwordLabel="New password"
          confirmLabel="Confirm new password"
          submitLabel="Save new password"
        />
      </AuthShell>
    );
  }

  const expired = view === 'expired';

  return (
    <AuthShell footer={expired ? undefined : toRegister}>
      {expired ? (
        <AuthHero
          art={locked ? 'locked' : 'expired'}
          artSize={220}
          title="This reset link has expired"
        >
          Reset links last one hour. Request a new one below.
        </AuthHero>
      ) : (
        <AuthHero art={locked ? 'locked' : 'key'} title="Forgot your password?">
          Enter your email and we’ll send you a reset link.
        </AuthHero>
      )}
      <EmailRequestForm
        form="reset-request"
        schema={passwordResetRequestSchema}
        send={authApi.requestPasswordReset}
        onSent={() => setView('sent')}
        onLockChange={setLocked}
        submitLabel={expired ? 'Send a new link' : 'Send reset link'}
        arrow={!expired}
      />
      {expired ? <QuietLink href="/login">Back to log in</QuietLink> : null}
    </AuthShell>
  );
}
