/**
 * CR-1 §3.3b inventory lock (DR-018 D-06 — the same-PR docs rule).
 *
 * The claims-review package promises the reviewer EVERY member-facing
 * `concierge.*` string. Nothing enforced that, and the October restyle
 * (#1092) shipped 13 keys the package never listed. This lock makes the
 * promise mechanical: a Concierge key added, removed or reworded in
 * `locales/en.json` without the matching row in
 * `governance/reviews/CR-1-CLAIMS-REVIEW-PACKAGE.md` fails here.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const AOS = join(__dirname, '..', '..', '..');
const REPO = join(AOS, '..', '..');

const EN = JSON.parse(readFileSync(join(AOS, 'locales', 'en.json'), 'utf8')) as { concierge: Record<string, unknown> };
const PACKAGE = readFileSync(join(REPO, 'governance', 'reviews', 'CR-1-CLAIMS-REVIEW-PACKAGE.md'), 'utf8');

function flatten(node: Record<string, unknown>, prefix: string, out: Map<string, string>): Map<string, string> {
  for (const [key, value] of Object.entries(node)) {
    if (value !== null && typeof value === 'object') flatten(value as Record<string, unknown>, `${prefix}${key}.`, out);
    else out.set(`${prefix}${key}`, String(value));
  }
  return out;
}

/** The §3.3b section only — from its heading to the next `###`. */
function section(): string {
  const start = PACKAGE.indexOf('### 3.3b');
  expect(start, 'CR-1 package must keep its §3.3b Concierge section').toBeGreaterThan(-1);
  const next = PACKAGE.indexOf('\n### ', start + 1);
  return PACKAGE.slice(start, next === -1 ? undefined : next);
}

const ROW = /^\| `(concierge\.[^`]+)` \| [^|]+ \| (.*) \|$/;

/** Every table line that starts a Concierge row, parsed or not. */
function rowLines(): string[] {
  return section()
    .split('\n')
    .filter((line) => line.startsWith('| `concierge.'));
}

function inventoryRows(): Map<string, string> {
  const rows = new Map<string, string>();
  for (const line of rowLines()) {
    const m = ROW.exec(line);
    if (m) rows.set(m[1], m[2].trim());
  }
  return rows;
}

describe('CR-1 §3.3b lists every member-facing concierge.* string', () => {
  const keys = flatten(EN.concierge, 'concierge.', new Map());
  const rows = inventoryRows();

  it('reads a real inventory (guards the parser, not the content)', () => {
    expect(keys.size).toBeGreaterThan(100);
    expect(rows.size).toBeGreaterThan(100);
  });

  it('every table row parses, and no key is listed twice', () => {
    // A row the parser skipped (trailing space, CRLF, a pipe in the copy) or a
    // duplicate would otherwise surface as a misleading "missing key" failure.
    const lines = rowLines();
    const unparsed = lines.filter((line) => !ROW.test(line));
    expect(unparsed, 'these rows do not match `| `key` | Surface | Copy |`').toEqual([]);
    expect(lines.length, 'a key appears in more than one row').toBe(rows.size);
  });

  it('every concierge.* key in en.json has an inventory row', () => {
    const missing = [...keys.keys()].filter((k) => !rows.has(k));
    expect(missing, 'add these rows to CR-1 §3.3b in the same PR (DR-018 D-06)').toEqual([]);
  });

  it('no inventory row outlives its key', () => {
    const stale = [...rows.keys()].filter((k) => !keys.has(k));
    expect(stale, 'remove these rows from CR-1 §3.3b').toEqual([]);
  });

  it('each row quotes the copy the member actually sees', () => {
    const drift = [...rows].filter(([k, copy]) => keys.has(k) && keys.get(k)!.trim() !== copy).map(([k]) => k);
    expect(drift, 'the reviewer must read the shipped wording').toEqual([]);
  });

  it('the stated key count is the real one', () => {
    const stated = /every `concierge\.\*` key in `artifacts\/aforce-os\/locales\/en\.json` \((\d+) keys;/.exec(section());
    expect(stated, 'the §3.3b count sentence must stay').not.toBeNull();
    expect(Number(stated![1])).toBe(keys.size);
  });
});
