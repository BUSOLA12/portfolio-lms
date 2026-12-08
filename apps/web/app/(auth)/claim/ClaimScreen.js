'use client';

// Guardian claim (1.7): the guardian sets a password on the stub account
// registration created for them. A dead link offers a fresh invitation (D19).
//
// The copy names no one. The page holds only a token, and no endpoint says
// whose invitation it is — deliberately, since that would hand the learner's
// name to anyone holding the link.
//
// "Continue with Google" is the other way to claim (D25): signing in with the
// Google account for the invited address activates the stub (1.17). The hint
// under the button exists because a different Google account would not match
// the invitation and would be offered a learner sign-up instead.

import { useState } from 'react';
import Link from 'next/link';
import { claimSchema, invitationResendSchema } from '@platform/schemas';

import { Button } from '../../../components/elements/Button/Button.js';
import {
  ArrowIcon,
  AuthHero,
  AuthShell,
  QuietLink,
} from '../../../components/auth/AuthShell.js';
import { EmailRequestForm } from '../../../components/auth/EmailRequestForm.js';
import { GoogleSignIn } from '../../../components/auth/GoogleSignIn.js';
import { NewPasswordForm } from '../../../components/auth/NewPasswordForm.js';
import { authApi } from '../../../lib/api.js';

const toLogin = { text: 'Already have an account?', href: '/login', label: 'Log in' };

export function ClaimScreen({ token, inApp = null }) {
  const [view, setView] = useState(token ? 'form' : 'expired');
  const [locked, setLocked] = useState(false);

  if (view === 'done') {
    return (
      <AuthShell back={false} center>
        <AuthHero
          art="guardianDone"
          artSize={240}
          badge="Account created"
          title="Your account is ready"
        >
          Log in to follow your learner’s progress and manage payments.
        </AuthHero>
        <Button as={Link} href="/login" block>
          Log in <ArrowIcon />
        </Button>
      </AuthShell>
    );
  }

  if (view === 'sent') {
    return (
      <AuthShell back={false} center>
        <AuthHero art="send" artSize={240} title="Check your inbox">
          If that address has a pending invitation, we’ve sent a new one.
        </AuthHero>
        <QuietLink href="/login">Back to log in</QuietLink>
      </AuthShell>
    );
  }

  if (view === 'expired') {
    return (
      <AuthShell footer={toLogin}>
        <AuthHero
          art={locked ? 'locked' : 'expired'}
          artSize={220}
          title="This invitation has expired"
        >
          Invitations last 7 days. Enter your email and we’ll send a new one.
        </AuthHero>
        <EmailRequestForm
          form="claim-resend"
          schema={invitationResendSchema}
          send={authApi.resendInvitation}
          onSent={() => setView('sent')}
          onLockChange={setLocked}
          submitLabel="Send new invitation"
        />
      </AuthShell>
    );
  }

  return (
    <AuthShell footer={toLogin}>
      <AuthHero art="guardian" title="You’ve been added as a guardian">
        Set a password to get started.
      </AuthHero>
      <GoogleSignIn
        inApp={inApp}
        hint="Use the Google account for the email address this invitation was sent to."
      />
      <NewPasswordForm
        form="claim"
        token={token}
        schema={claimSchema}
        send={authApi.claim}
        onDone={() => setView('done')}
        onLinkDead={() => setView('expired')}
        passwordLabel="Create a password"
        confirmLabel="Confirm password"
        submitLabel="Create my account"
        arrow
      />
    </AuthShell>
  );
}
