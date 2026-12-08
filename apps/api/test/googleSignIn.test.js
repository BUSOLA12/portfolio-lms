// Step 1.17 — account matching for Google sign-in (D25).
//
// Proves the done-when: every row of D25's matching table has its own passing
// test, the claim and the squatter takeover included, with the takeover also
// discarding what the registrant entered.
//
// The service is called with the four facts 1.16 yields, so these tests need
// no fake Google; the HTTP path from callback to auth session is covered in
// googleOAuth.test.js. Everything runs against the real database, because the
// behaviour under test is what gets written. Each test makes its own users
// with unique addresses and Google IDs, removed in `after`.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, it } from 'node:test';

import { prisma } from '../src/db/client.js';
import {
  findIdentity,
  linkIdentity,
} from '../src/repositories/authIdentityRepository.js';
import { authenticate } from '../src/services/authService.js';
import {
  issueAuthSession,
  resolveAuthSession,
} from '../src/services/authSessionService.js';
import { signInWithGoogle } from '../src/services/googleSignInService.js';
import {
  claimGuardianInvitation,
  issueGuardianInvitation,
} from '../src/services/invitationService.js';
import { hashPassword } from '../src/services/passwordService.js';

const EMAIL_PREFIX = 'step-1-17-googlesignin';
const PASSWORD = 'the registrant’s password';

const createdUserIds = [];

function freshEmail() {
  return `${EMAIL_PREFIX}+${randomUUID()}@example.invalid`;
}

async function makeUser({
  status = 'enabled',
  verified = true,
  password = false,
  isAdmin = false,
  ...data
} = {}) {
  const user = await prisma.user.create({
    data: {
      email: freshEmail(),
      fullName: 'A Person',
      status,
      isAdmin,
      emailVerifiedAt: verified ? new Date() : null,
      passwordHash: password ? await hashPassword(PASSWORD) : null,
      ...data,
    },
  });
  createdUserIds.push(user.id);
  return user;
}

/** What 1.16 hands over for a Google account with this address. */
function googleFacts(overrides = {}) {
  return {
    subject: `test-sub-${randomUUID()}`,
    email: freshEmail(),
    emailVerified: true,
    name: 'Name From Google',
    ...overrides,
  };
}

const identitiesOf = (userId) => prisma.authIdentity.count({ where: { userId } });

