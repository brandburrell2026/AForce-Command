// NEXUS 008 Phase B preparation. OFFLINE NEGATIVE TESTS ONLY.
//
// Records how the offline manual review behaves at each gap listed in
// docs/NEXUS-008-PHASE-B.md, using the Mission 007 fixtures. Nothing here
// signs, dispatches, contacts a network or grants anything. Files are
// written only to a temporary directory outside the repository.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reviewManualSnapshot } from './manual-evidence.mjs';
import { loadPinnedBytes } from './evidence-collector.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = join(here, '../..');
const bytes = name => readFileSync(join(here, 'evidence', name));
const doc = readFileSync(join(repoRoot, 'docs/NEXUS-008-PHASE-B.md'), 'utf8');
const root = bytes('trusted-root.fixture.json');
const build = JSON.parse(bytes('attestations.fixture.json')).bundles.build;
const hash = b => 'sha256:' + createHash('sha256').update(b).digest('hex');
const now = Date.parse('2026-12-01T12:00:00Z');
const repo = { id: 1250747668, full_name: 'brandburrell2026/AForce-Command' };
const base = '/repos/' + repo.full_name;
const fixtureDigest = hash(bytes('artifact.fixture.txt'));
const blocked = reason => ({ releaseAuthorized: false, evidenceMatched: false, reason });
const table = name => new RegExp(`<!-- ${name}:start -->\\n([\\s\\S]*?)\\n<!-- ${name}:end -->`).exec(doc)[1]
  .split('\n').slice(2).map(line => line.split('|').slice(1, -1).map(c => c.trim()));

/** A manual review of a synthetic snapshot. `mutate` changes one thing. */
function setup(t, mutate = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), 'phase-b-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const p = { v: 1, event: 'workflow_dispatch', ref: 'refs/heads/main', sha: 'a'.repeat(40),
    workflowId: 12, workflowPath: '.github/workflows/example.yml', job: 'fixture',
    reviewerId: 3, operatorId: 4, authorId: 5, reviewedAt: now - 60000,
    runId: 22, attempt: 1, rootDigest: hash(root) };
  const green = { status: 'completed', conclusion: 'success', head_sha: p.sha, run_attempt: 1 };
  const run = { ...green, event: p.event, head_branch: 'main', workflow_id: 12, path: p.workflowPath,
    id: 22, actor: { id: 4 }, triggering_actor: { id: 4 }, repository: repo, head_repository: repo,
    created_at: new Date(now - 30000).toISOString() };
  const job = { ...green, name: 'fixture', run_id: 22 };
  const page = { total_count: 1, workflow_runs: [run] };
  const branch = { commit: { sha: p.sha } };
  const attested = { attestations: [{ bundle: build }] };
  const x = { p, run, job, page, branch, attested, dir, jobsAttempt: 1,
    options: { now, candidateDir: repoRoot, policyFile: join(dir, 'policy'), rootFile: join(dir, 'root') } };
  mutate(x);
  x.options.snapshot = { capturedAt: x.capturedAt ?? new Date(now).toISOString(), responses: {
    [base]: repo, [base + '/branches/main']: branch,
    [base + '/actions/runs?head_sha=' + p.sha + '&per_page=100']: page,
    [base + `/actions/runs/22/attempts/${x.jobsAttempt}/jobs?per_page=100`]: { total_count: 1, jobs: [job] },
    [base + '/attestations/' + (x.lookup ?? fixtureDigest) + '?per_page=100']: attested,
  } };
  if (!x.keepRoot) writeFileSync(x.options.rootFile, x.rootBytes ?? root);
  writeFileSync(x.options.policyFile, JSON.stringify(p));
  x.options.pin ??= hash(JSON.stringify(p));
  return x;
}
const review = (t, mutate) => reviewManualSnapshot(setup(t, mutate).options);
/** Past the policy, run and job checks: only the evidence itself is left to refuse it. */
const reachedEvidence = r => ['attestation', 'unavailable'].includes(r.reason);

const cases = (group, rows) => {
  for (const [name, reason, mutate] of rows) test(`${group}: ${name}`, async t => {
    assert.deepEqual(await review(t, mutate), blocked(reason));
  });
};

// ── G-1 replay ───────────────────────────────────────────────────────

