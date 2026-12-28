import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('API entrypoint has no plaintext retirement bootstrap or direct retirement call', () => {
  const src = readFileSync(new URL('../../artifacts/api-server/src/index.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /providerTokenPlaintextClearBootstrap|maybeStartProviderTokenPlaintextClear|retireProviderTokenPlaintext|PROVIDER_TOKEN_PLAINTEXT_CLEAR_INTERVAL_MS/);
  assert.match(src, /maybeStartWhoopTokenBackfill\s*\(/);
});
test('Replit post-merge hook only installs locked dependencies', () => {
  const src = readFileSync(new URL('../post-merge.sh', import.meta.url),'utf8');
  assert.deepEqual(src.split('\n').filter(x=>x && !x.startsWith('#')),['set -e','pnpm install --frozen-lockfile']);
});
test('proposed Vercel template disables all Git branches', () => {
  const template = new URL('./vercel.disabled.example.json',import.meta.url);
  assert.equal(JSON.parse(readFileSync(template)).git.deploymentEnabled,false);
});