describe('Google sign-in account matching (step 1.17)', () => {
  after(async () => {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: EMAIL_PREFIX } } });
  });

  describe('a Google account already linked', () => {
    it('signs the user in', async () => {
      const user = await makeUser();
      const facts = googleFacts({ email: user.email });
      await linkIdentity({ userId: user.id, provider: 'google', subject: facts.subject });

      const match = await signInWithGoogle(facts);

      assert.equal(match.outcome, 'signed_in');
      assert.equal(match.user.id, user.id);
      assert.equal(match.user.passwordHash, undefined, 'only public fields leave');
    });

    it('signs the user in even after they change the email on their Google account', async () => {
      const user = await makeUser();
      const facts = googleFacts();
      await linkIdentity({ userId: user.id, provider: 'google', subject: facts.subject });

      const match = await signInWithGoogle({
        ...facts,
        email: 'changed@example.invalid',
      });

      assert.equal(match.outcome, 'signed_in');
      assert.equal(match.user.id, user.id);
    });

    it('refuses a suspended user', async () => {
      const user = await makeUser({ status: 'suspended' });
      const facts = googleFacts({ email: user.email });
      await linkIdentity({ userId: user.id, provider: 'google', subject: facts.subject });

      assert.equal((await signInWithGoogle(facts)).outcome, 'refused');
    });
  });

  describe('a Google email Google has not verified', () => {
    it('is refused, and nothing is written', async () => {
      const user = await makeUser();

      const match = await signInWithGoogle(
        googleFacts({ email: user.email, emailVerified: false }),
      );

      assert.equal(match.outcome, 'refused');
      assert.equal(await identitiesOf(user.id), 0);
    });
  });

  describe('an account with the same email', () => {
    it('links a verified account and signs in, leaving its password alone', async () => {
      const user = await makeUser({ password: true });
      const facts = googleFacts({ email: user.email });

      const match = await signInWithGoogle(facts);

      assert.equal(match.outcome, 'signed_in');
      assert.equal(match.user.id, user.id);
      assert.equal((await findIdentity('google', facts.subject)).userId, user.id);
      assert.ok(await authenticate(user.email, PASSWORD), 'the password still works');
      const after = await prisma.user.findUnique({ where: { id: user.id } });
      assert.equal(after.fullName, 'A Person', 'an owner’s own name is kept');
    });

    it('matches regardless of capitals in the Google address', async () => {
      const user = await makeUser();

      const match = await signInWithGoogle(
        googleFacts({ email: user.email.toUpperCase() }),
      );

      assert.equal(match.outcome, 'signed_in');
      assert.equal(match.user.id, user.id);
    });

    it('refuses a suspended account, and links nothing', async () => {
      const user = await makeUser({ status: 'suspended' });

      const match = await signInWithGoogle(googleFacts({ email: user.email }));

      assert.equal(match.outcome, 'refused');
      assert.equal(await identitiesOf(user.id), 0);
    });

    it('lets the admin sign in with Google', async () => {
      const admin = await makeUser({ isAdmin: true });

      const match = await signInWithGoogle(googleFacts({ email: admin.email }));

      assert.equal(match.outcome, 'signed_in');
      assert.equal(match.user.isAdmin, true);
    });

    it('refuses a second Google account for a user who already has one linked', async () => {
      const user = await makeUser();
      await linkIdentity({
        userId: user.id,
        provider: 'google',
        subject: `test-sub-${randomUUID()}`,
      });
      const second = googleFacts({ email: user.email });

      const match = await signInWithGoogle(second);

      assert.equal(match.outcome, 'refused');
      assert.equal(await findIdentity('google', second.subject), null);
    });
  });

  describe('a guardian who has not claimed their invitation', () => {
    it('treats Google as the claim: enabled, verified, linked, signed in', async () => {
      const stub = await makeUser({ status: 'pending', verified: false });
      const { token } = await issueGuardianInvitation(stub.id, prisma);
      const facts = googleFacts({ email: stub.email });
      const before = new Date();

      const match = await signInWithGoogle(facts);

      assert.equal(match.outcome, 'signed_in');
      const after = await prisma.user.findUnique({ where: { id: stub.id } });
      assert.equal(after.status, 'enabled');
      assert.ok(after.emailVerifiedAt >= before, 'D18: the claim stamps verification');
      assert.equal(after.passwordHash, null, 'no password is invented');
      assert.equal((await findIdentity('google', facts.subject)).userId, stub.id);

      // The emailed invitation is dead: 1.7 claims only pending accounts.
      assert.equal(
        await claimGuardianInvitation({ token, password: 'a later password' }),
        null,
      );
    });
  });

  describe('an account someone registered but never verified', () => {
    async function squattedAccount() {
      const victim = await makeUser({
        verified: false,
        password: true,
        fullName: 'Name The Registrant Typed',
        phone: '+2348000000000',
      });
      const stranger = await makeUser();
      await prisma.guardianship.create({
        data: { guardianId: stranger.id, learnerId: victim.id, relationship: 'guardian' },
      });
      const { token } = await issueAuthSession(victim);
      return { victim, stranger, registrantToken: token };
    }

    it('is taken over: linked, verified, signed in', async () => {
      const { victim } = await squattedAccount();
      const facts = googleFacts({ email: victim.email });

      const match = await signInWithGoogle(facts);

      assert.equal(match.outcome, 'signed_in');
      assert.equal(match.user.id, victim.id);
      assert.ok(match.user.emailVerifiedAt, 'verified by Google’s proof');
      assert.equal((await findIdentity('google', facts.subject)).userId, victim.id);
    });

    it('locks the registrant out: password removed, every auth session ended', async () => {
      const { victim, registrantToken } = await squattedAccount();

      await signInWithGoogle(googleFacts({ email: victim.email }));

      const after = await prisma.user.findUnique({ where: { id: victim.id } });
      assert.equal(after.passwordHash, null);
      assert.equal(await authenticate(victim.email, PASSWORD), null);
      assert.equal(await resolveAuthSession(registrantToken), null);
    });

    it('removes the guardian the registrant named, so they cannot observe the owner', async () => {
      const { victim, stranger } = await squattedAccount();

      await signInWithGoogle(googleFacts({ email: victim.email }));

      assert.equal(
        await prisma.guardianship.count({ where: { learnerId: victim.id } }),
        0,
      );
      assert.ok(
        await prisma.user.findUnique({ where: { id: stranger.id } }),
        'the stranger’s own account is theirs and stays',
      );
    });

    it('replaces the name and phone the registrant typed', async () => {
      const { victim } = await squattedAccount();

      await signInWithGoogle(googleFacts({ email: victim.email, name: 'Ada Obi' }));

      const after = await prisma.user.findUnique({ where: { id: victim.id } });
      assert.equal(after.fullName, 'Ada Obi');
      assert.equal(after.phone, null);
    });

    it('leaves the guardians of an account whose owner did verify', async () => {
      const learner = await makeUser();
      const guardian = await makeUser();
      await prisma.guardianship.create({
        data: { guardianId: guardian.id, learnerId: learner.id, relationship: 'mother' },
      });

      await signInWithGoogle(googleFacts({ email: learner.email }));

      assert.equal(
        await prisma.guardianship.count({ where: { learnerId: learner.id } }),
        1,
      );
    });
  });

  describe('someone with no account', () => {
    it('is a new user for 1.18, and nothing is written', async () => {
      const facts = googleFacts();

      const match = await signInWithGoogle(facts);

      assert.deepEqual(match, { outcome: 'new_user' });
      assert.equal(await prisma.user.count({ where: { email: facts.email } }), 0);
      assert.equal(await findIdentity('google', facts.subject), null);
    });
  });

  describe('two taps at once', () => {
    it('links once and signs both in', async () => {
      const user = await makeUser();
      const facts = googleFacts({ email: user.email });

      const results = await Promise.all([
        signInWithGoogle(facts),
        signInWithGoogle(facts),
      ]);

      for (const match of results) {
        assert.equal(match.outcome, 'signed_in');
        assert.equal(match.user.id, user.id);
      }
      assert.equal(await identitiesOf(user.id), 1);
    });

    it('claims a guardian stub once and signs both in', async () => {
      const stub = await makeUser({ status: 'pending', verified: false });
      const facts = googleFacts({ email: stub.email });

      const results = await Promise.all([
        signInWithGoogle(facts),
        signInWithGoogle(facts),
      ]);

      for (const match of results) assert.equal(match.outcome, 'signed_in');
      assert.equal(await identitiesOf(stub.id), 1);
    });
  });
});
