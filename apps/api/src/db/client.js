// Single PrismaClient for the API process.
//
// One instance is shared across the whole process. A client per request would
// open a fresh connection pool every time and exhaust Postgres. In development
// the instance is parked on globalThis so `node --watch` reloads reuse it
// rather than leaking a pool on every restart.

import { PrismaClient } from '../../prisma/generated/index.js';

const globalForPrisma = globalThis;

// Prisma gives an interactive transaction 5000 ms to finish. That default is
// right for production, where the API and the database sit on the same Railway
// private network and a transaction taking five seconds means something is
// genuinely wrong — raising it there would hide the fault rather than fix it.
//
// It is wrong for the test suite, which reaches the same database over a public
// TCP proxy where one round trip can take seconds, so a legitimate multi-write
// transaction — registration writing a learner, a guardian stub, a guardianship
// and a token — overruns a ceiling meant to catch stalls. `test/setup.js` is
// the only caller that sets this; unset, the client keeps Prisma's own default.
function clientOptions() {
  const timeout = Number(process.env.PRISMA_TRANSACTION_TIMEOUT_MS);
  if (!Number.isFinite(timeout) || timeout <= 0) return undefined;
  return { transactionOptions: { timeout } };
}

export const prisma = globalForPrisma.__prismaClient ?? new PrismaClient(clientOptions());

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__prismaClient = prisma;
}
