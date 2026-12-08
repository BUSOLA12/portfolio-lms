// The browser's client for the Express API.
//
// Every call carries credentials, because the auth session lives in an httpOnly
// cookie the page cannot read — the browser has to be told to send it. The API
// names this origin in WEB_ORIGIN (step 1.12); without that, the browser would
// drop both the cookie and the response.
//
// Failures become one error type with the fields a form binds to, so no screen
// parses an error envelope by hand.

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor({ status, message, fields = {}, retryAfter }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
    this.retryAfter = retryAfter;
  }
}

export async function apiRequest(path, { method = 'GET', body } = {}) {
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    // Status 0: the request never got an answer. On metered mobile data this
    // is a dropped connection far more often than a server fault.
    throw new ApiError({
      status: 0,
      message: 'We couldn’t reach the server. Check your connection and try again.',
    });
  }

  if (response.status === 204) return null;

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const error = data?.error ?? {};
    // 1.9 repeats retryAfter in the body for exactly this reader; the header is
    // the fallback, exposed cross-origin since 1.12.
    const retryAfter =
      error.retryAfter ?? (Number(response.headers.get('Retry-After')) || undefined);

    throw new ApiError({
      status: response.status,
      message: error.message ?? 'Something went wrong. Try again.',
      fields: error.fields ?? {},
      retryAfter,
    });
  }

  return data;
}

const post = (path) => (body) => apiRequest(path, { method: 'POST', body });

export const authApi = {
  register: post('/auth/register'),
  login: post('/auth/login'),
  logout: post('/auth/logout'),
  verifyEmail: post('/auth/verify'),
  claim: post('/auth/claim'),
  resendInvitation: post('/auth/invitation/resend'),
  requestPasswordReset: post('/auth/password-reset'),
  completePasswordReset: post('/auth/password-reset/complete'),
  me: () => apiRequest('/auth/me'),
  // Google sign-up in progress (1.18): the address and Google's name, then the
  // "Finish your account" form.
  pendingGoogleSignUp: () => apiRequest('/auth/google/sign-up'),
  completeGoogleSignUp: post('/auth/google/sign-up'),
};

/**
 * Where "Continue with Google" goes. A page navigation, not a fetch: the API
 * redirects to Google and Google redirects back to the API (1.16), so the
 * browser itself has to travel.
 */
export const googleSignInUrl = `${API_URL}/auth/google`;

/** Whole minutes left on a rate limit, never fewer than one. */
export function minutesUntilRetry(error) {
  return Math.max(1, Math.ceil((error?.retryAfter ?? 60) / 60));
}
