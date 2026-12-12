// One legal page, the Privacy Policy or the Terms (step 1.14): the Greenate
// Learning header, the approved text from docs/legal/, and the site footer.
//
// A server component with no client code, so the page ships no JavaScript of
// its own.

import { readLegalDocument } from '../../lib/legalDocuments.js';
import { renderLegalMarkdown } from '../../lib/legalMarkdown.js';
import { LearningFooter } from '../marketing/LearningFooter.js';
import { LearningHeader } from '../marketing/LearningHeader.js';
import styles from './LegalDocument.module.css';

/** @param {{ file: 'privacy-policy.md' | 'terms.md' }} props */
export function LegalDocument({ file }) {
  const blocks = renderLegalMarkdown(readLegalDocument(file), {
    name: `docs/legal/${file}`,
    tableClass: styles.table,
  });

  return (
    <div className={styles.page}>
      <LearningHeader />
      <main className={styles.main}>
        <article className={styles.document}>{blocks}</article>
      </main>
      <LearningFooter />
    </div>
  );
}
