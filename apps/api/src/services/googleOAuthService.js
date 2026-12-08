// "Continue with Google": the exchange with Google (D25, step 1.16).
//
// This module answers one question — is this a genuine Google user who just
// signed in through us, and who are they? — and nothing else. It does not read
// or write the database and it does not sign anyone in; account matching is
// step 1.17.
//
// The flow is OpenID Connect's authorization code flow with PKCE:
//
//   begin   three random values — state, nonce, PKCE verifier — go into a
//           short-lived signed cookie; Google receives only state, nonce and
//           the verifier's hash.
//   finish  the state in the callback must match the cookie; the code is
//           traded server to server with the verifier and the client secret;
//           the ID token that comes back is checked for signature, issuer,
//           audience, expiry and nonce.
//
// Every check maps to an attack, recorded where the check is made. A failed
// check throws GoogleSignInError with an internal reason for the server log;
// the person only ever sees that Google sign-in didn't work, as with the
// token-redemption failures at 1.7.
//
// Written on node:crypto rather than a JWT library, holding the line in
// rateLimit.js: the platform provides RSA verification and JWK import. The
// verifier is pinned to RS256 and to keys fetched from Google, so the usual
// JWT pitfalls — `alg: none`, an HMAC key confused for a public key, a key
// supplied by the token itself — have no path in.

import {
  createHash,
  createHmac,
  createPublicKey,
  randomBytes,
  timingSafeEqual,
  verify,
} from 'node:crypto';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

// Google documents both spellings as valid issuers for its ID tokens.
const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

// The three basic scopes (1.13): who the person is, their email, their name.
const SCOPE = 'openid email profile';

// How long someone has to pick an account on Google's screen and come back.
export const FLOW_TTL_SECONDS = 10 * 60;

// Tolerance for the difference between our clock and Google's.
const CLOCK_SKEW_SECONDS = 60;

// Keys are cached for as long as Google's Cache-Control says, or this long if
// it says nothing usable.
const DEFAULT_KEY_CACHE_SECONDS = 60 * 60;

export const FLOW_COOKIE_NAME = 'google_sign_in';
// The callback is under this path, so the cookie reaches it and nowhere else.
export const FLOW_COOKIE_PATH = '/auth/google';

/**
 * A callback that must not sign anyone in. `reason` is for the server log
 * only; it is never shown, because naming the failed check would tell a
 * stranger which part of a forgery to fix.
 */
export class GoogleSignInError extends Error {
  constructor(reason, options) {
    super(`Google sign-in refused: ${reason}`, options);
    this.name = 'GoogleSignInError';
    this.reason = reason;
  }
}

// ---------- configuration ----------

function readConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();
  const cookieSecret = process.env.AUTH_SESSION_SECRET;
  if (!clientId || !clientSecret || !redirectUri || !cookieSecret) return null;
  return { clientId, clientSecret, redirectUri, cookieSecret };
}

/** Whether every setting Google sign-in needs is present. */
export function googleSignInConfigured() {
  return readConfig() !== null;
}

function requireConfig() {
  const config = readConfig();
  if (!config) throw new GoogleSignInError('not configured');
  return config;
}

// ---------- signed cookies ----------
//
// Two cookies carry state between requests, each sealed with an HMAC under its
// own purpose label:
//
//   flow     the sign-in attempt's state, nonce and PKCE verifier (1.16)
//   sign-up  a verified Google person with no account yet (1.18)
//
// The label is part of what is signed, so a cookie sealed for one purpose
// never opens as the other. Both are also domain-separated from the
// auth-session hashing that uses the same secret.

const base64url = (buffer) => Buffer.from(buffer).toString('base64url');

function signCookiePayload(purpose, payload, secret) {
  return createHmac('sha256', secret)
    .update(`google-${purpose}-cookie:${payload}`)
    .digest('base64url');
}

function sealCookie(purpose, contents, secret) {
  const payload = base64url(JSON.stringify(contents));
  return `${payload}.${signCookiePayload(purpose, payload, secret)}`;
}

