import { VerifyScreen } from './VerifyScreen.js';

export const metadata = { title: 'Verify your email' };

// The token arrives in the link 1.6 emails: /verify?token=…
export default async function VerifyPage({ searchParams }) {
  const { token } = await searchParams;
  return <VerifyScreen token={typeof token === 'string' ? token : ''} />;
}
