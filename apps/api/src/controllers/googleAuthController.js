// "Continue with Google" request handling (D25, steps 1.16 and 1.17).
//
// Both routes are browser navigations, not fetch calls, so neither answers in
// JSON: every outcome is a redirect — back to Google, to the dashboard once
// signed in, or to the web app's login page with a `google` query value the
// screens at 1.19 turn into a message:
//
//   cancelled    the person pressed Cancel on Google's screen
//   failed       a check failed, Google could not be reached, or the account
//                matching at 1.17 refused (suspended, unverified Google email,
//                another Google account already linked) — one word for all
//   unavailable  Google sign-in is not configured, or (until 1.18) the person
//                has no account here yet
//
// Which check failed, or why a match was refused, is written to the server log
// and never into the URL.

import {
  FLOW_COOKIE_NAME,
  FLOW_COOKIE_PATH,
  FLOW_TTL_SECONDS,
  GoogleSignInError,
  beginGoogleSignIn,
  finishGoogleSignIn,
  googleSignInConfigured,
} from '../services/googleOAuthService.js';
import {
  authCookieOptions,
  issueAuthSession,
  setAuthCookie,
} from '../services/authSessionService.js';
import { signInWithGoogle } from '../services/googleSignInService.js';

// A page of the web app. WEB_ORIGIN may list several origins (1.12); the first
// is the canonical one. Unset, the redirect stays on the API, where the 404 is
// at least not misleading.
function webPage(path) {
  const origin = (process.env.WEB_ORIGIN ?? '').split(',')[0].trim().replace(/\/+$/, '');
  return `${origin}${path}`;
}

function loginPage(outcome) {
  return webPage(`/login?google=${outcome}`);
}

// The flow cookie follows the auth cookie's Secure rule (D20), but not its
// SameSite or domain. Lax always: Google's redirect back is a top-level
// navigation from another site, which Lax admits and Strict would not. And
// host-only: it is read by the API alone, on the path the callback is under.
function flowCookieOptions() {
  return {
    httpOnly: true,
    secure: authCookieOptions().secure,
    sameSite: 'lax',
    path: FLOW_COOKIE_PATH,
  };
}

function readFlowCookie(req) {
  for (const pair of (req.headers?.cookie ?? '').split(';')) {
    const separator = pair.indexOf('=');
    if (separator !== -1 && pair.slice(0, separator).trim() === FLOW_COOKIE_NAME) {
      return pair.slice(separator + 1).trim() || null;
    }
  }
  return null;
}

// Redirects carrying sign-in state must never be cached by anything between.
function redirect(res, location) {
  res.set('Cache-Control', 'no-store');
  res.redirect(302, location);
}

export function startGoogleSignIn(req, res) {
  if (!googleSignInConfigured()) {
    redirect(res, loginPage('unavailable'));
    return;
  }

  const { url, cookieValue } = beginGoogleSignIn();
  res.cookie(FLOW_COOKIE_NAME, cookieValue, {
    ...flowCookieOptions(),
    maxAge: FLOW_TTL_SECONDS * 1000,
  });
  redirect(res, url);
}

export async function googleCallback(req, res, next) {
  const cookieValue = readFlowCookie(req);

  // Single use, whatever happens next. This is what makes a replayed callback
  // fail: the second arrival finds no cookie.
  res.clearCookie(FLOW_COOKIE_NAME, flowCookieOptions());

  // Google reports a refusal on the person's part as `error=access_denied`.
  if (req.query.error !== undefined) {
    redirect(
      res,
      loginPage(req.query.error === 'access_denied' ? 'cancelled' : 'failed'),
    );
    return;
  }

  if (!googleSignInConfigured()) {
    redirect(res, loginPage('unavailable'));
    return;
  }

  let facts;
  try {
    facts = await finishGoogleSignIn({ query: req.query, cookieValue });
  } catch (error) {
    if (!(error instanceof GoogleSignInError)) {
      next(error);
      return;
    }
    console.warn(error.message);
    redirect(res, loginPage('failed'));
    return;
  }

  try {
    const match = await signInWithGoogle(facts);

    if (match.outcome === 'refused') {
      console.warn(`Google sign-in refused: ${match.reason}`);
      redirect(res, loginPage('failed'));
      return;
    }

    // Someone with no account here. Finishing their sign-up is step 1.18;
    // until it exists, nothing has been written and there is nothing to sign
    // them in to.
    if (match.outcome === 'new_user') {
      redirect(res, loginPage('unavailable'));
      return;
    }

    // Signed in exactly as password login signs in: an ordinary auth session
    // and the same cookie, landing where the login screen sends people.
    const { token, expiresAt } = await issueAuthSession(match.user, {
      userAgent: req.get('user-agent') ?? null,
    });
    setAuthCookie(res, token, expiresAt);
    redirect(res, webPage('/dashboard'));
  } catch (error) {
    next(error);
  }
}
