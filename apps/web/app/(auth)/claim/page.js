import { ClaimScreen } from './ClaimScreen.js';
import { inAppBrowserForRequest } from '../../../lib/requestInAppBrowser.js';

export const metadata = { title: 'Accept your invitation' };

// The token arrives in the invitation link 1.6 emails: /claim?token=…
export default async function ClaimPage({ searchParams }) {
  const { token } = await searchParams;
  return (
    <ClaimScreen
      token={typeof token === 'string' ? token : ''}
      inApp={await inAppBrowserForRequest()}
    />
  );
}
