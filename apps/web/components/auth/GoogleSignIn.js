'use client';

// "Continue with Google" (D25, step 1.19), for log in, register, the guardian
// claim and the "Finish your account" screen.
//
// One button for everyone: the API decides what happens (1.17). Someone who
// already has an account is signed in even from the register page.
//
// Inside an app's own browser — WhatsApp, Instagram — Google refuses to sign
// anyone in, so the button is replaced by a way out to the phone's browser:
// an "Open in Chrome" link on Android, an instruction and "Copy link" on an
// iPhone. The page decides which on the server (lib/inAppBrowser.js) and passes
// it in as `inApp`.

import { useState } from 'react';

import { Button } from '../elements/Button/Button.js';
import { Notice } from './Notice.js';
import { googleSignInUrl } from '../../lib/api.js';
import styles from './GoogleSignIn.module.css';

/**
 * @param {object} props
 * @param {'android'|'ios'|'other'|null} [props.inApp]  from detectInAppBrowser
 * @param {string} [props.hint]     a line under the button, e.g. on the claim page
 * @param {boolean} [props.divider] the "or" rule that leads into an email form
 */
export function GoogleSignIn({ inApp = null, hint, divider = true }) {
  return (
    <div className={styles.group}>
      {inApp ? (
        <OpenInBrowser platform={inApp} />
      ) : (
        <>
          <Button as="a" href={googleSignInUrl} variant="outline" block>
            <GoogleLogo /> Continue with Google
          </Button>
          {hint ? <p className={styles.hint}>{hint}</p> : null}
        </>
      )}
      {divider ? <OrDivider /> : null}
    </div>
  );
}

function OpenInBrowser({ platform }) {
  return (
    <>
      <Notice tone="warning" title="Open this page in your browser">
        Google sign-in doesn’t work inside apps like WhatsApp and Instagram. Open this
        page in your browser to continue with Google, or use your email below.
      </Notice>
      {platform === 'android' ? (
        <Button variant="outline" block onClick={openInChrome}>
          Open in Chrome
        </Button>
      ) : (
        <>
          {platform === 'ios' ? (
            <p className={styles.hint}>
              Tap the ⋯ or share button, then <strong>Open in Safari</strong>.
            </p>
          ) : null}
          <CopyLink />
        </>
      )}
    </>
  );
}

// Android's intent link opens this same page in Chrome from inside most apps.
// If Chrome isn't installed, the fallback reloads the page where it is.
function openInChrome() {
  const { host, pathname, search, href } = window.location;
  window.location.href =
    `intent://${host}${pathname}${search}#Intent;scheme=https;` +
    `package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
}

function CopyLink() {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const href = window.location.href;
    try {
      await navigator.clipboard.writeText(href);
    } catch {
      // Some in-app browsers withhold the clipboard API. The older route still
      // works in most of them.
      const field = document.createElement('textarea');
      field.value = href;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.append(field);
      field.select();
      document.execCommand('copy');
      field.remove();
    }
    setCopied(true);
  }

  return (
    <Button variant="outline" block onClick={copy} aria-live="polite">
      {copied ? 'Link copied' : 'Copy link'}
    </Button>
  );
}

function OrDivider() {
  return (
    <p className={styles.divider}>
      <span>or</span>
    </p>
  );
}

// Google's "G", in Google's own colours. A deliberate exception to "semantic
// tokens only" (D25 at 1.19): Google's branding rules require the mark
// unaltered, and it is someone else's brand rather than part of this design
// system. As SVG attributes it sits outside the stylesheet primitive guard.
function GoogleLogo() {
  return (
    <svg className={styles.logo} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
