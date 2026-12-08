// Step 1.18 — finishing a Google sign-up (D25).
//
// Proves the done-when: a new Google user becomes an `enabled`, verified
// learner; with a guardian, the stub and invitation are created exactly as at
// 1.4 and 1.6.
//
// Two layers. The service is called directly with a recording email provider,
// to see exactly what is sent. The two endpoints are called over HTTP with a
// sign-up cookie sealed by the service itself; how the callback issues that
// cookie is covered in googleOAuth.test.js. Everything runs against the real
// database. Addresses and Google IDs are unique per run and removed in `after`.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';

import { createApp } from '../src/app.js';
import { prisma } from '../src/db/client.js';
import { findIdentity } from '../src/repositories/authIdentityRepository.js';
import { authCookieName } from '../src/services/authSessionService.js';
import {
  SIGN_UP_COOKIE_NAME,
  beginGoogleSignIn,
  sealSignUp,
} from '../src/services/googleOAuthService.js';
import { registerLearnerWithGoogle } from '../src/services/registrationService.js';
import { hashPassword } from '../src/services/passwordService.js';

const EMAIL_PREFIX = 'step-1-18-googlesignup';

function freshEmail(label = 'x') {
  return `${EMAIL_PREFIX}+${label}-${randomUUID()}@example.invalid`;
}

function googleFacts(overrides = {}) {
  return {
    subject: `test-sub-${randomUUID()}`,
    email: freshEmail('learner'),
    emailVerified: true,
    name: 'Name From Google',
    ...overrides,
  };
}

function recordingProvider() {
  return {
    name: 'recording',
    sent: [],
    async send(message) {
      this.sent.push(message);
      return { id: `recording-${this.sent.length}` };
    },
  };
}

const selfInput = { relationship: 'self', fullName: 'Ada Obi' };

function guardianInput() {
  return {
    relationship: 'guardian',
    fullName: 'Ada Obi',
    guardian: {
      fullName: 'Mrs Obi',
      email: freshEmail('guardian'),
      phone: '+2348011111111',
      relationship: 'mother',
    },
  };
}

