// Step 1.16 — the exchange with Google (D25).
//
// Proves the done-when: a forged, replayed or mismatched callback is refused,
// and a genuine one yields Google's sub, email, email_verified and name.
//
// Google is faked, never called. The suite makes its own RSA signing key,
// publishes it as Google's key set, signs ID tokens with it, and stands in for
// Google's token endpoint, by intercepting `fetch` for Google's two hosts only.
// That is what lets each bad case be produced on purpose. Every other request
// — the suite calling its own server — goes through untouched, and a request
// to any other Google address fails the test rather than leave the machine.

import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { createApp } from '../src/app.js';
import { prisma } from '../src/db/client.js';
import {
  FLOW_COOKIE_NAME,
  GoogleSignInError,
  beginGoogleSignIn,
  finishGoogleSignIn,
  forgetGoogleKeys,
} from '../src/services/googleOAuthService.js';
import { linkIdentity } from '../src/repositories/authIdentityRepository.js';
import { authCookieName } from '../src/services/authSessionService.js';

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const WEB_ORIGIN = process.env.WEB_ORIGIN;

// ---------- the fake Google ----------

function makeSigningKey(kid) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return {
    kid,
    privateKey,
    jwk: { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' },
  };
}

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function signIdToken(claims, { key, header = {} }) {
  const head = b64({ alg: 'RS256', kid: key.kid, typ: 'JWT', ...header });
  const body = b64(claims);
  const signature = sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key.privateKey);
  return `${head}.${body}.${signature.toString('base64url')}`;
}

const realFetch = globalThis.fetch;

const google = {
  publishedKeys: [],
  // What the token endpoint does with a code; set per test.
  answer: null,
  usedCodes: new Set(),
  tokenRequests: [],
  keyRequests: 0,

  reset() {
    this.publishedKeys = [genuineKey];
    this.answer = null;
    this.usedCodes = new Set();
    this.tokenRequests = [];
    this.keyRequests = 0;
    forgetGoogleKeys();
  },

  async fetch(input, init = {}) {
    const url = new URL(String(input));

    if (url.href === 'https://www.googleapis.com/oauth2/v3/certs') {
      this.keyRequests += 1;
      return Response.json(
        { keys: this.publishedKeys.map((key) => key.jwk) },
        { headers: { 'cache-control': 'public, max-age=3600' } },
      );
    }

    if (url.href === 'https://oauth2.googleapis.com/token') {
      const form = Object.fromEntries(new URLSearchParams(String(init.body)));
      this.tokenRequests.push(form);
      // Like Google: an authorization code is good for one exchange.
      if (this.usedCodes.has(form.code)) {
        return Response.json({ error: 'invalid_grant' }, { status: 400 });
      }
      this.usedCodes.add(form.code);
      return this.answer(form);
    }

    throw new Error(`Unexpected request to Google in a test: ${url.href}`);
  },
};

const genuineKey = makeSigningKey('genuine-key-1');

function isGoogle(input) {
  const host = new URL(String(input instanceof Request ? input.url : input)).hostname;
  return host.endsWith('google.com') || host.endsWith('googleapis.com');
}

// ---------- helpers ----------

const nowSeconds = () => Math.floor(Date.now() / 1000);

function goodClaims(nonce, overrides = {}) {
  return {
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    sub: `1098${Math.floor(Math.random() * 1e12)}`,
    email: 'ada@example.invalid',
    email_verified: true,
    name: 'Ada Obi',
    iat: nowSeconds(),
    exp: nowSeconds() + 3600,
    nonce,
    ...overrides,
  };
}

/** Starts a sign-in and returns what Google and the browser would each hold. */
function startFlow() {
  const { url, cookieValue } = beginGoogleSignIn();
  const params = new URL(url).searchParams;
  return {
    url,
    params,
    cookieValue,
    state: params.get('state'),
    nonce: params.get('nonce'),
  };
}

/** Has the fake token endpoint answer with an ID token built from the flow. */
function googleAnswers(buildToken) {
  google.answer = () => Response.json({ id_token: buildToken(), access_token: 'unused' });
}

async function refusedWith(promise, reason) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof GoogleSignInError, `expected a refusal, got ${error}`);
    assert.equal(error.reason, reason);
    return true;
  });
}

