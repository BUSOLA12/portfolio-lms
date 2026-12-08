// Test environment guard. Loaded via `--import` before any test file runs, so
// it applies to every suite, present and future.
//
// The hazard this closes: `registerLearner` sends email from step 1.6 onward,
// `.env` carries live Resend credentials, and a suite that simply forgot to
// pin a transport would post real mail to the fake addresses tests invent.
// Pinning it inside each suite only ever protected the suites that remembered.
//
// Two locks. The transport is forced to `console`, which transmits nothing; and
// the API key is replaced with a value that cannot authenticate, so even a
// suite that deliberately selects `resend` fails at Resend's door rather than
// delivering. A test that wants to observe messages injects its own recording
// provider, which neither lock affects.
//
// Both locks overwrite rather than delete, deliberately. Importing Prisma
// re-reads `.env` into `process.env` to find DATABASE_URL, which resurrects
// anything deleted here — but leaves alone anything already set, because that
// loader does not override existing variables. A deleted key came back; an
// overwritten one stays overwritten.

process.env.EMAIL_PROVIDER = 'console';
process.env.EMAIL_API_KEY = 'blocked-by-test-setup';

// The same two locks for Google sign-in (1.16). `.env` holds the real OAuth
// client; a suite must never trade a code with Google using it. These values
// cannot authenticate, and the Google suites intercept Google's hosts besides.
process.env.GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'blocked-by-test-setup';
process.env.GOOGLE_REDIRECT_URI = 'https://api.example.invalid/auth/google/callback';

// Deterministic values for the fields templates and links read, so no suite
// depends on what happens to be in .env.
process.env.EMAIL_FROM = 'Tests <tests@example.invalid>';
process.env.WEB_ORIGIN = 'https://web.example.invalid';

// Prisma's interactive transaction ceiling, raised from its 5000 ms default for
// the same reason the rate limits are raised: the suite runs against the remote
// database over a public TCP proxy, where one round trip can take seconds and a
// multi-write transaction legitimately outlasts a ceiling meant to catch a
// stall. Production sets nothing and keeps the default — see `src/db/client.js`.
process.env.PRISMA_TRANSACTION_TIMEOUT_MS = '20000';

// Rate limits, raised out of the way. Suites register, log in and request
// resets dozens of times from one address, which is exactly the shape the
// limiter exists to refuse. The limiter's own suite lowers these deliberately
// and resets the counters between cases.
process.env.RATE_LIMIT_AUTH_MAX = '100000';
process.env.RATE_LIMIT_LOGIN_MAX = '100000';
process.env.RATE_LIMIT_CLAIM_MAX = '100000';
process.env.RATE_LIMIT_REGISTRATION_MAX = '100000';
process.env.RATE_LIMIT_EMAIL_MAX = '100000';