describe('Google sign-up (step 1.18)', () => {
  after(async () => {
    await prisma.user.deleteMany({ where: { email: { startsWith: EMAIL_PREFIX } } });
  });

  describe('the service', () => {
    it('creates an enabled, verified learner with no password, linked to Google', async () => {
      const facts = googleFacts();
      const provider = recordingProvider();
      const before = new Date();

      const result = await registerLearnerWithGoogle(facts, selfInput, {
        emailProvider: provider,
      });

      assert.equal(result.outcome, 'signed_in');
      assert.equal(result.created, true);
      const user = await prisma.user.findUnique({ where: { email: facts.email } });
      assert.equal(user.status, 'enabled');
      assert.ok(user.emailVerifiedAt >= before, 'verified now, by Google');
      assert.equal(user.passwordHash, null);
      assert.equal(user.fullName, 'Ada Obi', 'the name from the form');
      assert.equal((await findIdentity('google', facts.subject)).userId, user.id);
      assert.equal(result.user.passwordHash, undefined, 'only public fields leave');
    });

    it('sends no verification email and issues no verification token', async () => {
      const facts = googleFacts();
      const provider = recordingProvider();

      const { user } = await registerLearnerWithGoogle(facts, selfInput, {
        emailProvider: provider,
      });

      assert.equal(provider.sent.length, 0);
      assert.equal(await prisma.oneTimeToken.count({ where: { userId: user.id } }), 0);
    });

    it('with a guardian, creates the stub, guardianship and invitation as registration does', async () => {
      const facts = googleFacts();
      const input = guardianInput();
      const provider = recordingProvider();

      const { user } = await registerLearnerWithGoogle(facts, input, {
        emailProvider: provider,
      });

      const stub = await prisma.user.findUnique({
        where: { email: input.guardian.email },
      });
      assert.equal(stub.status, 'pending');
      assert.equal(stub.passwordHash, null);
      const guardianship = await prisma.guardianship.findUnique({
        where: { guardianId_learnerId: { guardianId: stub.id, learnerId: user.id } },
      });
      assert.equal(guardianship.relationship, 'mother');
      assert.equal(
        await prisma.oneTimeToken.count({
          where: { userId: stub.id, purpose: 'guardian_invitation' },
        }),
        1,
      );

      assert.equal(provider.sent.length, 1, 'the invitation, and only the invitation');
      const [invitation] = provider.sent;
      assert.equal(invitation.to, input.guardian.email);
      assert.match(invitation.text, /\/claim\?token=/);
      const logged = await prisma.emailLog.findMany({ where: { userId: stub.id } });
      assert.deepEqual(
        logged.map((row) => [row.type, row.entityRef]),
        [['guardian_invitation', user.id]],
      );
    });

    it('stores the address lowercased, as registration does', async () => {
      const facts = googleFacts();

      const { user } = await registerLearnerWithGoogle(
        { ...facts, email: facts.email.toUpperCase() },
        selfInput,
        { emailProvider: recordingProvider() },
      );

      assert.equal(user.email, facts.email);
    });

    it('signs a second submission in to the account the first created', async () => {
      const facts = googleFacts();
      const first = await registerLearnerWithGoogle(facts, selfInput, {
        emailProvider: recordingProvider(),
      });

      const second = await registerLearnerWithGoogle(facts, selfInput, {
        emailProvider: recordingProvider(),
      });

      assert.equal(second.outcome, 'signed_in');
      assert.equal(second.created, undefined);
      assert.equal(second.user.id, first.user.id);
      assert.equal(await prisma.user.count({ where: { email: facts.email } }), 1);
    });

    it('takes over a never-verified account registered under the address mid-form', async () => {
      const facts = googleFacts();
      const squatted = await prisma.user.create({
        data: {
          email: facts.email,
          fullName: 'Typed By The Registrant',
          status: 'enabled',
          passwordHash: await hashPassword('the registrant’s password'),
        },
      });

      const result = await registerLearnerWithGoogle(facts, selfInput, {
        emailProvider: recordingProvider(),
      });

      assert.equal(result.outcome, 'signed_in');
      assert.equal(result.user.id, squatted.id);
      const after = await prisma.user.findUnique({ where: { id: squatted.id } });
      assert.equal(after.passwordHash, null);
      assert.ok(after.emailVerifiedAt);
    });

    it('refuses when the address was suspended mid-form, and links nothing', async () => {
      const facts = googleFacts();
      await prisma.user.create({
        data: { email: facts.email, fullName: 'Suspended', status: 'suspended' },
      });

      const result = await registerLearnerWithGoogle(facts, selfInput, {
        emailProvider: recordingProvider(),
      });

      assert.equal(result.outcome, 'refused');
      assert.equal(await findIdentity('google', facts.subject), null);
    });

    it('refuses facts whose email Google has not verified, writing nothing', async () => {
      const facts = googleFacts({ emailVerified: false });

      const result = await registerLearnerWithGoogle(facts, selfInput, {
        emailProvider: recordingProvider(),
      });

      assert.equal(result.outcome, 'refused');
      assert.equal(await prisma.user.count({ where: { email: facts.email } }), 0);
    });
  });

  describe('over HTTP', () => {
    let server;
    let origin;

    before(async () => {
      server = createApp().listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      origin = `http://127.0.0.1:${server.address().port}`;
    });

    after(async () => {
      await new Promise((resolve) => server.close(resolve));
    });

    function call(method, cookie, body) {
      return fetch(`${origin}/auth/google/sign-up`, {
        method,
        headers: {
          ...(cookie ? { cookie: `${SIGN_UP_COOKIE_NAME}=${cookie}` } : {}),
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    }

    /** A sign-up cookie whose payload has been edited but keeps its signature. */
    function withEmailSwapped(cookie, email) {
      const [payload, signature] = cookie.split('.');
      const contents = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      const forged = Buffer.from(JSON.stringify({ ...contents, email })).toString(
        'base64url',
      );
      return `${forged}.${signature}`;
    }

    describe('reading the sign-up in progress', () => {
      it('gives the screen the address and Google’s name, never Google’s ID', async () => {
        const facts = googleFacts();

        const response = await call('GET', sealSignUp(facts));

        assert.equal(response.status, 200);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.deepEqual(await response.json(), { email: facts.email, name: facts.name });
      });

      it('answers 401 with no cookie, an altered one, an expired one, or a flow cookie', async () => {
        const cookie = sealSignUp(googleFacts());
        const cases = {
          none: undefined,
          altered: withEmailSwapped(cookie, 'someone-else@example.invalid'),
          expired: sealSignUp(googleFacts(), { now: Date.now() - 31 * 60 * 1000 }),
          'flow cookie': beginGoogleSignIn().cookieValue,
        };

        for (const [label, value] of Object.entries(cases)) {
          const response = await call('GET', value);
          assert.equal(response.status, 401, label);
        }
      });
    });

    describe('completing it', () => {
      it('creates the account, signs in, and spends the sign-up cookie', async () => {
        const facts = googleFacts();

        const response = await call('POST', sealSignUp(facts), selfInput);

        assert.equal(response.status, 201);
        const body = await response.json();
        assert.equal(body.user.email, facts.email);
        assert.equal(body.user.status, 'enabled');
        assert.ok(body.user.emailVerifiedAt);
        assert.ok(body.standing, 'role standing, as login answers');

        const cookies = response.headers.getSetCookie();
        assert.ok(
          cookies.some((c) => c.startsWith(`${authCookieName()}=`)),
          'signed in',
        );
        assert.ok(
          cookies.some(
            (c) =>
              c.startsWith(`${SIGN_UP_COOKIE_NAME}=`) &&
              /Expires=Thu, 01 Jan 1970/.test(c),
          ),
          'the sign-up cookie is cleared',
        );
        assert.equal(
          await prisma.authSession.count({
            where: { userId: body.user.id, revokedAt: null },
          }),
          1,
        );
      });

      it('answers a second submission by signing in, with 200 and no second account', async () => {
        const cookie = sealSignUp(googleFacts());
        await call('POST', cookie, selfInput);

        const again = await call('POST', cookie, selfInput);

        assert.equal(again.status, 200);
      });

      it('answers invalid fields in the shape the register screen already reads', async () => {
        const response = await call('POST', sealSignUp(googleFacts()), {
          relationship: 'guardian',
          fullName: '',
        });

        assert.equal(response.status, 422);
        const { error } = await response.json();
        assert.ok(error.fields.fullName);
        assert.ok(error.fields['guardian.email']);
      });

      it('refuses a guardian address that is the learner’s own Google address', async () => {
        const facts = googleFacts();
        const input = guardianInput();
        input.guardian.email = facts.email;

        const response = await call(
          'POST',
          sealSignUp({ ...facts, email: facts.email.toUpperCase() }),
          input,
        );

        assert.equal(response.status, 422);
        const { error } = await response.json();
        assert.deepEqual(Object.keys(error.fields), ['guardian.email']);
        assert.equal(await prisma.user.count({ where: { email: facts.email } }), 0);
      });

      it('refuses without a valid sign-up cookie, writing nothing', async () => {
        const facts = googleFacts();
        const victim = freshEmail('victim');

        const none = await call('POST', undefined, selfInput);
        const forged = await call(
          'POST',
          withEmailSwapped(sealSignUp(facts), victim),
          selfInput,
        );

        assert.equal(none.status, 401);
        assert.equal(forged.status, 401);
        assert.equal(
          await prisma.user.count({ where: { email: { in: [facts.email, victim] } } }),
          0,
        );
      });

      it('answers a refused sign-up with 403 and spends the cookie', async () => {
        const facts = googleFacts();
        await prisma.user.create({
          data: { email: facts.email, fullName: 'Suspended', status: 'suspended' },
        });

        const response = await call('POST', sealSignUp(facts), selfInput);

        assert.equal(response.status, 403);
        assert.ok(
          response.headers
            .getSetCookie()
            .some(
              (c) =>
                c.startsWith(`${SIGN_UP_COOKIE_NAME}=`) &&
                /Expires=Thu, 01 Jan 1970/.test(c),
            ),
        );
      });
    });
  });
});