describe('Google sign-in exchange (step 1.16)', () => {
  before(() => {
    globalThis.fetch = (input, init) =>
      isGoogle(input) ? google.fetch(input, init) : realFetch(input, init);
  });

  after(() => {
    globalThis.fetch = realFetch;
  });

  beforeEach(() => google.reset());

  describe('starting', () => {
    it('sends the person to Google with everything the flow needs', () => {
      const { url, params } = startFlow();

      assert.ok(url.startsWith('https://accounts.google.com/o/oauth2/v2/auth?'));
      assert.equal(params.get('client_id'), CLIENT_ID);
      assert.equal(params.get('redirect_uri'), process.env.GOOGLE_REDIRECT_URI);
      assert.equal(params.get('response_type'), 'code');
      assert.equal(params.get('scope'), 'openid email profile');
      assert.equal(params.get('code_challenge_method'), 'S256');
      assert.equal(params.get('prompt'), 'select_account');
      for (const name of ['state', 'nonce', 'code_challenge']) {
        assert.match(
          params.get(name),
          /^[A-Za-z0-9_-]{43}$/,
          `${name} is 32 random bytes`,
        );
      }
    });

    it('never puts the PKCE verifier in the address Google sees', () => {
      const { url, cookieValue } = startFlow();
      const [payload] = cookieValue.split('.');
      const { verifier } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));

      assert.ok(!url.includes(verifier));
    });

    it('makes fresh values for every attempt', () => {
      const first = startFlow();
      const second = startFlow();

      assert.notEqual(first.state, second.state);
      assert.notEqual(first.nonce, second.nonce);
      assert.notEqual(
        first.params.get('code_challenge'),
        second.params.get('code_challenge'),
      );
    });
  });

  describe('finishing', () => {
    it('accepts a genuine callback and yields the four facts', async () => {
      const flow = startFlow();
      const claims = goodClaims(flow.nonce);
      googleAnswers(() => signIdToken(claims, { key: genuineKey }));

      const facts = await finishGoogleSignIn({
        query: { code: 'code-1', state: flow.state },
        cookieValue: flow.cookieValue,
      });

      assert.deepEqual(facts, {
        subject: claims.sub,
        email: 'ada@example.invalid',
        emailVerified: true,
        name: 'Ada Obi',
      });
    });

    it('trades the code with the client secret and the verifier matching the challenge', async () => {
      const flow = startFlow();
      googleAnswers(() => signIdToken(goodClaims(flow.nonce), { key: genuineKey }));

      await finishGoogleSignIn({
        query: { code: 'code-1', state: flow.state },
        cookieValue: flow.cookieValue,
      });

      const [request] = google.tokenRequests;
      assert.equal(request.code, 'code-1');
      assert.equal(request.client_id, CLIENT_ID);
      assert.equal(request.client_secret, process.env.GOOGLE_CLIENT_SECRET);
      assert.equal(request.redirect_uri, process.env.GOOGLE_REDIRECT_URI);
      assert.equal(request.grant_type, 'authorization_code');
      assert.equal(
        createHash('sha256').update(request.code_verifier).digest('base64url'),
        flow.params.get('code_challenge'),
      );
    });

    it('reports an unverified Google email as unverified, for 1.17 to refuse', async () => {
      const flow = startFlow();
      googleAnswers(() =>
        signIdToken(goodClaims(flow.nonce, { email_verified: false }), {
          key: genuineKey,
        }),
      );

      const facts = await finishGoogleSignIn({
        query: { code: 'code-1', state: flow.state },
        cookieValue: flow.cookieValue,
      });

      assert.equal(facts.emailVerified, false);
    });

    it('fetches Google’s keys again when Google has rotated them', async () => {
      const flow = startFlow();
      googleAnswers(() => signIdToken(goodClaims(flow.nonce), { key: genuineKey }));
      await finishGoogleSignIn({
        query: { code: 'code-1', state: flow.state },
        cookieValue: flow.cookieValue,
      });

      const rotated = makeSigningKey('genuine-key-2');
      google.publishedKeys = [genuineKey, rotated];
      const next = startFlow();
      googleAnswers(() => signIdToken(goodClaims(next.nonce), { key: rotated }));

      await finishGoogleSignIn({
        query: { code: 'code-2', state: next.state },
        cookieValue: next.cookieValue,
      });
      assert.equal(google.keyRequests, 2);
    });
  });

  describe('refusing a mismatched callback', () => {
    it('refuses a state that does not match, before contacting Google', async () => {
      const flow = startFlow();

      await refusedWith(
        finishGoogleSignIn({
          query: { code: 'code-1', state: startFlow().state },
          cookieValue: flow.cookieValue,
        }),
        'state mismatch',
      );
      assert.equal(google.tokenRequests.length, 0);
    });

    it('refuses a callback with no flow cookie', async () => {
      const flow = startFlow();

      await refusedWith(
        finishGoogleSignIn({
          query: { code: 'code-1', state: flow.state },
          cookieValue: null,
        }),
        'no flow cookie',
      );
    });

    it('refuses a flow cookie the API did not write', async () => {
      const flow = startFlow();
      const [payload, signature] = flow.cookieValue.split('.');
      const contents = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      const extended = Buffer.from(
        JSON.stringify({ ...contents, exp: contents.exp + 86400 }),
      ).toString('base64url');

      await refusedWith(
        finishGoogleSignIn({
          query: { code: 'code-1', state: flow.state },
          cookieValue: `${extended}.${signature}`,
        }),
        'flow cookie signature',
      );
    });

    it('refuses a flow older than ten minutes', async () => {
      const flow = startFlow();

      await refusedWith(
        finishGoogleSignIn({
          query: { code: 'code-1', state: flow.state },
          cookieValue: flow.cookieValue,
          now: Date.now() + 11 * 60 * 1000,
        }),
        'flow expired',
      );
    });

    it('refuses when Google will not trade the code', async () => {
      const flow = startFlow();
      google.answer = () => Response.json({ error: 'invalid_grant' }, { status: 400 });

      await refusedWith(
        finishGoogleSignIn({
          query: { code: 'code-1', state: flow.state },
          cookieValue: flow.cookieValue,
        }),
        'token endpoint answered 400',
      );
    });
  });

  describe('refusing a forged or misdirected ID token', () => {
    async function finishWith(buildClaims, signOptions = {}) {
      const flow = startFlow();
      googleAnswers(() =>
        signIdToken(buildClaims(flow.nonce), { key: genuineKey, ...signOptions }),
      );
      return finishGoogleSignIn({
        query: { code: `code-${randomUUID()}`, state: flow.state },
        cookieValue: flow.cookieValue,
      });
    }

    it('refuses a token signed by anyone but Google', async () => {
      const impostor = makeSigningKey(genuineKey.kid);
      await refusedWith(finishWith(goodClaims, { key: impostor }), 'id_token signature');
    });

    it('refuses a token claiming no algorithm', async () => {
      await refusedWith(
        finishWith(goodClaims, { header: { alg: 'none' } }),
        'unexpected id_token algorithm',
      );
    });

    it('refuses a token signed with a key Google has not published', async () => {
      await refusedWith(
        finishWith(goodClaims, { key: makeSigningKey('never-published') }),
        'unknown signing key',
      );
    });

    it('refuses a token from another issuer', async () => {
      await refusedWith(
        finishWith((nonce) =>
          goodClaims(nonce, { iss: 'https://login.example.invalid' }),
        ),
        'issuer',
      );
    });

    it('refuses a token issued to a different app', async () => {
      await refusedWith(
        finishWith((nonce) =>
          goodClaims(nonce, { aud: 'someone-else.apps.googleusercontent.com' }),
        ),
        'audience',
      );
    });

    it('refuses an expired token', async () => {
      await refusedWith(
        finishWith((nonce) =>
          goodClaims(nonce, { iat: nowSeconds() - 7200, exp: nowSeconds() - 3600 }),
        ),
        'expired',
      );
    });

    it('refuses a token from a different sign-in attempt', async () => {
      await refusedWith(
        finishWith(() => goodClaims('another-attempts-nonce')),
        'nonce mismatch',
      );
    });
  });

  describe('over HTTP', () => {
    let server;
    let origin;
    const savedSecure = process.env.AUTH_COOKIE_SECURE;

    before(async () => {
      server = createApp().listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      origin = `http://127.0.0.1:${server.address().port}`;
    });

    after(async () => {
      await new Promise((resolve) => server.close(resolve));
    });

    afterEach(() => {
      if (savedSecure === undefined) delete process.env.AUTH_COOKIE_SECURE;
      else process.env.AUTH_COOKIE_SECURE = savedSecure;
      process.env.GOOGLE_CLIENT_SECRET = 'blocked-by-test-setup';
    });

    const get = (path, cookie) =>
      fetch(`${origin}${path}`, {
        redirect: 'manual',
        headers: cookie ? { cookie: `${FLOW_COOKIE_NAME}=${cookie}` } : {},
      });

    function flowCookieFrom(response) {
      const header = response.headers
        .getSetCookie()
        .find((c) => c.startsWith(`${FLOW_COOKIE_NAME}=`));
      assert.ok(header, 'a flow cookie was set');
      return { header, value: header.slice(FLOW_COOKIE_NAME.length + 1).split(';')[0] };
    }

    async function startOverHttp() {
      const response = await get('/auth/google');
      const { value } = flowCookieFrom(response);
      const params = new URL(response.headers.get('location')).searchParams;
      return { cookie: value, state: params.get('state'), nonce: params.get('nonce') };
    }

    it('redirects to Google with a locked-down, ten-minute flow cookie', async () => {
      delete process.env.AUTH_COOKIE_SECURE; // D20: Secure unless explicitly opted out

      const response = await get('/auth/google');

      assert.equal(response.status, 302);
      assert.ok(
        response.headers.get('location').startsWith('https://accounts.google.com/'),
      );
      assert.equal(response.headers.get('cache-control'), 'no-store');
      const { header } = flowCookieFrom(response);
      assert.match(header, /; Max-Age=600/);
      assert.match(header, /; Path=\/auth\/google/);
      assert.match(header, /; HttpOnly/);
      assert.match(header, /; Secure/);
      assert.match(header, /; SameSite=Lax/);
      assert.doesNotMatch(header, /; Domain=/);
    });

    it('sends a verified new user to finish signing up, writing no account yet (1.18)', async () => {
      const flow = await startOverHttp();
      const email = `step-1-16-google+${randomUUID()}@example.invalid`;
      googleAnswers(() =>
        signIdToken(goodClaims(flow.nonce, { email }), { key: genuineKey }),
      );

      const response = await get(
        `/auth/google/callback?code=code-1&state=${flow.state}`,
        flow.cookie,
      );

      assert.equal(response.status, 302);
      assert.equal(response.headers.get('location'), `${WEB_ORIGIN}/register/google`);
      const signUp = response.headers
        .getSetCookie()
        .find((h) => h.startsWith('google_sign_up='));
      assert.ok(signUp, 'a sign-up cookie was set');
      assert.match(signUp, /; Max-Age=1800/);
      assert.match(signUp, /; Path=\/auth\/google/);
      assert.match(signUp, /; HttpOnly/);
      assert.match(signUp, /; SameSite=Lax/);
      assert.doesNotMatch(signUp, /; Domain=/);
      assert.equal(google.tokenRequests.length, 1, 'the code was traded');
      assert.match(flowCookieFrom(response).header, /Expires=Thu, 01 Jan 1970/);
      assert.equal(await prisma.user.count({ where: { email } }), 0);
    });

    it('signs a linked user in with an ordinary auth session and lands on the dashboard (1.17)', async () => {
      const user = await prisma.user.create({
        data: {
          email: `step-1-17-google-http+${randomUUID()}@example.invalid`,
          fullName: 'Linked Over HTTP',
          status: 'enabled',
          emailVerifiedAt: new Date(),
        },
      });
      try {
        const subject = `test-sub-${randomUUID()}`;
        await linkIdentity({ userId: user.id, provider: 'google', subject });
        const flow = await startOverHttp();
        googleAnswers(() =>
          signIdToken(goodClaims(flow.nonce, { sub: subject, email: user.email }), {
            key: genuineKey,
          }),
        );

        const response = await get(
          `/auth/google/callback?code=code-1&state=${flow.state}`,
          flow.cookie,
        );

        assert.equal(response.status, 302);
        assert.equal(response.headers.get('location'), `${WEB_ORIGIN}/dashboard`);
        const authCookie = response.headers
          .getSetCookie()
          .find((header) => header.startsWith(`${authCookieName()}=`));
        assert.ok(authCookie, 'the auth cookie was set');
        assert.match(authCookie, /; HttpOnly/);
        assert.equal(
          await prisma.authSession.count({ where: { userId: user.id, revokedAt: null } }),
          1,
        );
      } finally {
        await prisma.user.delete({ where: { id: user.id } });
      }
    });

    it('refuses a replayed callback, with or without the cookie', async () => {
      const flow = await startOverHttp();
      googleAnswers(() => signIdToken(goodClaims(flow.nonce), { key: genuineKey }));
      const path = `/auth/google/callback?code=code-1&state=${flow.state}`;
      await get(path, flow.cookie);

      // The browser has dropped the cookie: the second arrival has none.
      const withoutCookie = await get(path);
      assert.equal(
        withoutCookie.headers.get('location'),
        `${WEB_ORIGIN}/login?google=failed`,
      );

      // A captured cookie replayed too: Google will not trade a code twice.
      const withCookie = await get(path, flow.cookie);
      assert.equal(
        withCookie.headers.get('location'),
        `${WEB_ORIGIN}/login?google=failed`,
      );
    });

    it('says only "failed", never which check failed', async () => {
      const flow = await startOverHttp();

      const response = await get(
        `/auth/google/callback?code=code-1&state=wrong`,
        flow.cookie,
      );

      assert.equal(response.headers.get('location'), `${WEB_ORIGIN}/login?google=failed`);
    });

    it('treats Cancel on Google’s screen as cancelled', async () => {
      const flow = await startOverHttp();

      const response = await get(
        `/auth/google/callback?error=access_denied&state=${flow.state}`,
        flow.cookie,
      );

      assert.equal(
        response.headers.get('location'),
        `${WEB_ORIGIN}/login?google=cancelled`,
      );
      assert.equal(google.tokenRequests.length, 0);
    });

    it('answers "unavailable" when Google sign-in is not configured', async () => {
      process.env.GOOGLE_CLIENT_SECRET = '';

      const response = await get('/auth/google');

      assert.equal(response.status, 302);
      assert.equal(
        response.headers.get('location'),
        `${WEB_ORIGIN}/login?google=unavailable`,
      );
      assert.equal(response.headers.getSetCookie().length, 0);
    });
  });
});
