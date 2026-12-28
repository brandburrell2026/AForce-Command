import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { reviewManualSnapshot } from './manual-evidence.mjs';
import { createAttestationVerifier } from './attestation-verifier.mjs';

const bytes = name => readFileSync(new URL('./evidence/' + name, import.meta.url));
const root = bytes('trusted-root.fixture.json');
const build = JSON.parse(bytes('attestations.fixture.json')).bundles.build;
const hash = b => 'sha256:' + createHash('sha256').update(b).digest('hex');
const now = Date.parse('2026-12-01T12:00:00Z');
const repo = { id: 1250747668, full_name: 'brandburrell2026/AForce-Command' };
const base = '/repos/' + repo.full_name;

async function review(t, mutate) {
  const dir = mkdtempSync(join(tmpdir(), 'manual-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const p = { v: 1, event: 'workflow_dispatch', ref: 'refs/heads/main', sha: 'a'.repeat(40),
    workflowId: 12, workflowPath: '.github/workflows/example.yml', job: 'fixture',
    reviewerId: 3, operatorId: 4, authorId: 5, reviewedAt: now - 60000,
    runId: 22, attempt: 2, rootDigest: hash(root) };
  const green = { status: 'completed', conclusion: 'success', head_sha: p.sha, run_attempt: 2 };
  const run = { ...green, event: p.event, head_branch: 'main', workflow_id: 12, path: p.workflowPath,
    id: 22, actor: { id: 4 }, triggering_actor: { id: 4 }, repository: repo, head_repository: repo,
    created_at: new Date(now - 30000).toISOString() };
  const job = { ...green, name: 'fixture', run_id: 22 };
  const page = { total_count: 1, workflow_runs: [run] };
  const branch = { commit: { sha: p.sha } };
  const snapshot = { capturedAt: new Date(now).toISOString(), responses: {
    [base]: repo, [base + '/branches/main']: branch,
    [base + '/actions/runs?head_sha=' + p.sha + '&per_page=100']: page,
    [base + '/actions/runs/22/attempts/2/jobs?per_page=100']: { total_count: 1, jobs: [job] },
    [base + '/attestations/' + hash(bytes('artifact.fixture.txt')) + '?per_page=100']:
      { attestations: [{ bundle: build }] },
  } };
  const options = { now, snapshot, candidateDir: process.cwd(), policyFile: join(dir, 'policy'),
    rootFile: join(dir, 'root') };
  mutate({ p, run, job, page, branch, snapshot, options });
  writeFileSync(options.rootFile, root);
  writeFileSync(options.policyFile, JSON.stringify(p));
  options.pin ??= hash(JSON.stringify(p));
  return reviewManualSnapshot(options);
}

for (const [name, reason, mutate] of [
  ['manual metadata reaches verifier but push proof fails', 'attestation', () => {}],
  ['incorrect policy pin', 'unavailable', x => x.options.pin = hash('wrong')],
  ['incorrect root pin', 'unavailable', x => x.p.rootDigest = hash('wrong')],
  ['self review', 'policy', x => x.p.reviewerId = 5],
  ['operator review', 'policy', x => x.p.reviewerId = 4],
  ['tag policy', 'policy', x => x.p.ref = 'refs/tags/main'],
  ['stale snapshot', 'main', x => x.snapshot.capturedAt = new Date(now - 3600001).toISOString()],
  ['main moved', 'main', x => x.branch.commit.sha = 'b'.repeat(40)],
  ['incomplete list', 'inventory', x => x.page.total_count++],
  ['ambiguous run', 'run', x => { x.page.workflow_runs.push(x.run); x.page.total_count++; }],
  ['fork', 'run', x => x.run.head_repository = { ...repo, id: 1 }],
  ['different branch', 'run', x => x.run.head_branch = 'candidate'],
  ['different path', 'run', x => x.run.path = 'other'],
  ['different operator', 'run', x => x.run.triggering_actor.id++],
  ['old attempt', 'run', x => x.run.run_attempt++],
  ['failed job', 'job', x => x.job.conclusion = 'failure'],
  ['wrong job attempt', 'job', x => x.job.run_attempt--],
  ...['push', 'pull_request', 'pull_request_target', 'schedule'].map(e => [e, 'run', x => x.run.event = e]),
]) test('manual snapshot: ' + name, async t => {
  assert.deepEqual(await review(t, mutate), { releaseAuthorized: false, evidenceMatched: false, reason });
});

test('manual verifier checks certificate trigger and main independently', async () => {
  const check = await createAttestationVerifier({ trustedRootBytes: root, pin: hash(root) });
  const result = check(build, { fullName: 'synthetic-org/synthetic-repo', repoId: 9001,
    event: 'workflow_dispatch', workflowPath: '.github/workflows/ci.yml', sha: 'a'.repeat(40),
    issuer: 'https://token.actions.githubusercontent.com', runId: 8001, attempt: 2,
    subjectDigest: hash(bytes('artifact.fixture.txt')) });
  assert.equal(result.trusted, true);
  assert.ok(result.failures.includes('attestation_wrong_event'));
  assert.ok(result.failures.includes('attestation_wrong_ref'));
});