// Stops: a cookie whose contents the API did not write, such as an expiry
// pushed into the future or, for sign-up, an email address swapped in. For the
// flow cookie, the state comparison is what stops login CSRF; the signature
// keeps everything else in it honest.
function openCookie(purpose, cookieValue, secret, nowSeconds) {
  if (typeof cookieValue !== 'string')
    throw new GoogleSignInError(`no ${purpose} cookie`);

  const [payload, signature, extra] = cookieValue.split('.');
  if (!payload || !signature || extra !== undefined) {
    throw new GoogleSignInError(`malformed ${purpose} cookie`);
  }
  if (!safeEqual(signature, signCookiePayload(purpose, payload, secret))) {
    throw new GoogleSignInError(`${purpose} cookie signature`);
  }

  let contents;
  try {
    contents = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch (error) {
    throw new GoogleSignInError(`malformed ${purpose} cookie`, { cause: error });
  }

  // The cookie's Max-Age is the browser's promise; this is ours.
  if (!(contents.exp > nowSeconds)) throw new GoogleSignInError(`${purpose} expired`);
  return contents;
}

const openFlow = (cookieValue, secret, nowSeconds) =>
  openCookie('flow', cookieValue, secret, nowSeconds);

// ---------- the sign-up cookie (1.18) ----------

export const SIGN_UP_COOKIE_NAME = 'google_sign_up';
// Long enough to read and fill in the "Finish your account" form.
export const SIGN_UP_TTL_SECONDS = 30 * 60;

/**
 * Seals a verified Google person who has no account yet, for the sign-up form
 * to finish. This cookie decides which address the account is created under,
 * which is why it is signed: unsigned, anyone could put an address they don't
 * own into it.
 */
export function sealSignUp(facts, { now = Date.now() } = {}) {
  const { cookieSecret } = requireConfig();
  const exp = Math.floor(now / 1000) + SIGN_UP_TTL_SECONDS;
  const { subject, email, emailVerified, name } = facts;
  return sealCookie(
    'sign-up',
    { subject, email, emailVerified, name, exp },
    cookieSecret,
  );
}

/** The facts a sign-up cookie holds, or a GoogleSignInError. */
export function openSignUp(cookieValue, { now = Date.now() } = {}) {
  const { cookieSecret } = requireConfig();
  const { subject, email, emailVerified, name } = openCookie(
    'sign-up',
    cookieValue,
    cookieSecret,
    Math.floor(now / 1000),
  );
  return { subject, email, emailVerified, name };
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

// ---------- begin ----------

/**
 * Starts a sign-in. Returns Google's address to send the person to, and the
 * cookie value that must travel with them and come back on the callback.
 */
export function beginGoogleSignIn({ now = Date.now() } = {}) {
  const config = requireConfig();

  const state = base64url(randomBytes(32));
  const nonce = base64url(randomBytes(32));
  const verifier = base64url(randomBytes(32));
  const challenge = base64url(createHash('sha256').update(verifier).digest());

  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: SCOPE,
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    // Always show the account chooser: on a shared family phone the account
    // Google remembers is not necessarily the person holding it.
    prompt: 'select_account',
  }).toString();

  const exp = Math.floor(now / 1000) + FLOW_TTL_SECONDS;
  const cookieValue = sealCookie(
    'flow',
    { state, nonce, verifier, exp },
    config.cookieSecret,
  );

  return { url: url.toString(), cookieValue };
}

// ---------- finish ----------

/**
 * Completes a sign-in from the callback's query and the flow cookie. Returns
 * the four facts 1.17 needs, or throws GoogleSignInError.
 *
 * The caller must clear the flow cookie whatever the outcome: it is single
 * use, and clearing it is what makes a replayed callback fail.
 */
export async function finishGoogleSignIn({ query, cookieValue, now = Date.now() }) {
  const config = requireConfig();
  const nowSeconds = Math.floor(now / 1000);

  const flow = openFlow(cookieValue, config.cookieSecret, nowSeconds);

  // Stops login CSRF: someone finishing *their* Google sign-in in your
  // browser, which would sign you into the attacker's account.
  if (typeof query.state !== 'string' || !safeEqual(query.state, flow.state)) {
    throw new GoogleSignInError('state mismatch');
  }
  if (typeof query.code !== 'string' || query.code === '') {
    throw new GoogleSignInError('no code');
  }

  const idToken = await exchangeCode(query.code, flow.verifier, config);
  const claims = await verifyIdToken(idToken, { config, nowSeconds });

  // Stops a genuine ID token from some other sign-in attempt being swapped in.
  if (!safeEqual(claims.nonce ?? '', flow.nonce)) {
    throw new GoogleSignInError('nonce mismatch');
  }

  if (typeof claims.sub !== 'string' || claims.sub === '') {
    throw new GoogleSignInError('no subject');
  }

  return {
    subject: claims.sub,
    email: typeof claims.email === 'string' ? claims.email : null,
    // Only a literal true counts. 1.17 refuses an unverified Google email.
    emailVerified: claims.email_verified === true,
    name: typeof claims.name === 'string' ? claims.name : null,
  };
}

