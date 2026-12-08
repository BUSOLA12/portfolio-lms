// Data access for `auth_identities`. Prisma calls only.
//
// A row says "this provider's account belongs to this user" (D25). Every
// function takes an optional `client` so it can run inside a transaction:
// linking Google and activating a guardian stub must commit together (1.17).
//
// No policy lives here. Whether a found user may sign in (suspended? Google
// email unverified?) is the service's question, as with one-time tokens.

import { prisma } from '../db/client.js';

/**
 * "Who is Google user 1098234?" Returns the identity with its user, or null.
 *
 * A single-row lookup: the unique index on (provider, subject) guarantees at
 * most one answer. The user is included because the very next question the
 * service asks is about them: is this account suspended?
 */
export function findIdentity(provider, subject, client = prisma) {
  return client.authIdentity.findUnique({
    where: { provider_subject: { provider, subject } },
    include: { user: true },
  });
}

/**
 * Records that this provider account belongs to this user.
 *
 * Deliberately a plain insert, not "check, then insert". If the link already
 * exists, or the user already has an account linked for this provider, the
 * database refuses it with Prisma error P2002 and the caller decides what that
 * means. A check here first would be the race the unique indexes exist to
 * close: two sign-ins a millisecond apart would both see "not linked".
 */
export function linkIdentity({ userId, provider, subject }, client = prisma) {
  return client.authIdentity.create({
    data: { userId, provider, subject },
  });
}
