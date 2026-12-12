// Reads the approved legal text from docs/legal/ (step 1.14).
//
// docs/legal/ stays the one copy of the words: the owner edits the Markdown,
// and the next build publishes it. The pages that call this are static, so the
// files are read while the site is built and never by the running server.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

// `next build` runs in apps/web; a build started from the repository root
// would look one level up instead. Either way the folder must exist.
const CANDIDATES = [
  path.resolve(process.cwd(), '../../docs/legal'),
  path.resolve(process.cwd(), 'docs/legal'),
];

function legalFolder() {
  const found = CANDIDATES.find((folder) => existsSync(folder));
  if (!found) throw new Error(`docs/legal not found from ${process.cwd()}`);
  return found;
}

/** @param {'privacy-policy.md' | 'terms.md'} name */
export function readLegalDocument(name) {
  return readFileSync(path.join(legalFolder(), name), 'utf8');
}
