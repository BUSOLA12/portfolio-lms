// "Continue with Google": who is this person here? (D25, step 1.17)
//
// Takes the four facts the exchange at 1.16 proved — Google's ID for the
// person, their email, whether Google verified it, their name — and decides,
// in D25's order:
//
//   1. Google ID already linked     enabled -> signed in; otherwise refused
//   2. Google email not verified    refused
//   3. a user with this email?
//        none                       new user (finished at 1.18)
//        suspended                  refused
//        pending guardian stub      the claim: enabled, verified, linked
//        enabled and verified       linked
//        enabled, never verified    taken over: linked, verified, and what
//                                   the registrant entered is discarded
//
// The Google ID is checked before the email so that someone who later changes
// the email on their Google account still reaches their own account.
//
// Signing in itself is not done here: a `signed_in` outcome carries the user,
// and the controller issues an ordinary auth session exactly as password login
// does. Rule 5 is untouched.

import { prisma } from '../db/client.js';
import { findIdentity, linkIdentity } from '../repositories/authIdentityRepository.js';
import { publicUser } from './authService.js';
import { revokeAllAuthSessionsForUser } from './authSessionService.js';

const GOOGLE = 'google';

const signedIn = (user) => ({ outcome: 'signed_in', user: publicUser(user) });

// `reason` is for the server log. The person sees one message for every
// refusal, as a wrong password does, so the page never tells a stranger
// whether an address has an account or is suspended.
const refused = (reason) => ({ outcome: 'refused', reason });

/**
 * Matches a verified Google sign-in to an account, writing whatever the match
 * requires. Returns { outcome: 'signed_in', user }, { outcome: 'refused',
 * reason } or { outcome: 'new_user' }.
 */
export async function signInWithGoogle(facts, { now = new Date() } = {}) {
  // 1. Already linked. Matched on Google's ID, never on the email.
  const linked = await findIdentity(GOOGLE, facts.subject);
  if (linked) {
    return linked.user.status === 'enabled'
      ? signedIn(linked.user)
      : refused(`linked account is ${linked.user.status}`);
  }

  // 2. Only an address Google itself has verified is proof of anything.
  if (!facts.emailVerified || !facts.email) {
    return refused('Google email not verified');
  }

  // Registration stores addresses trimmed and lowercased; compare the same way.
  const email = facts.email.trim().toLowerCase();

  try {
    return await prisma.$transaction((tx) => matchByEmail(tx, email, facts, now));
  } catch (error) {
    if (error.code !== 'P2002') throw error;

    // A link was refused by one of 1.15's two rules, and the whole transaction
    // rolled back with it. Either a second tap won the race to link this same
    // Google account — then sign in, as the winner did — or this user already
    // has a different Google account linked, which is refused until there is
    // a way to unlink one.
    const winner = await findIdentity(GOOGLE, facts.subject);
    if (winner?.user.status === 'enabled') return signedIn(winner.user);
    return refused('user already has another Google account linked');
  }
}

// 3. Everything after the link check, in one transaction: each branch that
// writes does two or three things that must all happen or none. Half a
// takeover — linked, but the registrant's password still working — would be
// worse than not starting.
async function matchByEmail(tx, email, facts, now) {
  const user = await tx.user.findUnique({ where: { email } });

  if (!user) return { outcome: 'new_user' };

  if (user.status === 'suspended') return refused('account suspended');

  const link = () =>
    linkIdentity({ userId: user.id, provider: GOOGLE, subject: facts.subject }, tx);

  // A guardian stub nobody has claimed (D5). Proving the address through
  // Google is the claim: the same activation and D18's verification stamp as
  // 1.7, without a password. The emailed invitation then stops working, since
  // 1.7 claims only `pending` accounts.
  if (user.status === 'pending') {
    await link();
    return signedIn(
      await tx.user.update({
        where: { id: user.id },
        data: { status: 'enabled', emailVerifiedAt: now },
      }),
    );
  }

  // An account whose owner has already proven the address.
  if (user.emailVerifiedAt) {
    await link();
    return signedIn(user);
  }

  // Enabled but never verified: whoever registered it never proved they own
  // the address, and Google has just proven that this person does. Anything
  // the registrant entered is untrusted, so it goes:
  //
  //   - the password, and every auth session — the registrant is locked out;
  //   - the guardianships over this account — a registrant could have named
  //     themselves guardian, claimed that invitation at their own address,
  //     and would otherwise go on observing the real owner (rule 6);
  //   - the name and phone they typed, replaced by Google's name.
  //
  // A real guardian can be invited again. `emailVerifiedAt` is stamped now,
  // because Google's verified address is the proof verification asserts.
  await link();
  await tx.guardianship.deleteMany({ where: { learnerId: user.id } });
  await revokeAllAuthSessionsForUser(user.id, tx);
  return signedIn(
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash: null,
        emailVerifiedAt: now,
        fullName: facts.name?.trim() || user.fullName,
        phone: null,
      },
    }),
  );
}
