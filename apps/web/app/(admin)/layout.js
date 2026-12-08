// (admin) — the instructor's own surface.
//
// Client-rendered, no SEO, and gated on is_admin. The admin bundle must not
// reach marketing visitors. AdminNav arrives at step 2.7; this is the bare
// shell. It carries the Greenate Learning brand (D24).

import { learningMetadata } from '../../lib/brands.js';

export const metadata = learningMetadata;

export default function AdminLayout({ children }) {
  return <div data-route-group="admin">{children}</div>;
}