// Stops a stolen code being used by anyone else: Google releases the tokens
// only to a caller holding both the client secret and this flow's verifier.
async function exchangeCode(code, verifier, config) {
  let response;
  try {
    response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }),
    });
  } catch (error) {
    throw new GoogleSignInError('token endpoint unreachable', { cause: error });
  }

  if (!response.ok) {
    throw new GoogleSignInError(`token endpoint answered ${response.status}`);
  }

  const body = await response.json().catch(() => ({}));
  if (typeof body.id_token !== 'string') {
    throw new GoogleSignInError('no id_token in token response');
  }
  return body.id_token;
}

// ---------- the ID token ----------

function decodeSegment(segment) {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
}

async function verifyIdToken(idToken, { config, nowSeconds }) {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new GoogleSignInError('malformed id_token');
  const [headerSegment, payloadSegment, signatureSegment] = parts;

  let header;
  let claims;
  try {
    header = decodeSegment(headerSegment);
    claims = decodeSegment(payloadSegment);
  } catch (error) {
    throw new GoogleSignInError('malformed id_token', { cause: error });
  }

  // Pinned. A token naming any other algorithm — `none` included — is refused
  // before a key is even looked up.
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new GoogleSignInError('unexpected id_token algorithm');
  }

  // Stops a forged token: only Google holds the private half of these keys.
  const key = await googleKey(header.kid);
  const signed = verify(
    'RSA-SHA256',
    Buffer.from(`${headerSegment}.${payloadSegment}`),
    key,
    Buffer.from(signatureSegment, 'base64url'),
  );
  if (!signed) throw new GoogleSignInError('id_token signature');

  // Stops a token from some other identity service.
  if (!ISSUERS.has(claims.iss)) throw new GoogleSignInError('issuer');

  // Stops a real Google token issued to a different app being replayed at
  // ours. Google issues a single audience; an array is not expected and is
  // refused rather than interpreted.
  if (claims.aud !== config.clientId) throw new GoogleSignInError('audience');

  // Stops an old token being used.
  if (!(typeof claims.exp === 'number' && claims.exp + CLOCK_SKEW_SECONDS > nowSeconds)) {
    throw new GoogleSignInError('expired');
  }
  if (typeof claims.iat === 'number' && claims.iat - CLOCK_SKEW_SECONDS > nowSeconds) {
    throw new GoogleSignInError('issued in the future');
  }

  return claims;
}

// ---------- Google's public keys ----------

let keyCache = { keys: new Map(), expiresAt: 0 };

/**
 * The public key Google signed with, by key ID. Fetched from Google's JWKS
 * endpoint and cached per its Cache-Control. An unknown key ID triggers one
 * refetch, because Google rotates its keys; still unknown after that is a
 * refusal. The ID token comes from Google's token endpoint over TLS, never
 * from the browser, so a refetch cannot be driven by a caller.
 */
async function googleKey(kid, nowMs = Date.now()) {
  if (nowMs >= keyCache.expiresAt || !keyCache.keys.has(kid)) {
    keyCache = await fetchGoogleKeys(nowMs);
  }
  const key = keyCache.keys.get(kid);
  if (!key) throw new GoogleSignInError('unknown signing key');
  return key;
}

async function fetchGoogleKeys(nowMs) {
  let response;
  try {
    response = await fetch(KEYS_URL);
  } catch (error) {
    throw new GoogleSignInError('key endpoint unreachable', { cause: error });
  }
  if (!response.ok) {
    throw new GoogleSignInError(`key endpoint answered ${response.status}`);
  }

  const body = await response.json().catch(() => ({}));
  const keys = new Map();
  for (const jwk of Array.isArray(body.keys) ? body.keys : []) {
    // Only RSA signing keys. Anything else in the set is ignored rather than
    // trusted.
    if (jwk.kty !== 'RSA' || typeof jwk.kid !== 'string') continue;
    if (jwk.use !== undefined && jwk.use !== 'sig') continue;
    if (jwk.alg !== undefined && jwk.alg !== 'RS256') continue;
    try {
      keys.set(jwk.kid, createPublicKey({ key: jwk, format: 'jwk' }));
    } catch {
      // A key that will not import cannot verify anything; skip it.
    }
  }

  const maxAge = Number(
    /max-age=(\d+)/.exec(response.headers.get('cache-control') ?? '')?.[1],
  );
  const seconds =
    Number.isFinite(maxAge) && maxAge > 0 ? maxAge : DEFAULT_KEY_CACHE_SECONDS;

  return { keys, expiresAt: nowMs + seconds * 1000 };
}

/** Test seam: forget cached keys, so a suite's own signing keys are fetched. */
export function forgetGoogleKeys() {
  keyCache = { keys: new Map(), expiresAt: 0 };
}
