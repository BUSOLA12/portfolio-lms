import { RegisterScreen } from './RegisterScreen.js';
import { inAppBrowserForRequest } from '../../../lib/requestInAppBrowser.js';

export const metadata = { title: 'Create your account' };

export default async function RegisterPage() {
  return <RegisterScreen inApp={await inAppBrowserForRequest()} />;
}
