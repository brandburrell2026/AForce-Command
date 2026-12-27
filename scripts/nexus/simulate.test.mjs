import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attempt } from './simulate.mjs';
import { isLocked, readWorld, reconcile } from './reservation-store.mjs';
import {
  A, B, DIGEST1, NOW, REV1, REV2, SECRETS, approved, approver, ciFor, cleanupScope, everything,
  journal, payload, request, sandbox, seal, trusted, writeTrusted,
} from './fixtures.mjs';

const CLI = fileURLToPath(new URL('./simulate.mjs', import.meta.url));
const targetOf = t => `${t.service}/${t.environment}`;
const ls = (dirs, sub) => fs.readdirSync(path.join(dirs.store, sub)).sort();
const reasons = dirs => journal(dirs).map(e => e.reason);
const count = (list, v) => list.filter(x => x === v).length;
const go = (dirs, pair, t = trusted(), hooks) =>
  attempt({ ...pair, trusted: t, storeDir: dirs.store, journalFile: dirs.journal, hooks });
const later = (ms, o = {}) => trusted({ nowMs: NOW + ms, ...o });
const issuedAt = ms => ({ issuedAt: NOW + ms, expiresAt: NOW + ms + 600_000 });

function put(dirs, name, pair) {
  const files = { request: path.join(dirs.root, `${name}.request.json`),
    approval: path.join(dirs.root, `${name}.approval.json`) };
  fs.writeFileSync(files.request, JSON.stringify(pair.request));
  fs.writeFileSync(files.approval, JSON.stringify(pair.approval));
  return files;
}
function child(args, env = {}) {
  return new Promise(resolve => {
    const proc = spawn(process.execPath, [CLI, ...args],
      { env: { PATH: process.env.PATH, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    proc.stdout.on('data', d => { out += d; });
    proc.on('close', code => resolve({ code, out, json: out ? JSON.parse(out) : null }));
  });
}
const attemptArgs = (dirs, files, extra = []) => ['attempt', '--store', dirs.store, '--journal',
  dirs.journal, '--trusted', dirs.trusted, '--candidate', dirs.candidate, '--request',
  files.request, '--approval', files.approval, ...extra];

test('32 concurrent processes make one reservation; a restart makes none', async () => {
  const dirs = sandbox();
  const files = put(dirs, 'deploy', approved());
  const wave = () => {
    const startAt = String(Date.now() + 2500);
    return Promise.all(Array.from({ length: 32 }, () =>
      child(attemptArgs(dirs, files, ['--start-at', startAt]))));
  };

  const first = await wave();
  assert.equal(count(first.map(r => r.json.allow), true), 1);
  assert.equal(count(first.map(r => r.code), 0), 1);
  for (const r of first.filter(x => !x.json.allow)) {
    assert.ok(['approval_already_used', 'target_locked'].includes(r.json.reason), r.json.reason);
  }
  assert.equal(new Set(first.map(r => r.json.decisionId)).size, 32);
  assert.deepEqual(ls(dirs, 'approvals').map(n => n.slice(64)), ['.done', '.json']);
  assert.deepEqual(ls(dirs, 'targets'), []);
  assert.deepEqual(ls(dirs, 'tmp'), []);
  assert.equal(readWorld(dirs.store, A.service, A.environment).commit, REV2);
  assert.equal(count(reasons(dirs), 'policy_passed'), 32);
  assert.equal(count(reasons(dirs), 'completed'), 1);

  const before = ls(dirs, 'approvals');
  const second = await wave();
  assert.equal(count(second.map(r => r.json.allow), true), 0);
  assert.deepEqual([...new Set(second.map(r => r.json.reason))], ['approval_already_used']);
  assert.deepEqual(ls(dirs, 'approvals'), before);
  assert.equal(count(reasons(dirs), 'completed'), 1);
});

test('a crash after reservation denies replay until reconciliation and a fresh approval', async () => {
  const dirs = sandbox();
  const crashed = approved();
  const died = await child(attemptArgs(dirs, put(dirs, 'crash', crashed), ['--crash-after-reservation']));
  assert.equal(died.code, 137);
  assert.equal(died.out, '');
  assert.equal(readWorld(dirs.store, A.service, A.environment), null);
  assert.equal(isLocked(dirs.store, targetOf(A)), true);
  assert.deepEqual(reasons(dirs), ['policy_passed']);

  // Restart: the same approval, in a new process and in this one.
  assert.equal((await child(attemptArgs(dirs, put(dirs, 'crash', crashed)))).json.reason, 'approval_already_used');
  assert.equal(go(dirs, crashed).reason, 'approval_already_used');
  // Another approval, signed before anyone reconciled, is held out by the lock.
  const early = approved();
  assert.equal(go(dirs, early).reason, 'target_locked');
  // The sibling target is not affected by A's lock.
  assert.equal(go(dirs, approved(B)).allow, true);

  // Manual reconciliation through the CLI, on the trusted clock.
  writeTrusted(dirs.trusted, later(1000));
  const fixed = await child(['reconcile', '--store', dirs.store, '--trusted', dirs.trusted,
    '--candidate', dirs.candidate, '--service', A.service, '--environment', A.environment,
    '--operator', 'op-a', '--outcome', 'not_applied']);
  assert.deepEqual([fixed.code, fixed.json.allow], [0, true]);
  assert.equal(isLocked(dirs.store, targetOf(A)), false);
  assert.equal(reconcile(dirs.store, { target: targetOf(A), operator: 'op-a', outcome: 'applied', nowMs: NOW + 1000 }).reason,
    'nothing_to_reconcile');

  // Still no replay, and nothing signed before the reconciliation.
  assert.equal(go(dirs, crashed, later(60_000)).reason, 'approval_already_used');
  assert.equal(go(dirs, early, later(60_000)).reason, 'approval_predates_reconciliation');
  // A fresh approval works, once.
  const fresh = approved({}, issuedAt(2000));
  assert.equal(go(dirs, fresh, later(60_000)).allow, true);
  assert.equal(go(dirs, fresh, later(60_000)).reason, 'approval_already_used');
  assert.equal(readWorld(dirs.store, A.service, A.environment).commit, REV2);
});

test('an unavailable store or journal denies and nothing is applied', () => {
  const dirs = sandbox();
  const gone = { ...dirs, store: path.join(dirs.root, 'missing-store') };
  assert.equal(go(gone, approved()).reason, 'store_unavailable');
  assert.equal(fs.existsSync(gone.store), false);

  const unmarked = sandbox();
  fs.rmSync(path.join(unmarked.store, 'nexus-store.json'));
  assert.equal(go(unmarked, approved()).reason, 'store_unavailable');
  const broken = sandbox();
  fs.rmSync(path.join(broken.store, 'tmp'), { recursive: true });
  fs.writeFileSync(path.join(broken.store, 'tmp'), '');
  assert.equal(go(broken, approved()).reason, 'store_unavailable');
  for (const d of [unmarked, broken]) {
    assert.deepEqual(ls(d, 'approvals'), []);
    assert.deepEqual(ls(d, 'targets'), []);
    assert.deepEqual(reasons(d), ['policy_passed', 'store_unavailable']);
  }

  // No journal: denied before any reservation, so the approval is not spent.
  const pair = approved();
  const silent = { ...dirs, journal: path.join(dirs.root, 'missing-journal.jsonl') };
  assert.equal(go(silent, pair).reason, 'journal_unavailable');
  assert.equal(fs.existsSync(silent.journal), false);
  assert.deepEqual(ls(dirs, 'approvals'), []);
  assert.equal(go(dirs, pair).allow, true);

  // A journal that fails after the action leaves the target locked.
  const late = sandbox();
  const result = go(late, approved(), trusted(), { afterReservation: () => fs.rmSync(late.journal) });
  assert.deepEqual([result.allow, result.reason], [false, 'reconcile_required']);
  assert.equal(isLocked(late.store, targetOf(A)), true);
});

test('wrong artifact, sibling, account, revision and missing CI reserve nothing', () => {
  const dirs = sandbox();
  const cases = [
    [{ request: request(), approval: seal(payload({ digest: DIGEST1 })) }, trusted(), 'wrong_digest'],
    [{ request: request(B), approval: seal(payload()) }, trusted(), 'wrong_service'],
    [{ request: request({ account: 'acct-other' }), approval: seal(payload()) }, trusted(), 'unauthorized_target'],
    [{ request: request({ commit: REV1 }), approval: seal(payload()) }, trusted({ ci: ciFor(REV1) }), 'wrong_commit'],
    [approved(), trusted({ ci: undefined }), 'missing_ci'],
    [approved(), trusted({ ci: ciFor(REV1) }), 'ci_wrong_revision'],
    [approved(), trusted({ identity: { actor: 'julius', revisionAuthors: ['brandon'] } }), 'self_approval'],
    [approved(), trusted({ inventory: trusted().inventory.slice(1) }), 'missing_inventory'],
  ];
  for (const [pair, t, reason] of cases) assert.equal(go(dirs, pair, t).reason, reason);
  assert.deepEqual(reasons(dirs), cases.map(c => c[2]));
  assert.deepEqual([ls(dirs, 'approvals'), ls(dirs, 'targets'), ls(dirs, 'world')], [[], [], []]);
});

test('trusted inputs, store and journal must sit outside the candidate', async () => {
  const dirs = sandbox();
  const files = put(dirs, 'deploy', approved());
  const inside = path.join(dirs.candidate, 'trusted');
  fs.mkdirSync(inside);
  writeTrusted(inside, trusted());
  const swap = (flag, value) => {
    const args = attemptArgs(dirs, files);
    args[args.indexOf(flag) + 1] = value;
    return child(args);
  };
  for (const run of [swap('--trusted', inside), swap('--trusted', dirs.candidate),
    swap('--store', path.join(dirs.candidate, 'store')),
    swap('--journal', path.join(dirs.candidate, 'journal.jsonl'))]) {
    const r = await run;
    assert.deepEqual([r.code, r.json.allow, r.json.reason], [1, false, 'trust_inside_candidate']);
  }
  assert.equal((await child(['attempt'])).json.reason, 'invalid_invocation');
  assert.deepEqual([ls(dirs, 'approvals'), reasons(dirs)], [[], []]);
});

test('rollback needs its own approval, stays on its target, and cleanup is denied', () => {
  const dirs = sandbox();
  const old = { commit: REV1, digest: DIGEST1 };
  const oldCi = { ci: ciFor(REV1) };
  for (const t of [A, B]) assert.equal(go(dirs, approved({ ...t, ...old }), trusted(oldCi)).allow, true);

  // A release of REV2 to A fails part-way.
  const failed = approved();
  const crash = () => { throw new Error('simulated crash'); };
  assert.equal(go(dirs, failed, trusted(), { afterReservation: crash }).reason, 'reconcile_required');
  // Its deploy approval cannot be replayed, or turned into a rollback.
  assert.equal(go(dirs, failed).reason, 'approval_already_used');
  assert.equal(go(dirs, { request: request({ action: 'rollback' }), approval: failed.approval }).reason, 'wrong_action');
  // A rollback approval waits for reconciliation.
  const rollback = signed => approved({ action: 'rollback', ...old }, signed);
  assert.equal(go(dirs, rollback(), trusted(oldCi)).reason, 'target_locked');
  assert.equal(reconcile(dirs.store, { target: targetOf(A), operator: 'op-b', outcome: 'not_applied', nowMs: NOW + 1000 }).ok, true);

  const back = rollback(issuedAt(2000));
  // The rollback approval is for A only.
  assert.equal(go(dirs, { request: request({ action: 'rollback', ...old, ...B }), approval: back.approval },
    later(60_000, oldCi)).reason, 'wrong_service');
  // Rolling back needs green checks for the revision being restored.
  assert.equal(go(dirs, back, later(60_000)).reason, 'ci_wrong_revision');
  assert.equal(go(dirs, back, later(60_000, oldCi)).allow, true);

  assert.deepEqual(readWorld(dirs.store, A.service, A.environment),
    { ...A, ...old, action: 'rollback' });
  assert.deepEqual(readWorld(dirs.store, B.service, B.environment), { ...B, ...old, action: 'deploy' });
  assert.equal(isLocked(dirs.store, targetOf(B)), false);

  // Cleanup: refused by policy, and with no executor even if policy allowed it.
  const sweep = () => approved({ action: 'cleanup', cleanup: cleanupScope({ windowEndsAt: NOW + 660_000 }) },
  issuedAt(2000));
  const world = everything(path.join(dirs.store, 'world'));
  const spent = ls(dirs, 'approvals');
  assert.equal(go(dirs, sweep(), later(60_000)).reason, 'cleanup_disabled');
  const on = { ...trusted().policy, maintenance: { enabled: true } };
  assert.equal(go(dirs, sweep(), later(60_000, { policy: on })).reason, 'no_cleanup_executor');
  assert.equal(go(dirs, { request: request({ action: 'cleanup', cleanup: cleanupScope() }), approval: back.approval },
    later(60_000, { policy: on, ...oldCi })).reason, 'wrong_action');
  assert.equal(everything(path.join(dirs.store, 'world')), world);
  assert.deepEqual(ls(dirs, 'approvals'), spent);
});

test('journal, store and output carry no synthetic sensitive value', async () => {
  const dirs = sandbox();
  const [key, url, pg, email] = SECRETS;
  const good = approved();
  const approvalId = JSON.parse(good.approval.payload).approvalId;
  const attempts = [
    good,
    { request: request({ note: key }), approval: seal(payload()) },
    { request: request({ service: url }), approval: seal(payload()) },
    { request: request({ commit: pg }), approval: seal(payload()) },
    { request: request(), approval: seal(payload({ memo: email })) },
    { request: request(), approval: seal(key) },
    { request: key, approval: url },
  ];
  const outputs = attempts.map(pair => JSON.stringify(go(dirs, pair)));
  outputs.push(JSON.stringify(go(dirs, approved(), trusted({ identity: { actor: email, revisionAuthors: [pg] } }))));
  outputs.push(JSON.stringify(go(dirs, approved(), trusted({ ci: { ...trusted().ci, checks: { typecheck: { conclusion: key } } } }))));
  const files = put(dirs, 'leak', { request: request({ note: key }), approval: seal(payload({ memo: url })) });
  const proc = await child(attemptArgs(dirs, files), { NEXUS_SYNTHETIC_SECRET: key, DATABASE_URL: url });
  outputs.push(proc.out);

  const written = everything(dirs.store) + fs.readFileSync(dirs.journal, 'utf8') + outputs.join('\n');
  const privatePem = approver.privateKey.export({ type: 'pkcs8', format: 'pem' }).split('\n')[1];
  for (const secret of [...SECRETS, privatePem, approvalId, good.approval.signature, 'julius', 'acct-main']) {
    assert.equal(written.includes(secret), false);
  }
  const lines = journal(dirs);
  assert.equal(lines.length, 11);
  for (const line of lines) {
    assert.deepEqual(Object.keys(line), ['decisionId', 'at', 'target', 'revision', 'reason']);
    assert.match(line.reason, /^[a-z_]+$/);
  }
  assert.deepEqual(lines.find(l => l.reason === 'completed'),
    { decisionId: JSON.parse(outputs[0]).decisionId, at: NOW, target: targetOf(A), revision: REV2, reason: 'completed' });
  assert.deepEqual(lines.filter(l => l.target === null || l.revision === null).map(l => l.reason),
    ['bad_request', 'bad_request', 'bad_request']);
});