cases('replay', [
  ['a snapshot older than an hour', 'main', x => { x.capturedAt = new Date(now - 3600001).toISOString(); }],
  ['a snapshot dated in the future', 'main', x => { x.capturedAt = new Date(now + 1).toISOString(); }],
  ['a review older than an hour', 'policy', x => { x.p.reviewedAt = now - 3600001; }],
  ['a run started before the review', 'run', x => { x.run.created_at = new Date(x.p.reviewedAt - 1).toISOString(); }],
  ['a run started after the capture', 'run', x => { x.run.created_at = new Date(now + 1).toISOString(); }],
]);

test('replay, open gap G-1: one snapshot answers the same every time, and never authorizes', async t => {
  const { options } = setup(t);
  const first = await reviewManualSnapshot(options);
  const again = await reviewManualSnapshot(options);
  assert.deepEqual(again, first);
  assert.equal(first.releaseAuthorized, false);
  assert.equal(first.evidenceMatched, false);
  assert.match(doc, /\| G-1 \| \*\*Replay\.\*\* The review keeps no record.*\| Open\. Blocked only by age\. \|/);
});

// ── G-2 reruns ───────────────────────────────────────────────────────

cases('reruns', [
  ['GitHub reports a rerun the policy did not pin', 'run', x => { x.run.run_attempt = 2; }],
  ['the policy pins a rerun GitHub does not report', 'run', x => { x.p.attempt = 2; }],
  ['a second run of the workflow at the same commit', 'run',
    x => { x.page.workflow_runs.push({ ...x.run, id: 23 }); x.page.total_count = 2; }],
  ['the job belongs to another attempt', 'job', x => { x.job.run_attempt = 2; }],
  ['a job the policy did not name', 'job', x => { x.job.name = 'other'; }],
  ['a cancelled run', 'run', x => { x.run.conclusion = 'cancelled'; }],
  ['a run still in progress', 'run', x => { x.run.status = 'in_progress'; }],
  ['a run list that fills the page', 'inventory',
    x => { x.page.workflow_runs = Array.from({ length: 100 }, (_, i) => ({ ...x.run, id: 100 + i })); x.page.total_count = 100; }],
  ['attempt zero', 'policy', x => { x.p.attempt = 0; }],
]);

test('reruns, open gap G-2: a pinned rerun is not refused by the policy check', async t => {
  const result = await review(t, x => {
    x.p.attempt = 2; x.run.run_attempt = 2; x.job.run_attempt = 2; x.jobsAttempt = 2;
  });
  assert.ok(reachedEvidence(result), result.reason);
  assert.equal(result.evidenceMatched, false);
  // So blocking reruns must happen where the run starts, before any grant.
  const c1 = table('controls').find(r => r[0] === 'C-1');
  assert.match(c1[1], /\*\*Reruns blocked\.\*\* .*refuses any `run_attempt` other than 1, as its first step, before checkout/);
  assert.equal(c1[3], 'not built');
});

// ── G-3 off-main ─────────────────────────────────────────────────────

cases('off-main', [
  ['run on another branch', 'run', x => { x.run.head_branch = 'candidate'; }],
  ['run on a tag named main', 'policy', x => { x.p.ref = 'refs/tags/main'; }],
  ['policy for another branch', 'policy', x => { x.p.ref = 'refs/heads/candidate'; }],
  ['main moved after the review', 'main', x => { x.branch.commit.sha = 'b'.repeat(40); }],
  ['run at another commit', 'run', x => { x.run.head_sha = 'b'.repeat(40); }],
  ['run from a fork', 'run', x => { x.run.head_repository = { ...repo, id: 1 }; }],
  ['run in another repository', 'run', x => { x.run.repository = { id: 1, full_name: 'other/repo' }; }],
  ['workflow file outside the workflows directory', 'policy', x => { x.p.workflowPath = 'scripts/pilot.yml'; }],
  ['another workflow file', 'run', x => { x.run.path = '.github/workflows/other.yml'; }],
  ['abbreviated commit', 'policy', x => { x.p.sha = 'a'.repeat(7); }],
  ...['push', 'pull_request', 'pull_request_target', 'workflow_call', 'schedule', 'merge_group', 'release']
    .map(e => [`run started by ${e}`, 'run', x => { x.run.event = e; }]),
  ...['push', 'pull_request', 'pull_request_target']
    .map(e => [`policy naming ${e}`, 'policy', x => { x.p.event = e; }]),
]);

// ── G-4 operator ─────────────────────────────────────────────────────

