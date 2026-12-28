import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const src = readFileSync(new URL('../../.github/workflows/nexus.yml', import.meta.url), 'utf8');
const code = src.split('\n').filter(l => !l.trim().startsWith('#')).join('\n');

test('the NEXUS workflow is read-only and unprivileged', () => {
  assert.match(code, /^on:\n {2}pull_request:\n {2}push:\n {4}branches: \[main\]\n/m);
  assert.match(code, /^permissions:\n {2}contents: read\n\n/m);
  assert.equal(code.match(/permissions:/g).length, 1);
  assert.doesNotMatch(code, /pull_request_target|workflow_run|workflow_dispatch|issue_comment|schedule:|repository_dispatch/);
  assert.doesNotMatch(code, /secrets\.|write|id-token|GITHUB_TOKEN|github\.token|\benv:/i);
  assert.match(code, /uses: actions\/checkout@v\d+\n {8}with:\n {10}persist-credentials: false\n/);
  assert.match(code, /uses: pnpm\/setup@v1\n {8}with:\n {10}runtime: node@24\n {10}cache: false\n {10}install: false\n/);
});

test('the NEXUS workflow runs every NEXUS test and nothing else', () => {
  const runs = code.split('\n').filter(l => /^\s+run:/.test(l)).map(l => l.trim());
  // The only install is the frozen, script-free one that supplies the pinned verifier.
  assert.deepEqual(runs, ['run: pnpm install --frozen-lockfile --ignore-scripts --filter @workspace/scripts',
    'run: node --test "scripts/nexus/*.test.mjs"', 'run: node scripts/nexus/capture-revision.mjs']);
  assert.doesNotMatch(code, /(?<!p)npm |npx|pnpm dlx|pnpm add|curl|wget|attest|cosign/);
  const uses = code.split('\n').filter(l => /uses:/.test(l)).map(l => l.trim().replace(/^- /, ''));
  assert.deepEqual(uses, ['uses: actions/checkout@v7', 'uses: pnpm/setup@v1']);
  const tests = readdirSync(new URL('.', import.meta.url)).filter(n => n.endsWith('.test.mjs'));
  assert.ok(tests.length >= 5);
});
