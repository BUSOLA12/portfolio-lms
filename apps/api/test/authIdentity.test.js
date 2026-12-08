// Step 1.15 — identity link schema (D25).
//
// Proves the done-when: the migration applies and a user can hold one Google
// identity. The two rules are asserted against the database itself, because
// they are what stop two sign-ins a millisecond apart from both linking, and
// a check in JavaScript cannot.
//
// Each test makes its own users with unique addresses and Google IDs; the
// identity rows go with them on cascade in `after`.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, it } from 'node:test';

import { prisma } from '../src/db/client.js';
import {
  findIdentity,
  linkIdentity,
} from '../src/repositories/authIdentityRepository.js';

const EMAIL_PREFIX = 'step-1-15-authidentity';

const createdUserIds = [];

async function makeUser() {
  const user = await prisma.user.create({
    data: {
      email: `${EMAIL_PREFIX}+${randomUUID()}@example.invalid`,
      fullName: 'Identity Test User',
      status: 'enabled',
    },
  });
  createdUserIds.push(user.id);
  return user;
}

// A stand-in for Google's `sub`: unique per run, so an interrupted run cannot
// leave a row that collides with the next one (the 1.12 fault 4 lesson).
function googleSubject() {
  return `test-sub-${randomUUID()}`;
}

// Prisma's unique-constraint failure, naming the columns of the rule broken.
function uniqueViolationOn(...fields) {
  return (error) => {
    assert.equal(error.code, 'P2002');
    assert.deepEqual([...error.meta.target].sort(), [...fields].sort());
    return true;
  };
}

describe('auth_identities (step 1.15)', () => {
  after(async () => {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  });

  it('links a Google account and finds it again by its ID, with the user', async () => {
    const user = await makeUser();
    const subject = googleSubject();

    const linked = await linkIdentity({ userId: user.id, provider: 'google', subject });
    const found = await findIdentity('google', subject);

    assert.equal(found.id, linked.id);
    assert.equal(found.userId, user.id);
    assert.equal(found.provider, 'google');
    assert.equal(found.subject, subject);
    assert.equal(found.user.email, user.email);
  });

  it('finds nothing for a Google account nobody has linked', async () => {
    assert.equal(await findIdentity('google', googleSubject()), null);
  });

  it('refuses to link one Google account to a second user', async () => {
    const ada = await makeUser();
    const tunde = await makeUser();
    const subject = googleSubject();
    await linkIdentity({ userId: ada.id, provider: 'google', subject });

    await assert.rejects(
      linkIdentity({ userId: tunde.id, provider: 'google', subject }),
      uniqueViolationOn('provider', 'subject'),
    );
    assert.equal((await findIdentity('google', subject)).userId, ada.id);
  });

  it('refuses a second Google account for the same user', async () => {
    const ada = await makeUser();
    const first = googleSubject();
    const second = googleSubject();
    await linkIdentity({ userId: ada.id, provider: 'google', subject: first });

    await assert.rejects(
      linkIdentity({ userId: ada.id, provider: 'google', subject: second }),
      uniqueViolationOn('user_id', 'provider'),
    );
    assert.equal(await findIdentity('google', second), null);
  });

  it('lets exactly one of two simultaneous links win', async () => {
    const ada = await makeUser();
    const tunde = await makeUser();
    const subject = googleSubject();

    const results = await Promise.allSettled([
      linkIdentity({ userId: ada.id, provider: 'google', subject }),
      linkIdentity({ userId: tunde.id, provider: 'google', subject }),
    ]);

    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    const [rejected] = results.filter((r) => r.status === 'rejected');
    assert.equal(rejected.reason.code, 'P2002');
    assert.equal(await prisma.authIdentity.count({ where: { subject } }), 1);
  });

  it('deletes the link when the user is deleted', async () => {
    const user = await makeUser();
    const subject = googleSubject();
    await linkIdentity({ userId: user.id, provider: 'google', subject });

    await prisma.user.delete({ where: { id: user.id } });

    assert.equal(await findIdentity('google', subject), null);
  });

  it('gives each link a UUID v7 id', async () => {
    const user = await makeUser();
    const linked = await linkIdentity({
      userId: user.id,
      provider: 'google',
      subject: googleSubject(),
    });

    assert.match(
      linked.id,
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('runs inside a caller transaction and rolls back with it', async () => {
    const user = await makeUser();
    const subject = googleSubject();

    await assert.rejects(
      prisma.$transaction(async (tx) => {
        await linkIdentity({ userId: user.id, provider: 'google', subject }, tx);
        assert.ok(await findIdentity('google', subject, tx));
        throw new Error('roll back');
      }),
      /roll back/,
    );

    assert.equal(await findIdentity('google', subject), null);
  });
});
