import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../../', import.meta.url);
const draft = readFileSync(new URL('docs/NEXUS-008-pilot.yml.disabled', root), 'utf8');
const hash = value => createHash('sha256').update(value).digest('hex');

test('pilot stays outside the three active workflows with a literal false job condition', () => {
  assert.deepEqual(readdirSync(new URL('.github/workflows/', root)).sort(),
    ['ci.yml', 'integration.yml', 'nexus.yml']);
  assert.ok(draft.includes('if: >-\n      ${{ false &&'));
  assert.match(draft, /deployment: false/);
  assert.doesNotMatch(draft, /\|\||secrets\.|pull_request|workflow_call/);
});

test('draft pins only the two reviewed source snapshots and the fixture digest', () => {
  assert.deepEqual([...draft.matchAll(/uses: (.+)/g)].map(m => m[1]), [
    'actions/checkout@f548e57e544e1ff5a4c46bf1e1b8685f8e4a348a',
    'actions/attest@8328c6e79c9e5a3aad215ba0398509307198c365',
  ]);
  const digest = hash(readFileSync(new URL('scripts/nexus/evidence/artifact.fixture.txt', root)));
  assert.equal(draft.split(digest).length, 3);
  assert.ok(draft.includes('subject-digest: sha256:' + digest));
});

test('no unreviewed edit to trigger, guards, steps or proposed permissions', () => {
  // Review the full diff before changing this fingerprint. It does not authorize activation.
  assert.equal(hash(draft), '419e01ced7d3d2792d3fc0d64386b9fd94385977eb67de3794499ca58e6910a2');
});
