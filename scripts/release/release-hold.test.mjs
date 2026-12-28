/**
 * Tests for the external beta release hold.
 *
 *   node --test scripts/release/release-hold.test.mjs
 *
 * Offline. Every configuration is synthetic and built in memory or in a
 * temporary folder, except the one group that reads the committed repository
 * to pin today's verdict: HOLD.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ISOLATION_MARKER,
  MANUAL_GATES,
  checkEnvFiles,
  checkMarker,
  checkSubmitRoutes,
  evaluateReleaseHold,
  formatReport,
  main,
  markerSetters,
  openChecklistBoxes,
} from './release-hold.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CLEAN_EAS = {
  build: {
    production: { env: {} },
    'beta-external': { extends: 'production', env: { [ISOLATION_MARKER]: '1' } },
    'beta-external-apk': { extends: 'beta-external', env: {} },
  },
  submit: { production: { ios: {} } },
};
const clear = (over = {}) => ({ preflightExit: 0, pairingExit: 0, eas: CLEAN_EAS, appFiles: ['eas.json', '.env.example'], checklist: '- [x] done\n', ...over });
const gateOf = (result, id) => result.gates.find((g) => g.id === id);
const codes = (findings) => findings.map((f) => f.code);
const capture = () => {
  const out = [];
  const err = [];
  return { io: { out: (s) => out.push(s), err: (s) => err.push(s), now: () => Date.parse('2027-01-04T00:00:00Z') }, out, err };
};

test('a fully clear repository clears the checkable gates and still authorizes nothing', () => {
  const result = evaluateReleaseHold(clear());
  assert.equal(result.ok, true);
  assert.equal(result.released, false, 'the script never reports a release');
  assert.ok(result.gates.every((g) => g.status === 'CLEAR'));
  assert.equal(result.manual.length, MANUAL_GATES.length);
  assert.ok(result.manual.every((m) => m.status === 'NOT VERIFIED'));
  assert.match(formatReport(result), /NOT a release authorization/);
});

test('each guard holds the release on any exit other than 0', () => {
  for (const exit of [1, 2, 3, undefined, null, '0']) {
    assert.equal(evaluateReleaseHold(clear({ preflightExit: exit })).ok, false, `preflight ${exit}`);
    assert.equal(evaluateReleaseHold(clear({ pairingExit: exit })).ok, false, `pairing ${exit}`);
  }
  assert.deepEqual(codes(gateOf(evaluateReleaseHold(clear({ preflightExit: 1 })), 'PREFLIGHT').findings), ['PREFLIGHT_BLOCKED']);
  assert.deepEqual(codes(gateOf(evaluateReleaseHold(clear({ pairingExit: 1 })), 'CLERK_PAIRING').findings), ['PAIRING_BLOCKED']);
});

test('an environment file in the app folder holds the release; the example file does not', () => {
  assert.deepEqual(checkEnvFiles(['.env.example', 'eas.json', 'env.ts', '.envrc', 'app.env']), []);
  for (const name of ['.env', '.env.local', '.env.production', '.env.production.local', '.env.beta-external']) {
    assert.deepEqual(codes(checkEnvFiles([name])), ['ENV_FILE_PRESENT'], name);
    assert.equal(evaluateReleaseHold(clear({ appFiles: ['eas.json', name] })).ok, false, name);
  }
});

test('a submit route for the external beta holds the release', () => {
  assert.deepEqual(checkSubmitRoutes({}), []);
  assert.deepEqual(checkSubmitRoutes(CLEAN_EAS), []);
  for (const name of ['beta-external', 'beta-external-apk', 'external', 'Beta-External-ios']) {
    assert.deepEqual(codes(checkSubmitRoutes({ submit: { production: {}, [name]: {} } })), ['EXTERNAL_SUBMIT_ROUTE'], name);
  }
  assert.deepEqual(codes(checkSubmitRoutes({ submit: [] })), ['SUBMIT_MALFORMED']);
  assert.deepEqual(codes(checkSubmitRoutes({ submit: 'beta-external' })), ['SUBMIT_MALFORMED']);
  assert.equal(evaluateReleaseHold(clear({ eas: { ...CLEAN_EAS, submit: { 'beta-external': {} } } })).ok, false);
});

test('the member-isolation marker may be set by the external beta profile only', () => {
  assert.deepEqual(markerSetters(CLEAN_EAS), ['beta-external']);
  assert.deepEqual(checkMarker(CLEAN_EAS), []);
  const withMarker = (profile, section) => {
    const eas = structuredClone(CLEAN_EAS);
    const env = { [ISOLATION_MARKER]: '1' };
    eas.build[profile] = section === 'env' ? { ...eas.build[profile], env } : { ...eas.build[profile], [section]: { env } };
    return eas;
  };
  for (const [profile, section] of [['production', 'env'], ['internal', 'env'], ['beta-external-apk', 'env'], ['production', 'ios'], ['preview', 'android']]) {
    assert.deepEqual(codes(checkMarker(withMarker(profile, section))), ['MARKER_ON_OTHER_PROFILE'], `${profile}.${section}`);
  }
  // A value of any kind counts: the marker being present is the finding.
  const off = structuredClone(CLEAN_EAS);
  off.build.production.env[ISOLATION_MARKER] = '0';
  assert.deepEqual(codes(checkMarker(off)), ['MARKER_ON_OTHER_PROFILE']);
  // Malformed input never throws.
  for (const bad of [null, undefined, 1, 'x', [], { build: null }, { build: { a: null, b: 3 } }]) assert.deepEqual(checkMarker(bad), []);
});

test('an open checklist box holds the release', () => {
  assert.equal(openChecklistBoxes('- [x] a\n  - [x] b\ntext [ ] not a box\n'), 0);
  assert.equal(openChecklistBoxes('- [ ] a\n  - [ ] nested\n- [x] c\n- [ ]  d\n'), 3);
  const result = evaluateReleaseHold(clear({ checklist: '- [ ] one\n- [x] two\n' }));
  assert.equal(result.ok, false);
  assert.match(gateOf(result, 'CHECKLIST').findings[0].detail, /^1 box/);
});

test('the report prints names and codes, never a configuration value', () => {
  const SECRET = 'pk_live_c2VudGluZWwtdmFsdWU';
  const eas = structuredClone(CLEAN_EAS);
  eas.build.production.env = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: SECRET, [ISOLATION_MARKER]: SECRET };
  eas.submit['beta-external'] = { ios: { ascAppId: SECRET } };
  const result = evaluateReleaseHold(clear({ eas, preflightExit: 1 }));
  assert.equal(formatReport(result).includes(SECRET), false);
  assert.equal(JSON.stringify(result).includes(SECRET), false);
});

test('there is no override: an unknown flag stops the run', () => {
  for (const flag of ['--force', '--skip', '--override', '--allow', '--yes']) {
    const c = capture();
    assert.equal(main([flag], c.io), 2, flag);
    assert.equal(c.out.length, 0);
  }
  assert.equal(/--(force|skip|override|allow|no-verify)/.test(readFileSync(join(ROOT, 'scripts/release/release-hold.mjs'), 'utf8')), false);
});

test('a repository that cannot be read is a hold, and says nothing about its contents', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hold-'));
  try {
    const c = capture();
    assert.equal(main(['--root', dir], c.io), 2);
    assert.equal(c.out.length, 0);
    mkdirSync(join(dir, 'artifacts/aforce-os'), { recursive: true });
    mkdirSync(join(dir, 'governance'), { recursive: true });
    writeFileSync(join(dir, 'artifacts/aforce-os/eas.json'), '{ "build": SENTINEL-NOT-JSON');
    writeFileSync(join(dir, 'governance/BETA-RELEASE-CHECKLIST.md'), '- [x] a\n');
    const d = capture();
    assert.equal(main(['--root', dir], d.io), 2);
    assert.equal(d.err.join('\n').includes('SENTINEL'), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a synthetic repository with an env file is held end to end', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hold-'));
  try {
    mkdirSync(join(dir, 'artifacts/aforce-os'), { recursive: true });
    mkdirSync(join(dir, 'governance'), { recursive: true });
    writeFileSync(join(dir, 'artifacts/aforce-os/eas.json'), JSON.stringify(CLEAN_EAS));
    writeFileSync(join(dir, 'artifacts/aforce-os/.env.production'), 'EXPO_PUBLIC_INTERNAL_TESTFLIGHT=1\n');
    writeFileSync(join(dir, 'governance/BETA-RELEASE-CHECKLIST.md'), '- [x] a\n');
    const c = capture();
    assert.equal(main(['--root', dir, '--json'], c.io), 1);
    const result = JSON.parse(c.out[0]);
    assert.equal(gateOf(result, 'ENV_FILES').status, 'HELD');
    assert.equal(c.out[0].includes('INTERNAL_TESTFLIGHT'), false, 'file contents are never read');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── the committed repository ────────────────────────────────────────────────

test('CURRENT STATE: the committed repository is on HOLD', () => {
  const c = capture();
  assert.equal(main(['--json'], c.io), 1);
  const result = JSON.parse(c.out[0]);
  assert.equal(result.ok, false);
  assert.equal(result.released, false);
  // Held by the two guards (development Clerk key, no server evidence) and by
  // the open checklist. Replace this test only together with the founder
  // decision that clears them.
  assert.equal(gateOf(result, 'PREFLIGHT').status, 'HELD');
  assert.equal(gateOf(result, 'CLERK_PAIRING').status, 'HELD');
  assert.equal(gateOf(result, 'CHECKLIST').status, 'HELD');
});

test('CURRENT STATE: no env file, no external submit route, marker on the external profile only', () => {
  const c = capture();
  main(['--json'], c.io);
  const result = JSON.parse(c.out[0]);
  assert.equal(gateOf(result, 'ENV_FILES').status, 'CLEAR');
  assert.equal(gateOf(result, 'SUBMIT_ROUTE').status, 'CLEAR');
  assert.equal(gateOf(result, 'ISOLATION_MARKER').status, 'CLEAR');
  const eas = JSON.parse(readFileSync(join(ROOT, 'artifacts/aforce-os/eas.json'), 'utf8'));
  assert.deepEqual(markerSetters(eas), ['beta-external']);
  assert.deepEqual(Object.keys(eas.submit ?? {}), ['production']);
});

test('the manual gates name every M64 condition and are documented', () => {
  const ids = MANUAL_GATES.map(([id]) => id);
  assert.equal(new Set(ids).size, ids.length);
  const doc = readFileSync(join(ROOT, 'docs/release/SPRINT004-READINESS.md'), 'utf8');
  for (const id of ids) assert.ok(doc.includes(id), `${id} is not in SPRINT004-READINESS.md`);
  for (const id of ['PREFLIGHT', 'CLERK_PAIRING', 'ENV_FILES', 'SUBMIT_ROUTE', 'ISOLATION_MARKER', 'CHECKLIST']) {
    assert.ok(doc.includes(id), `${id} is not in SPRINT004-READINESS.md`);
  }
});
