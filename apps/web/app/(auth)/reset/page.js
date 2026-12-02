import { ResetScreen } from './ResetScreen.js';

export const metadata = { title: 'Reset your password' };

// Two halves on one route: /reset asks for a link, and /reset?token=… — the
// link 1.8 emails — sets the new password.
export default async function ResetPage({ searchParams }) {
  const { token } = await searchParams;
  return <ResetScreen token={typeof token === 'string' ? token : ''} />;
}
