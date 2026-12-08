// Server-only: the in-app browser check for the page being rendered.
//
// Kept apart from lib/inAppBrowser.js, which is pure and could be imported
// anywhere, because `next/headers` belongs only to server components. Reading
// the request's headers makes the calling page render per request, which the
// auth pages already do for their tokens and query values.

import { headers } from 'next/headers';

import { detectInAppBrowser } from './inAppBrowser.js';

export async function inAppBrowserForRequest() {
  return detectInAppBrowser((await headers()).get('user-agent'));
}
