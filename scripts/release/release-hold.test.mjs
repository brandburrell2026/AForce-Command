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
  SUBMIT_NOTE,
  checkChecklist,
  checkDescendants,
  checkEnvFiles,
  checkMarker,
  checkSubmitRoutes,
  checklistBoxes,
  evaluateReleaseHold,
  formatReport,
  main,
  markerSetters,
  openChecklistBoxes,
  otherSubmitProfiles,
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

test('H1: a clear submit gate never says submission is impossible', () => {
  const result = evaluateReleaseHold(clear());
  const g = gateOf(result, 'SUBMIT_ROUTE');
  assert.equal(g.status, 'CLEAR');
  assert.ok(g.note.startsWith(SUBMIT_NOTE));
  assert.match(g.note, /does not mean store submission is impossible/);
  assert.match(g.note, / 1 other submit profile\(s\) are defined\.$/);
  assert.doesNotMatch(g.title, /No store submission route/);
  const report = formatReport(result);
  assert.ok(report.includes(SUBMIT_NOTE), 'the text report carries the limit');
  assert.doesNotMatch(report, /No store submission route/);
  // The limit is printed when the gate is held and when there is no submit section.
  const held = evaluateReleaseHold(clear({ eas: { ...CLEAN_EAS, submit: { 'beta-external': {}, production: {}, staging: {} } } }));
  assert.equal(gateOf(held, 'SUBMIT_ROUTE').status, 'HELD');
  assert.match(gateOf(held, 'SUBMIT_ROUTE').note, / 2 other submit profile/);
  assert.match(gateOf(evaluateReleaseHold(clear({ eas: { build: CLEAN_EAS.build } })), 'SUBMIT_ROUTE').note, / 0 other submit profile/);
  assert.equal(otherSubmitProfiles({ submit: { production: {}, 'beta-external': {}, External: {} } }), 1);
  for (const bad of [null, undefined, 1, [], { submit: [] }, { submit: 'x' }]) assert.equal(otherSubmitProfiles(bad), 0);
  // No finding or note anywhere claims a route is absent.
  assert.doesNotMatch(JSON.stringify(result), /no (store )?submission route|cannot be submitted|submission is not possible/i);
});