cases('operator', [
  ['started by someone else', 'run', x => { x.run.actor.id = 9; x.run.triggering_actor.id = 9; }],
  ['rerun triggered by someone else', 'run', x => { x.run.triggering_actor.id = 9; }],
  ['reviewer is the operator', 'policy', x => { x.p.reviewerId = x.p.operatorId; }],
  ['reviewer is the author', 'policy', x => { x.p.reviewerId = x.p.authorId; }],
  ['no operator named', 'policy', x => { delete x.p.operatorId; }],
  ['operator named by login, not ID', 'policy', x => { x.p.operatorId = 'someone'; }],
  ['run without an actor', 'run', x => { delete x.run.actor; }],
]);

test('operator, open gap G-4: the operator may also be the author', async t => {
  const result = await review(t, x => { x.p.authorId = x.p.operatorId; });
  assert.ok(reachedEvidence(result), result.reason);
  assert.equal(result.evidenceMatched, false);
  assert.match(doc, /\| G-4 \| \*\*Operator\.\*\* .*Operator and author may be the same person\. IDs are assertions\. \| Partly open\. \|/);
});

// ── G-5 external trust root ──────────────────────────────────────────

cases('trust root', [
  ['root digest does not match the policy', 'unavailable', x => { x.p.rootDigest = hash('other'); }],
  ['root bytes changed after pinning', 'unavailable', x => { x.rootBytes = Buffer.concat([root, Buffer.from('\n')]); }],
  ['root taken from the repository', 'unavailable',
    x => { x.options.rootFile = join(here, 'evidence/trusted-root.fixture.json'); x.keepRoot = true; }],
  ['policy digest does not match', 'unavailable', x => { x.options.pin = hash('other'); }],
  ['policy digest not supplied as sha256', 'unavailable', x => { x.options.pin = 'a'.repeat(64); }],
  ['root file missing', 'unavailable', x => { x.options.rootFile = join(x.dir, 'absent'); x.keepRoot = true; }],
]);

test('trust root: a root or policy inside the checkout is refused by name', t => {
  const inside = join(here, 'evidence/trusted-root.fixture.json');
  assert.throws(() => loadPinnedBytes(inside, { pin: hash(root), candidateDir: repoRoot }), /^Error: policy_inside_candidate$/);
  const { options } = setup(t);
  assert.throws(() => loadPinnedBytes(options.rootFile, { pin: hash('other'), candidateDir: repoRoot }), /^Error: policy_pin_mismatch$/);
  assert.deepEqual(loadPinnedBytes(options.rootFile, { pin: hash(root), candidateDir: repoRoot }), root);
});

