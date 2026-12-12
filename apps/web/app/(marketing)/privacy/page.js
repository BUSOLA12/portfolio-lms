// /privacy — the Privacy Policy (step 1.14), from docs/legal/privacy-policy.md.
// Static: the text is read and checked for placeholders when the site builds.

import { LegalDocument } from '../../../components/legal/LegalDocument.js';
import { learningMetadata } from '../../../lib/brands.js';

export const dynamic = 'force-static';

export const metadata = {
  ...learningMetadata,
  title: { absolute: 'Privacy Policy · Greenate Learning' },
  description: 'How Greenate Learning collects, uses and protects your information.',
};

export default function PrivacyPage() {
  return <LegalDocument file="privacy-policy.md" />;
}