test('H2: an unaudited profile that inherits from the external beta holds the release', () => {
  const withBuild = (extra) => ({ ...CLEAN_EAS, build: { ...CLEAN_EAS.build, ...extra } });
  assert.deepEqual(checkDescendants(CLEAN_EAS), []);
  // Unrelated inheritance, and a parent that is not defined, are not descendants.
  assert.deepEqual(checkDescendants(withBuild({ internal: { extends: 'production' }, social: { extends: 'internal' }, orphan: { extends: 'nowhere' } })), []);
  // Direct children of either audited profile.
  for (const parent of ['beta-external', 'beta-external-apk']) {
    const found = checkDescendants(withBuild({ shadow: { extends: parent } }));
    assert.deepEqual(codes(found), ['UNAUDITED_EXTERNAL_DESCENDANT'], parent);
    assert.equal(found[0].field, 'build.shadow.extends');
  }
  // Chained: every link below the external beta is reported, however deep.
  const chained = checkDescendants(withBuild({ a: { extends: 'beta-external-apk' }, b: { extends: 'a' }, c: { extends: 'b', env: {} }, d: { extends: 'c' } }));
  assert.deepEqual(chained.map((f) => `${f.code}:${f.field}`), ['a', 'b', 'c', 'd'].map((n) => `UNAUDITED_EXTERNAL_DESCENDANT:build.${n}.extends`));
  // The external beta named as a parent counts even when it is not defined.
  assert.deepEqual(codes(checkDescendants({ build: { shadow: { extends: 'beta-external' } } })), ['UNAUDITED_EXTERNAL_DESCENDANT']);
  // Cycles fail closed: a self-loop, a two-profile loop, and a chain that runs into a loop.
  assert.deepEqual(codes(checkDescendants(withBuild({ loop: { extends: 'loop' } }))), ['EXTENDS_UNRESOLVED']);
  assert.deepEqual(codes(checkDescendants(withBuild({ p: { extends: 'q' }, q: { extends: 'p' } }))), ['EXTENDS_UNRESOLVED', 'EXTENDS_UNRESOLVED']);
  assert.deepEqual(codes(checkDescendants(withBuild({ p: { extends: 'q' }, q: { extends: 'p' }, tail: { extends: 'q' } }))), ['EXTENDS_UNRESOLVED', 'EXTENDS_UNRESOLVED', 'EXTENDS_UNRESOLVED']);
  // A loop that passes through the external beta is a descendant, not merely unresolved.
  const through = { build: { 'beta-external': { extends: 'x', env: { [ISOLATION_MARKER]: '1' } }, x: { extends: 'beta-external' } } };
  assert.deepEqual(codes(checkDescendants(through)), ['UNAUDITED_EXTERNAL_DESCENDANT']);
  // A malformed extends anywhere in the chain fails closed.
  for (const bad of [null, 3, '', '  ', ['beta-external'], { name: 'beta-external' }, true]) {
    assert.deepEqual(codes(checkDescendants(withBuild({ odd: { extends: bad } }))), ['EXTENDS_UNRESOLVED'], JSON.stringify(bad));
    assert.deepEqual(codes(checkDescendants(withBuild({ mid: { extends: bad }, leaf: { extends: 'mid' } }))), ['EXTENDS_UNRESOLVED', 'EXTENDS_UNRESOLVED']);
  }
  assert.deepEqual(codes(checkDescendants(withBuild({ leaf: { extends: 'hole' }, hole: null }))), ['EXTENDS_UNRESOLVED']);
  // `extends` inherited from Object.prototype is not read.
  assert.deepEqual(checkDescendants({ build: { plain: Object.create({ extends: 'beta-external' }) } }), []);
  // The gate holds, end to end, and the audited profiles themselves are never reported.
  for (const extra of [{ shadow: { extends: 'beta-external' } }, { a: { extends: 'beta-external-apk' }, b: { extends: 'a' } }, { loop: { extends: 'loop' } }]) {
    const result = evaluateReleaseHold(clear({ eas: withBuild(extra) }));
    assert.equal(result.ok, false);
    assert.equal(gateOf(result, 'ISOLATION_MARKER').status, 'HELD');
    assert.ok(gateOf(result, 'ISOLATION_MARKER').findings.every((f) => !/build\.beta-external(-apk)?\./.test(f.field)));
  }
  // A descendant that also sets the marker reports both.
  assert.deepEqual(
    codes(checkMarker(withBuild({ shadow: { extends: 'beta-external', env: { [ISOLATION_MARKER]: '1' } } }))),
    ['MARKER_ON_OTHER_PROFILE', 'UNAUDITED_EXTERNAL_DESCENDANT'],
  );
  for (const bad of [null, undefined, 1, 'x', [], { build: null }, { build: { a: null, b: 3 } }]) assert.deepEqual(checkDescendants(bad), []);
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

test('H3: open boxes are recognized under any bullet, number or quote', () => {
  const OPEN = [
    '- [ ] dash', '* [ ] star', '+ [ ] plus', '\u2022 [ ] dot', '1. [ ] numbered', '12) [ ] paren', '  3. [ ] nested number',
    '> - [ ] quoted', '>- [ ] tight quote', '> > * [ ] double quote', '  > 2. [ ] indented quote', '\t- [ ] tab indent',
    '- [] empty', '- [  ] two spaces', '- [\t] tab', '-   [ ] wide gap', '1. - [ ] number then bullet', '- 1. [ ] bullet then number',
    '- [?] unknown mark', '- [-] dash mark', '- [~] tilde mark', '- [o] letter mark', '- [ ]', '- [ ]no space after',
  ];
  for (const line of OPEN) {
    assert.deepEqual(checklistBoxes(line), { open: 1, ticked: 0 }, JSON.stringify(line));
    assert.deepEqual(codes(checkChecklist(`- [x] done\n${line}\n`)), ['CHECKLIST_OPEN'], JSON.stringify(line));
    assert.equal(evaluateReleaseHold(clear({ checklist: `- [x] done\n${line}\n` })).ok, false, JSON.stringify(line));
  }
  const TICKED = ['- [x] a', '* [X] b', '+ [x] c', '1. [x] d', '2) [X] e', '> - [x] f', '> > 1. [x] g'];
  for (const line of TICKED) assert.deepEqual(checklistBoxes(line), { open: 0, ticked: 1 }, line);
  const NOT_A_BOX = ['text [ ] inline', '**Legend:** `[x]` done, `[ ]` open', '- [link](https://example.invalid)', '- [a](x)', '- [ref][id]', '-[ ] no gap', '[ ] bare', '| [ ] | table |', '- plain item', '1.[ ] no gap', '# [ ] heading'];
  for (const line of NOT_A_BOX) assert.deepEqual(checklistBoxes(line), { open: 0, ticked: 0 }, line);
  // Line endings of any kind.
  assert.deepEqual(checklistBoxes('- [x] a\r\n* [ ] b\r1. [ ] c\n> - [x] d'), { open: 2, ticked: 2 });
  assert.equal(openChecklistBoxes('* [ ] a\n1. [ ] b\n> + [ ] c\n- [x] d\n'), 3);
  assert.match(checkChecklist('* [ ] a\n1) [ ] b\n- [x] c\n')[0].detail, /^2 box/);
});

test('H3: a checklist with no box at all holds the release', () => {
  for (const blank of ['', ' ', '\n\n', '\t\r\n', '# Beta release checklist\n\nAll done.\n', 'text [x] inline\n', '- item without a box\n', undefined, null, 0, {}, []]) {
    assert.deepEqual(codes(checkChecklist(blank)), ['CHECKLIST_EMPTY'], JSON.stringify(blank));
    const result = evaluateReleaseHold(clear({ checklist: blank }));
    assert.equal(result.ok, false, JSON.stringify(blank));
    assert.equal(gateOf(result, 'CHECKLIST').status, 'HELD');
  }
  assert.deepEqual(checkChecklist('- [x] only\n'), []);
  // Open takes precedence over empty, and empty is never reported alongside it.
  assert.deepEqual(codes(checkChecklist('- [ ] only\n')), ['CHECKLIST_OPEN']);
});

test('H3: a blank checklist file is held end to end', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hold-'));
  try {
    mkdirSync(join(dir, 'artifacts/aforce-os'), { recursive: true });
    mkdirSync(join(dir, 'governance'), { recursive: true });
    writeFileSync(join(dir, 'artifacts/aforce-os/eas.json'), JSON.stringify({ ...CLEAN_EAS, build: { ...CLEAN_EAS.build, shadow: { extends: 'beta-external-apk' } } }));
    writeFileSync(join(dir, 'governance/BETA-RELEASE-CHECKLIST.md'), '');
    const c = capture();
    assert.equal(main(['--root', dir, '--json'], c.io), 1);
    const result = JSON.parse(c.out[0]);
    assert.deepEqual(codes(gateOf(result, 'CHECKLIST').findings), ['CHECKLIST_EMPTY']);
    assert.deepEqual(codes(gateOf(result, 'ISOLATION_MARKER').findings), ['UNAUDITED_EXTERNAL_DESCENDANT']);
    assert.ok(gateOf(result, 'SUBMIT_ROUTE').note.startsWith(SUBMIT_NOTE));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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
  assert.deepEqual(checkDescendants(eas), []);
  // A submit profile exists, so the gate must not read as "cannot be submitted".
  assert.ok(gateOf(result, 'SUBMIT_ROUTE').note.startsWith(SUBMIT_NOTE));
  assert.match(gateOf(result, 'SUBMIT_ROUTE').note, / 1 other submit profile/);
  assert.equal(result.manual.length, MANUAL_GATES.length);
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
