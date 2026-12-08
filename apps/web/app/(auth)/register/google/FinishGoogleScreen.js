'use client';

// "Finish your account" (D25, steps 1.18 and 1.19): where a verified Google
// user with no account lands. The API holds who they are in a signed sign-up
// cookie this page can't read; it asks for the address and Google's name, then
// posts the same "Who is registering?" answers registration takes, minus the
// email (Google's, fixed) and the password (none).
//
// The sign-up lasts 30 minutes. Past that, or with no sign-up at all, the API
// answers 401 and the page offers "Continue with Google" again.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fieldErrors, googleSignUpSchema } from '@platform/schemas';

import { Button } from '../../../../components/elements/Button/Button.js';
import { Field } from '../../../../components/elements/Field/Field.js';
import { Input } from '../../../../components/elements/Input/Input.js';
import {
  ArrowIcon,
  AuthForm,
  AuthHero,
  AuthShell,
  FieldPair,
} from '../../../../components/auth/AuthShell.js';
import { Notice, NoticeNumber } from '../../../../components/auth/Notice.js';
import { RoleChoice } from '../../../../components/auth/RoleChoice.js';
import { fieldId, useFields } from '../../../../components/auth/useFields.js';
import {
  EMPTY_GUARDIAN,
  GUARDIAN_ORDER,
  GuardianFields,
} from '../../../../components/auth/GuardianFields.js';
import { GoogleSignIn } from '../../../../components/auth/GoogleSignIn.js';
import { authApi, minutesUntilRetry } from '../../../../lib/api.js';

const FORM = 'google-sign-up';

const ORDER = ['fullName', 'phone', ...GUARDIAN_ORDER];

// The register screen's own footer, in its approved words.
const toRegister = { text: 'Already have an account?', href: '/login', label: 'Log in' };

// Optional fields left blank are omitted rather than sent empty, as on the
// register screen: the schema reads an empty phone as one that is too short.
function toPayload(values) {
  const payload = { relationship: values.relationship, fullName: values.fullName };
  if (values.phone.trim()) payload.phone = values.phone;
  if (values.relationship === 'guardian') payload.guardian = { ...values.guardian };
  return payload;
}

export function FinishGoogleScreen({ inApp = null }) {
  const [timedOut, setTimedOut] = useState(false);
  const pending = useQuery({
    queryKey: ['google-sign-up'],
    queryFn: authApi.pendingGoogleSignUp,
    retry: false,
    refetchOnWindowFocus: false,
  });

  if (timedOut || pending.error?.status === 401) return <TimedOut inApp={inApp} />;

  if (pending.isPending) {
    return (
      <AuthShell footer={toRegister}>
        <AuthHero art="register" title="Finish your account" />
      </AuthShell>
    );
  }

  if (pending.isError) {
    return (
      <AuthShell footer={toRegister}>
        <AuthHero art="register" title="Finish your account" />
        <Notice tone="error">{pending.error.message}</Notice>
      </AuthShell>
    );
  }

  return <FinishForm signUp={pending.data} onTimedOut={() => setTimedOut(true)} />;
}

function FinishForm({ signUp, onTimedOut }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Mounted once the sign-up has loaded, so Google's name can prefill the field.
  const form = useFields(FORM, {
    relationship: 'self',
    fullName: signUp.name ?? '',
    phone: '',
    guardian: EMPTY_GUARDIAN,
  });
  const { values, value, onChange, errors, showErrors } = form;
  const [notice, setNotice] = useState(null);

  const mutation = useMutation({
    mutationFn: authApi.completeGoogleSignUp,
    onSuccess: (data) => {
      queryClient.setQueryData(['me'], data);
      router.push('/dashboard');
    },
    onError: (error) => {
      if (error.status === 401) {
        onTimedOut();
      } else if (error.status === 422) {
        showErrors(error.fields, ORDER);
      } else if (error.status === 403) {
        setNotice({
          tone: 'error',
          message:
            'We couldn’t create your account with Google. Try again, or create an account with your email.',
        });
      } else if (error.status === 429) {
        setNotice({ tone: 'warning', minutes: minutesUntilRetry(error) });
      } else {
        setNotice({ tone: 'error', message: error.message });
      }
    },
  });

  function submit() {
    const parsed = googleSignUpSchema.safeParse(toPayload(values));
    setNotice(null);

    if (!parsed.success) {
      showErrors(fieldErrors(parsed.error), ORDER);
      return;
    }

    mutation.mutate(parsed.data);
  }

  function field(path, label, input, extra = {}) {
    return (
      <Field
        id={fieldId(FORM, path)}
        label={label}
        error={errors[path]}
        hint={extra.hint}
        optional={extra.optional}
      >
        {(control) => input({ ...control, value: value(path), onChange: onChange(path) })}
      </Field>
    );
  }

  return (
    <AuthShell wide footer={toRegister}>
      <AuthHero art="register" title="Finish your account">
        You’re signing up with Google as <strong>{signUp.email}</strong>.
      </AuthHero>

      <AuthForm onSubmit={submit} aria-label="Finish your account">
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
        </FieldPair>

        <RoleChoice
          value={values.relationship}
          onChange={(relationship) => form.setValues((v) => ({ ...v, relationship }))}
        />

        {values.relationship === 'guardian' ? (
          <GuardianFields form={FORM} fields={form} />
        ) : null}

        <Button type="submit" block loading={mutation.isPending}>
          {mutation.isPending ? (
            'Creating your account…'
          ) : (
            <>
              Create my account <ArrowIcon />
            </>
          )}
        </Button>
      </AuthForm>
    </AuthShell>
  );
}

function TimedOut({ inApp }) {
  return (
    <AuthShell footer={toRegister}>
      {/* A non-breaking hyphen: at phone width the title otherwise breaks
          after "sign-". */}
      <AuthHero art="expired" artSize={220} title={'Your sign‑up timed out'}>
        For your security, you have 30 minutes to finish signing up with Google. Continue
        with Google again to pick up where you left off.
      </AuthHero>
      <GoogleSignIn inApp={inApp} divider={false} />
    </AuthShell>
  );
}
