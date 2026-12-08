// Is this page open inside another app's built-in browser? (D25, step 1.19)
//
// Google refuses its sign-in inside embedded browsers, answering with
// "disallowed_useragent". Learners mostly open links from WhatsApp, so the
// auth screens swap "Continue with Google" for a way out to the real browser
// when this says so.
//
// Read from the User-Agent on the server, so the right version renders first
// time with no flicker. It is a heuristic, and errs towards showing the Google
// button: an in-app browser it misses still fails at Google, while one it
// wrongly flags would only lose a button that email and password replace.
// Apps that open links in Chrome Custom Tabs or Safari View Controller report
// themselves as Chrome or Safari, which Google allows, and are left alone.

const EMBEDDED = [
  /WhatsApp/i,
  /Instagram/i,
  /FBAN|FBAV|FB_IAB|FB4A/, // Facebook and Messenger
  /\bLine\//, // LINE
  /; wv\)/, // any Android WebView: TikTok, Telegram's in-app view, and others
];

/**
 * 'android' | 'ios' | 'other' when the page is inside an app's own browser,
 * otherwise null.
 */
export function detectInAppBrowser(userAgent) {
  if (!userAgent || !EMBEDDED.some((pattern) => pattern.test(userAgent))) return null;
  if (/Android/i.test(userAgent)) return 'android';
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios';
  return 'other';
}
