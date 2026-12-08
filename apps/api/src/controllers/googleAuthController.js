// "Continue with Google" request handling (D25, steps 1.16 to 1.18).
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
//   unavailable  Google sign-in is not configured
//
// A verified person with no account here goes instead to /register/google,
// the "Finish your account" screen (1.19), carrying a signed sign-up cookie;
// that screen reads and completes it through GET and POST /auth/google/sign-up,
// which answer in JSON like the rest of the auth routes (1.18).
//
// Which check failed, or why a match was refused, is written to the server log
// and never into the URL.

import { fieldErrors, googleSignUpSchema } from '@platform/schemas';

import {
  FLOW_COOKIE_NAME,
  FLOW_COOKIE_PATH,
  FLOW_TTL_SECONDS,
  GoogleSignInError,
  SIGN_UP_COOKIE_NAME,
  SIGN_UP_TTL_SECONDS,
  beginGoogleSignIn,
  finishGoogleSignIn,
  googleSignInConfigured,
  openSignUp,
  sealSignUp,
} from '../services/googleOAuthService.js';
import {
  authCookieOptions,
  issueAuthSession,
  setAuthCookie,
} from '../services/authSessionService.js';
import { resolveRoleStanding } from '../services/authService.js';
import { signInWithGoogle } from '../services/googleSignInService.js';
import { registerLearnerWithGoogle } from '../services/registrationService.js';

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

// The flow and sign-up cookies follow the auth cookie's Secure rule (D20), but
// not its SameSite or domain. Lax always: Google's redirect back is a
// top-level navigation from another site, which Lax admits and Strict would
// not. And host-only: both are read by the API alone, under /auth/google.
function googleCookieOptions() {
  return {
    httpOnly: true,
    secure: authCookieOptions().secure,
    sameSite: 'lax',
    path: FLOW_COOKIE_PATH,
  };
}

function readCookie(req, name) {
  for (const pair of (req.headers?.cookie ?? '').split(';')) {
    const separator = pair.indexOf('=');
    if (separator !== -1 && pair.slice(0, separator).trim() === name) {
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
    ...googleCookieOptions(),
    maxAge: FLOW_TTL_SECONDS * 1000,
  });
  redirect(res, url);
}

export async function googleCallback(req, res, next) {
  const cookieValue = readCookie(req, FLOW_COOKIE_NAME);

  // Single use, whatever happens next. This is what makes a replayed callback
  // fail: the second arrival finds no cookie.
  res.clearCookie(FLOW_COOKIE_NAME, googleCookieOptions());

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

    // Someone with no account here. Nothing has been written: the verified
    // facts travel in a signed cookie to the "Finish your account" screen,
    // which completes the sign-up through POST /auth/google/sign-up.
    if (match.outcome === 'new_user') {
      res.cookie(SIGN_UP_COOKIE_NAME, sealSignUp(facts), {
        ...googleCookieOptions(),
        maxAge: SIGN_UP_TTL_SECONDS * 1000,
      });
      redirect(res, webPage('/register/google'));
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

// ---------- finishing a sign-up (1.18) ----------

// One message for a missing, altered or expired sign-up cookie: the remedy is
// the same — continue with Google again — and the difference is of no use to
// the person and of some use to a forger.
function noSignUp(res) {
  res
    .status(401)
    .json({ error: { status: 401, message: 'No Google sign-up in progress' } });
}

function readSignUp(req) {
  try {
    return openSignUp(readCookie(req, SIGN_UP_COOKIE_NAME));
  } catch (error) {
    if (error instanceof GoogleSignInError) return null;
    throw error;
  }
}

/**
 * What the "Finish your account" screen shows: the address the account will
 * be created under, and Google's name to prefill. Never Google's ID.
 */
export function pendingGoogleSignUp(req, res) {
  res.set('Cache-Control', 'no-store');
  const facts = readSignUp(req);
  if (!facts) {
    noSignUp(res);
    return;
  }
  res.status(200).json({ email: facts.email, name: facts.name });
}

export async function completeGoogleSignUp(req, res, next) {
  res.set('Cache-Control', 'no-store');

  const facts = readSignUp(req);
  if (!facts) {
    noSignUp(res);
    return;
  }

  const parsed = googleSignUpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({
      error: {
        status: 422,
        message: 'Check the highlighted fields',
        fields: fieldErrors(parsed.error),
      },
    });
    return;
  }
  const input = parsed.data;

  // Registration's own rule, checked here because the learner's address comes
  // from Google rather than from the form.
  if (
    input.relationship === 'guardian' &&
    input.guardian.email === facts.email.trim().toLowerCase()
  ) {
    res.status(422).json({
      error: {
        status: 422,
        message: 'Check the highlighted fields',
        fields: { 'guardian.email': 'Use a different address from the learner’s' },
      },
    });
    return;
  }

  try {
    const result = await registerLearnerWithGoogle(facts, input);

    // Single use from here: the sign-up is either done or refused.
    res.clearCookie(SIGN_UP_COOKIE_NAME, googleCookieOptions());

    if (result.outcome !== 'signed_in') {
      console.warn(`Google sign-up refused: ${result.reason ?? result.outcome}`);
      res
        .status(403)
        .json({ error: { status: 403, message: 'Google sign-up was refused' } });
      return;
    }

    const { token, expiresAt } = await issueAuthSession(result.user, {
      userAgent: req.get('user-agent') ?? null,
    });
    setAuthCookie(res, token, expiresAt);

    // 201 when this request created the account; 200 when it signed in to one
    // that already existed — a second submission, or an account matched by 1.17.
    res.status(result.created ? 201 : 200).json({
      user: result.user,
      standing: await resolveRoleStanding(result.user.id),
    });
  } catch (error) {
    next(error);
  }
}
