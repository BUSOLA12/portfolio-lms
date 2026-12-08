import { FinishGoogleScreen } from './FinishGoogleScreen.js';
import { inAppBrowserForRequest } from '../../../../lib/requestInAppBrowser.js';

export const metadata = { title: 'Finish your account' };

// Where the API sends a verified Google user with no account (1.18).
export default async function FinishGooglePage() {
  return <FinishGoogleScreen inApp={await inAppBrowserForRequest()} />;
}
