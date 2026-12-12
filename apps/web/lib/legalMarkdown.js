// Renders the legal text in docs/legal/ (step 1.14) as React elements.
//
// The drafts use a small, fixed part of Markdown: headings, paragraphs, bullet
// lists, one table, bold, links and the hard line break (a line ending in a
// backslash). This reads exactly that and nothing more, so the pages need no
// Markdown package and never set raw HTML: every word becomes a text node.
//
// It also guards the text. A [SQUARE BRACKET] left in a draft marks something
// only the owner can decide, so any bracket outside a link fails the build, and
// an unfinished policy can't reach production.

import Link from 'next/link';

const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;

/** Throws if the text still holds a placeholder. */
export function assertNoPlaceholders(source, name) {
  const lines = source.split('\n');
  lines.forEach((line, index) => {
    const leftover = line.replace(LINK, '');
    const match = leftover.match(/\[[^\]]*\]?|\]/);
    if (match) {
      throw new Error(
        `${name}, line ${index + 1}: unfilled placeholder "${match[0]}". ` +
          'Fill it in before this page can be built.',
      );
    }
  });
}

/** Typographic quotes for running text: don't → don’t, "we" → “we”. */
function typeset(text) {
  return text.replace(/"([^"]*)"/g, '“$1”').replace(/'/g, '’');
}

function renderLink(label, href, key) {
  // Internal pages go through the router; mail and anything else is a plain link.
  if (href.startsWith('/')) {
    return (
      <Link key={key} href={href}>
        {typeset(label)}
      </Link>
    );
  }
  return (
    <a key={key} href={href}>
      {label}
    </a>
  );
}

/** Bold and links inside one run of text. */
function renderInline(text, keyPrefix) {
  const out = [];
  const pattern = /\*\*([^*]+)\*\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let match;
  let n = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) out.push(typeset(text.slice(last, match.index)));
    const key = `${keyPrefix}-${n++}`;
    if (match[1] !== undefined) {
      out.push(<strong key={key}>{renderInline(match[1], key)}</strong>);
    } else {
      out.push(renderLink(match[2], match[3], key));
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) out.push(typeset(text.slice(last)));
  return out;
}

/** A paragraph's lines, honouring the backslash hard break. */
function renderLines(lines, key) {
  const out = [];
  lines.forEach((line, index) => {
    const hardBreak = line.endsWith('\\');
    const text = hardBreak ? line.slice(0, -1) : line;
    out.push(...renderInline(text, `${key}-${index}`));
    if (index < lines.length - 1) {
      out.push(hardBreak ? <br key={`${key}-br-${index}`} /> : ' ');
    }
  });
  return out;
}

function splitRow(row) {
  return row
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());
}

function renderTable(rows, key, tableClass) {
  const [head, , ...body] = rows.map(splitRow);
  return (
    <div key={key} className={tableClass}>
      <table>
        <thead>
          <tr>
            {head.map((cell, i) => (
              <th key={i} scope="col">
                {renderInline(cell, `${key}-h${i}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, r) => (
            <tr key={r}>
              {row.map((cell, i) => (
                <td key={i}>{renderInline(cell, `${key}-${r}-${i}`)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * @param {string} source    the Markdown file's text
 * @param {object} options
 * @param {string} options.name        the file's name, for the guard's message
 * @param {string} [options.tableClass] class for the scrolling box around a table
 * @returns {JSX.Element[]}
 */
export function renderLegalMarkdown(source, { name, tableClass }) {
  const text = source.replace(/<!--[\s\S]*?-->/g, '').replace(/\r\n?/g, '\n');
  assertNoPlaceholders(text, name);

  const blocks = [];
  let paragraph = [];
  let list = null;
  let table = null;

  function flush() {
    const key = `b${blocks.length}`;
    if (paragraph.length) blocks.push(<p key={key}>{renderLines(paragraph, key)}</p>);
    if (list) {
      blocks.push(
        <ul key={key}>
          {list.map((item, i) => (
            <li key={i}>{renderLines(item, `${key}-${i}`)}</li>
          ))}
        </ul>,
      );
    }
    if (table) blocks.push(renderTable(table, key, tableClass));
    paragraph = [];
    list = null;
    table = null;
  }

  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    const heading = line.match(/^(#{1,3}) (.+)$/);

    if (!line.trim()) {
      flush();
    } else if (heading) {
      flush();
      const Tag = `h${heading[1].length}`;
      blocks.push(
        <Tag key={`b${blocks.length}`}>
          {renderInline(heading[2], `h${blocks.length}`)}
        </Tag>,
      );
    } else if (line.startsWith('|')) {
      if (!table) flush();
      table = table ?? [];
      table.push(line);
    } else if (line.startsWith('- ')) {
      if (!list) flush();
      list = list ?? [];
      list.push([line.slice(2)]);
    } else if (list && /^\s+\S/.test(line)) {
      list[list.length - 1].push(line.trim());
    } else {
      if (list || table) flush();
      paragraph.push(line.trim());
    }
  }
  flush();

  return blocks;
}
