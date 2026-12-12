// /terms — the Terms of Use (step 1.14), from docs/legal/terms.md.
// Static: the text is read and checked for placeholders when the site builds.

import { LegalDocument } from '../../../components/legal/LegalDocument.js';
import { learningMetadata } from '../../../lib/brands.js';

export const dynamic = 'force-static';

export const metadata = {
  ...learningMetadata,
  title: { absolute: 'Terms of Use · Greenate Learning' },
  description: 'The agreement for using Greenate Learning.',
};

export default function TermsPage() {
  return <LegalDocument file="terms.md" />;
}