test('trust root: the only root in the repository is the mock one, and no key is stored', () => {
  const files = readdirSync(repoRoot, { recursive: true })
    .filter(n => !/(^|\/)(node_modules|\.git)(\/|$)/.test(n) && /trusted[-_]?root|\.pem$|\.key$/i.test(n));
  assert.deepEqual(files, ['scripts/nexus/evidence/trusted-root.fixture.json']);
  assert.match(doc, /The only root in the repository is the sigstore mock one; it must never be the pilot's root\./);
});

// ── G-6 one fixture ──────────────────────────────────────────────────

cases('one fixture', [
  ['no attestation for the fixture', 'inventory', x => { x.attested.attestations = []; }],
  ['a full page of attestations', 'inventory', x => { x.attested.attestations = Array(100).fill({ bundle: build }); }],
  ['attestations for another digest only', 'unavailable', x => { x.lookup = hash('another artifact'); }],
  ['attestation list missing', 'inventory', x => { delete x.attested.attestations; }],
]);

test('one fixture: the reviewed digest is the committed fixture and nothing else', () => {
  const source = readFileSync(join(here, 'manual-evidence.mjs'), 'utf8');
  assert.ok(source.includes(`const subjectDigest = '${fixtureDigest}';`));
  assert.equal(source.match(/readFileSync\(/g).length, 1);
  assert.match(source, /hits\.length === 1 \? null : 'attestation'/);
  // No fixture was added or changed for Phase B.
  assert.deepEqual(readdirSync(join(here, 'evidence')).sort(), ['artifact.fixture.txt', 'attestations.fixture.json',
    'make-attestation-fixture.mjs', 'pr-1449.policy.example.json', 'pr-1449.snapshot.json', 'trusted-root.fixture.json']);
});

// ── the document: pins, order of controls, no executable pilot ───────

test('pins are full commit SHAs, marked as unapproved candidates, and appear in no workflow', () => {
  const pins = table('pins');
  assert.deepEqual(pins.map(r => r[0]), ['`actions/checkout`', '`actions/attest`']);
  assert.deepEqual(pins.map(r => r[1]), ['`f548e57e544e1ff5a4c46bf1e1b8685f8e4a348a`', '`8328c6e79c9e5a3aad215ba0398509307198c365`']);
  for (const r of pins) assert.equal(r[3], 'candidate, not approved');
  assert.equal(pins[0][2], '`persist-credentials: false`');
  assert.equal(pins[1][2], '`push-to-registry: false`, `create-storage-record: false`');
  assert.match(doc, /source snapshots, not approved releases/);
  assert.match(doc, /unverified by its author/);
  assert.match(doc, /A tag or branch reference is never acceptable\./);
  const workflows = join(repoRoot, '.github/workflows');
  assert.deepEqual(readdirSync(workflows).sort(), ['ci.yml', 'integration.yml', 'nexus.yml']);
  for (const f of readdirSync(workflows)) {
    const text = readFileSync(join(workflows, f), 'utf8');
    assert.doesNotMatch(text, /f548e57e|8328c6e7|id-token|attestations\s*:|actions\/attest|workflow_dispatch/, f);
  }
});

test('reruns and off-main dispatch are blocked before any grant, and every control is still open', () => {
  const controls = table('controls');
  assert.deepEqual(controls.map(r => r[0]), Array.from({ length: 10 }, (_, i) => `C-${i + 1}`));
  assert.match(controls[0][1], /^\*\*Reruns blocked\.\*\*/);
  assert.match(controls[1][1], /^\*\*Off-main dispatch blocked\.\*\* .*`refs\/heads\/main`.*takes no inputs/);
  assert.match(controls[2][1], /^\*\*Named operator only\.\*\*/);
  assert.match(doc, /Each row must be in place and independently confirmed first, in this order\./);
  assert.match(doc, /controls that only detect a bad run afterwards are not enough/);
  for (const r of controls) assert.match(r[3], /^(not built|not built, not read|not read|not given|not done|blocked|assumed available, not confirmed)$/, r[0]);
  for (const [n, text] of [[5, /Cloud trust is empty/], [6, /Billing confirmed nil/], [7, /Disclosure accepted in writing/],
    [8, /External trust root and policy pinned/], [9, /Pins approved/]]) assert.match(controls[n - 1][1], text);
});

test('every gap has a row, and the unobservable ones are manual controls', () => {
  const gaps = table('gaps');
  assert.deepEqual(gaps.map(r => r[0]), Array.from({ length: 8 }, (_, i) => `G-${i + 1}`));
  assert.deepEqual(gaps.map(r => r[3]), ['replay', 'reruns', 'off-main', 'operator', 'trust root', 'one fixture', 'document', 'none possible']);
  assert.match(gaps[6][1], /Disclosure, cloud trust, billing/);
  assert.match(doc, /Julius and Brandon accept this in writing first, or the pilot is not run\./);
  assert.match(doc, /Any trust found stops the pilot\./);
  assert.match(doc, /Anything billable stops the pilot\./);
  assert.equal(doc.match(/^- \[ \] /gm).length, 11);
  assert.equal(/## 7\. Cleanup plan\n([\s\S]*?)\n## 8\./.exec(doc)[1].match(/^\d+\. /gm).length, 7);
  assert.match(doc, /`releaseAuthorized` is false in every case\./);
});

test('Phase B preparation is a specification, not something that can be run', () => {
  assert.deepEqual(doc.match(/^```[a-z]*$/gm).filter(f => f !== '```'), ['```bash']);
  assert.deepEqual([...doc.matchAll(/```bash\n([\s\S]*?)\n```/g)].map(m => m[1]), ['node --test "scripts/nexus/*.test.mjs"']);
  assert.doesNotMatch(doc, /^\s*(on|jobs|steps|runs-on|uses|with|run|permissions)\s*:/m);
  assert.doesNotMatch(doc, /actions\/[a-z-]+@|gh attestation|gh workflow|cosign |npx /);
  assert.match(doc, /Nothing here can issue an attestation\./);
  assert.match(doc, /Running a pilot still needs separate approval from Julius and Brandon\./);
  const self = readFileSync(join(here, 'phase-b.test.mjs'), 'utf8');
  for (const banned of ['@sigstore/' + 'sign', '@sigstore/' + 'mock', 'child_' + 'process', 'generate' + 'KeyPair',
    'create' + 'Sign', 'fetch' + '(', 'node:' + 'https', 'node:' + 'net']) {
    assert.equal(self.includes(banned), false, banned);
  }
});
