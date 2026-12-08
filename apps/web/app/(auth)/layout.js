// (auth) — registration, login, and the three pages the emails link to:
// /verify, /claim and /reset (paths fixed at step 1.6).
//
// Its own route group rather than (app), because (app) is the signed-in
// surface and nobody here is signed in yet. Keeping the two apart also keeps
// the dashboard's code out of the bundle a learner downloads to log in.
//
// Never indexed: three of these pages carry single-use tokens in their URLs.

import { learningMetadata } from '../../lib/brands.js';
import { QueryProvider } from '../../lib/queryClient.js';

export const metadata = {
  ...learningMetadata,
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }) {
  return (
    <div data-route-group="auth">
      <QueryProvider>{children}</QueryProvider>
    </div>
  );
}
