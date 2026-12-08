import { LoginScreen } from './LoginScreen.js';
import { inAppBrowserForRequest } from '../../../lib/requestInAppBrowser.js';

export const metadata = { title: 'Log in' };

// After "Continue with Google", the API sends people back here with
// ?google=failed or ?google=unavailable when it couldn't sign them in (1.16).
// ?google=cancelled — they pressed Cancel on Google's screen — shows nothing.
const GOOGLE_OUTCOMES = new Set(['failed', 'unavailable']);

export default async function LoginPage({ searchParams }) {
  const { google } = await searchParams;
  return (
    <LoginScreen
      inApp={await inAppBrowserForRequest()}
      googleOutcome={GOOGLE_OUTCOMES.has(google) ? google : null}
    />
  );
}
