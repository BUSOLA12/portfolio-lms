// (app) — the authenticated learner and guardian surface.
//
// Everything here sits behind an auth session and is client-rendered against
// the Express API. The TanStack Query provider and the auth context arrive at
// step 1.11; this is the bare shell. It carries the Greenate Learning brand (D24).

import { learningMetadata } from '../../lib/brands.js';

export const metadata = learningMetadata;

export default function AppLayout({ children }) {
  return <div data-route-group="app">{children}</div>;
}
