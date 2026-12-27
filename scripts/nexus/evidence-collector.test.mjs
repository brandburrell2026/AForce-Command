import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectEvidence, createGitHubReader, redact, runCli, snapshotTransport } from './evidence-collector.mjs';

// Everything below is synthetic except the PR 1449 snapshot, which is a
// read-only capture of public metadata.
const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = path.resolve(here, '../..');
const evidenceDir = path.join(here, 'evidence');
const artifact = fs.readFileSync(path.join(evidenceDir, 'artifact.fixture.txt'));
const digestOf = b => `sha256:${createHash('sha256').update(b).digest('hex')}`;
const NOW = Date.parse('2026-12-01T12:00:00Z');
const iso = ms => new Date(ms).toISOString();
const [HEAD, BASE, MERGE, OTHER] = ['a', 'b', 'c', 'd'].map(c => c.repeat(40));
const ROOT = '/repos/synthetic-org/synthetic-repo';
const SECRETS = ['ghp_SYNTHETIC0123456789abcdef', 'rw_Fe26.SYNTHETIC-railway-token', 'member@example.invalid'];
const RAILWAY = { provider: 'railway', account: 'acct-1', project: 'proj-1', service: 'svc-api',
  environment: 'env-prod', branch: 'main' };
const VERCEL = { provider: 'vercel', account: 'team-1', project: 'site-1', service: 'site-1',
  environment: 'production', branch: 'main' };

/** A clean synthetic case. `change(w)` breaks one thing. */
function world(change = () => {}) {
  const run = (id, workflow, file) => ({ id, workflow_id: workflow, path: `.github/workflows/${file}`,
    event: 'pull_request', status: 'completed', conclusion: 'success', run_attempt: 2, run_number: 40,
    head_sha: HEAD, head_repository: { id: 9001 }, updated_at: iso(NOW - 300_000) });
  const job = (id, name) => ({ id, name, status: 'completed', conclusion: 'success', run_attempt: 2, head_sha: HEAD });
  const check = j => ({ id: j.id, name: j.name, status: 'completed', conclusion: 'success', head_sha: HEAD,
    app: { slug: 'github-actions' } });
  const ci = [job(9101, 'typecheck'), job(9102, 'tests')];
  const nexus = [job(9103, 'nexus')];
  const row = t => ({ ...t, autoDeploy: 'disabled', previews: 'disabled' });
  const w = {
    nowMs: NOW,
    prNumber: 7,
    policy: { v: 1, repo: { id: 9001, fullName: 'synthetic-org/synthetic-repo' }, baseBranch: 'main',
      maxAgeMs: 3_600_000, approvers: ['reviewer-two'], minApprovals: 1, builder: 'builder-1',
      workflows: [{ id: 501, path: '.github/workflows/ci.yml', ranOn: 'test_merge', jobs: ['typecheck', 'tests'] },
        { id: 502, path: '.github/workflows/nexus.yml', ranOn: 'test_merge', jobs: ['nexus'] }],
      providers: [RAILWAY, VERCEL], observers: ['op-a', 'op-b'] },
    capturedAt: iso(NOW - 60_000),
    r: {
      '': { id: 9001, full_name: 'synthetic-org/synthetic-repo' },
      '/pulls/7': { number: 7, state: 'open', draft: false, mergeable: true, merge_commit_sha: MERGE,
        user: { login: 'dev-one' }, head: { sha: HEAD, ref: 'feature', repo: { id: 9001 } },
        base: { sha: BASE, ref: 'main', repo: { id: 9001 } } },
      '/pulls/7/reviews?per_page=100': [{ user: { login: 'reviewer-two' }, state: 'APPROVED', commit_id: HEAD,
        submitted_at: iso(NOW - 600_000) }],
      '/pulls/7/commits?per_page=100': [{ sha: HEAD, author: { login: 'dev-one' }, committer: { login: 'dev-one' } }],
      [`/git/commits/${MERGE}`]: { sha: MERGE, parents: [{ sha: BASE }, { sha: HEAD }] },
      '/branches/main': { name: 'main', commit: { sha: BASE } },
      [`/actions/runs?head_sha=${HEAD}&per_page=100`]: { workflow_runs: [run(8001, 501, 'ci.yml'), run(8002, 502, 'nexus.yml')] },
      '/actions/runs/8001/attempts/2/jobs?per_page=100': { jobs: ci },
      '/actions/runs/8002/attempts/2/jobs?per_page=100': { jobs: nexus },
      [`/commits/${HEAD}/check-runs?per_page=100`]: { check_runs: [...ci, ...nexus].map(check) },
    },
    artifactBytes: artifact,
    approvedDigest: digestOf(artifact),
    provenance: { subject: digestOf(artifact), builder: 'builder-1',
      source: { repo: 9001, commit: MERGE, kind: 'test_merge' }, run: { workflowId: 501, runId: 8001, attempt: 2 } },
    observations: ['op-a', 'op-b'].map(observer => ({ observer, observedAt: NOW - 120_000, status: 'observed',
      targets: [row(RAILWAY), row(VERCEL)] })),
  };
  w.pr = w.r['/pulls/7'];
  w.runs = w.r[`/actions/runs?head_sha=${HEAD}&per_page=100`].workflow_runs;
  w.ciJobs = ci;
  w.checks = w.r[`/commits/${HEAD}/check-runs?per_page=100`].check_runs;
  w.reviews = w.r['/pulls/7/reviews?per_page=100'];
  change(w);
  const responses = Object.fromEntries(Object.entries(w.r).map(([k, v]) => [ROOT + k, v]));
  w.get = w.get ?? snapshotTransport({ capturedAt: w.capturedAt, responses });
  return w;
}
const collect = change => collectEvidence(world(change));

test('clean synthetic case is eligible for review, and only that', async () => {
  const report = await collect();
  assert.deepEqual(report.reasons, []);
  assert.equal(report.eligibleForReview, true);
  assert.equal(report.eligibility, 'review_only');
  assert.match(report.notice, /approves and authorizes nothing/);
  assert.deepEqual(report.subject, { repoId: 9001, pullRequest: 7, state: 'open', head: HEAD, base: BASE, testMerge: MERGE });
  assert.deepEqual(report.runs.map(r => [r.workflowId, r.runId, r.attempt, r.ranOn, r.conclusion]),
    [[501, 8001, 2, 'test_merge', 'success'], [502, 8002, 2, 'test_merge', 'success']]);
  assert.deepEqual(report.approvals, [{ by: redact('reviewer-two'), on: HEAD, at: iso(NOW - 600_000) }]);
  assert.equal(report.artifact.computed, digestOf(artifact));
  assert.equal(report.sources.length, 13);
  for (const s of report.sources) assert.ok(Number.isSafeInteger(s.observedAt) && typeof s.kind === 'string');
});

const NEGATIVES = [
  // revisions
  ['pull request closed', w => { w.pr.state = 'closed'; }, 'pr_not_open'],
  ['draft', w => { w.pr.draft = true; }, 'pr_draft'],
  ['other base branch', w => { w.pr.base.ref = 'release'; }, 'wrong_base_branch'],
  ['head in a fork', w => { w.pr.head.repo.id = 9002; }, 'foreign_repository'],
  ['other repository', w => { w.r[''].id = 9002; }, 'wrong_repository'],
  ['no test merge yet', w => { w.pr.mergeable = null; }, 'test_merge_unavailable'],
  ['test merge has another parent', w => { w.r[`/git/commits/${MERGE}`].parents[0].sha = OTHER; }, 'test_merge_not_head_on_base'],
  ['test merge is just the head', w => { w.r[`/git/commits/${MERGE}`].parents = [{ sha: HEAD }]; }, 'test_merge_not_head_on_base'],
  ['base branch advanced', w => { w.r['/branches/main'].commit.sha = OTHER; }, 'base_moved'],
  ['commit list ends elsewhere', w => { w.r['/pulls/7/commits?per_page=100'][0].sha = OTHER; }, 'head_mismatch'],
  // identities
  ['no review', w => { w.reviews.length = 0; }, 'missing_approval'],
  ['author approves', w => { w.reviews[0].user.login = 'dev-one'; w.policy.approvers.push('dev-one'); }, 'self_approval'],
  ['committer approves', w => { w.r['/pulls/7/commits?per_page=100'][0].committer.login = 'reviewer-two'; }, 'self_approval'],
  ['approver not in policy', w => { w.reviews[0].user.login = 'passer-by'; }, 'approver_not_authorized'],
  ['approval on an older commit', w => { w.reviews[0].commit_id = OTHER; }, 'approval_not_on_head'],
  ['stale approval', w => { w.reviews[0].submitted_at = iso(NOW - 4_000_000); }, 'stale_approval'],
  ['approval later withdrawn', w => { w.reviews.push({ ...w.reviews[0], state: 'CHANGES_REQUESTED' }); }, 'changes_requested'],
  ['approval later dismissed', w => { w.reviews.push({ ...w.reviews[0], state: 'DISMISSED' }); }, 'missing_approval'],
  ['commit without an identity', w => { w.r['/pulls/7/commits?per_page=100'][0].author = null; }, 'unidentified_author'],
  // workflows and checks
  ['required workflow never ran', w => { w.runs.pop(); }, 'missing_workflow_run'],
  ['same file, different workflow ID', w => { w.runs[1].workflow_id = 777; }, 'substituted_workflow'],
  ['same workflow ID, different file', w => { w.runs[1].path = '.github/workflows/other.yml'; }, 'substituted_workflow'],
  ['ran on the head, not the test merge', w => { w.runs[0].event = 'push'; }, 'wrong_revision_kind'],
  ['ran for another revision', w => { w.runs[0].head_sha = OTHER; }, 'wrong_revision_kind'],
  ['ran from a fork', w => { w.runs[0].head_repository.id = 9002; }, 'wrong_revision_kind'],
  ['still running', w => { w.runs[0].status = 'in_progress'; w.runs[0].conclusion = null; }, 'run_incomplete'],
  ['run skipped', w => { w.runs[0].conclusion = 'skipped'; }, 'run_skipped'],
  ['run cancelled', w => { w.runs[0].conclusion = 'cancelled'; }, 'run_cancelled'],
  ['run failed', w => { w.runs[0].conclusion = 'failure'; }, 'run_failed'],
  ['stale run', w => { w.runs[0].updated_at = iso(NOW - 4_000_000); }, 'stale_run'],
  ['a newer failed run supersedes the green one', w => { w.runs.push({ ...w.runs[0], id: 8009, run_number: 41, conclusion: 'failure' }); }, 'run_failed'],
  ['earlier attempt offered instead', w => { w.ciJobs[0].run_attempt = 1; }, 'attempt_mismatch'],
  ['required check absent', w => { w.ciJobs.pop(); }, 'missing_check'],
  ['required check skipped', w => { w.ciJobs[1].conclusion = 'skipped'; }, 'check_skipped'],
  ['required check cancelled', w => { w.ciJobs[1].conclusion = 'cancelled'; }, 'check_cancelled'],
  ['required check failed', w => { w.ciJobs[1].conclusion = 'failure'; }, 'check_failed'],
  ['check is for another revision', w => { w.ciJobs[1].head_sha = OTHER; }, 'check_wrong_revision'],
  ['same-named check from another app', w => { w.checks.push({ ...w.checks[1], id: 9999, app: { slug: 'other-app' } }); }, 'substituted_check'],
  ['same-named check from another run', w => { w.checks[1].id = 9555; }, 'substituted_check'],
  ['job list unavailable', w => { delete w.r['/actions/runs/8001/attempts/2/jobs?per_page=100']; }, 'unavailable_jobs'],
  ['check runs unavailable', w => { delete w.r[`/commits/${HEAD}/check-runs?per_page=100`]; }, 'unavailable_check_runs'],
  ['reviews unavailable', w => { delete w.r['/pulls/7/reviews?per_page=100']; }, 'unavailable_reviews'],
  ['a full page of runs', w => { while (w.runs.length < 100) w.runs.push({ ...w.runs[0], workflow_id: 600 }); }, 'evidence_truncated'],
  ['stale snapshot', w => { w.capturedAt = iso(NOW - 4_000_000); }, 'stale_source'],
  ['snapshot from the future', w => { w.capturedAt = iso(NOW + 1000); }, 'stale_source'],
  // artifact and provenance
  ['no artifact', w => { w.artifactBytes = undefined; }, 'missing_artifact'],
  ['artifact bytes differ', w => { w.artifactBytes = Buffer.from('tampered'); }, 'artifact_digest_mismatch'],
  ['no approved digest', w => { w.approvedDigest = undefined; }, 'missing_approved_digest'],
  ['no provenance', w => { w.provenance = undefined; }, 'missing_provenance'],
  ['provenance for other bytes', w => { w.provenance.subject = digestOf(Buffer.from('x')); }, 'provenance_subject_mismatch'],
  ['other builder', w => { w.provenance.builder = 'laptop'; }, 'wrong_builder'],
  ['built from the head but labelled test merge', w => { w.provenance.source.commit = HEAD; }, 'provenance_wrong_revision'],
  ['built in another repository', w => { w.provenance.source.repo = 9002; }, 'provenance_wrong_revision'],
  ['built by a run that was not verified', w => { w.provenance.run.runId = 4242; }, 'provenance_unverified_run'],
  ['built by an earlier attempt', w => { w.provenance.run.attempt = 1; }, 'provenance_unverified_run'],
  // providers
  ['no observations', w => { w.observations = undefined; }, 'provider_unobserved'],
  ['one observer only', w => { w.observations.pop(); }, 'provider_unobserved'],
  ['same observer twice', w => { w.observations[1].observer = 'op-a'; }, 'provider_observation_invalid'],
  ['observer not in policy', w => { w.observations[1].observer = 'op-z'; }, 'provider_observation_invalid'],
  ['author observes their own change', w => { w.observations[1].observer = 'dev-one'; w.policy.observers.push('dev-one'); }, 'provider_observation_invalid'],
  ['provider unavailable', w => { w.observations[1].status = 'unavailable'; w.observations[1].targets = []; }, 'provider_unavailable'],
  ['stale observation', w => { w.observations[1].observedAt = NOW - 4_000_000; }, 'stale_observation'],
  ['target missing from one observation', w => { w.observations[1].targets.pop(); }, 'provider_target_unobserved'],
  ['other account', w => { w.observations[0].targets[0].account = 'acct-2'; }, 'provider_target_unobserved'],
  ['other project', w => { w.observations[0].targets[0].project = 'proj-2'; }, 'provider_target_unobserved'],
  ['sibling service', w => { w.observations[0].targets[0].service = 'svc-circle'; }, 'provider_target_unobserved'],
  ['other environment', w => { w.observations[0].targets[0].environment = 'env-staging'; }, 'provider_target_unobserved'],
  ['other branch', w => { w.observations[0].targets[0].branch = 'release'; }, 'provider_target_unobserved'],
  ['automatic deployment on', w => { w.observations[0].targets[0].autoDeploy = 'enabled'; }, 'auto_deploy_active'],
  ['previews on', w => { w.observations[1].targets[1].previews = 'enabled'; }, 'previews_active'],
  ['preview status not stated', w => { delete w.observations[1].targets[1].previews; }, 'provider_target_unobserved'],
  ['a target nobody approved', w => { w.observations[0].targets.push({ ...w.observations[0].targets[0], service: 'svc-new' }); }, 'unexpected_provider_target'],
  // inputs
  ['policy without a second observer', w => { w.policy.observers = ['op-a']; }, 'bad_policy'],
  ['policy with a workflow name instead of an ID', w => { w.policy.workflows[0].id = 'CI'; }, 'bad_policy'],
  ['no clock', w => { w.nowMs = undefined; }, 'bad_input'],
];
for (const [label, change, reason] of NEGATIVES) {
  test(`blocked: ${label}`, async () => {
    const report = await collect(change);
    assert.equal(report.eligibleForReview, false);
    assert.ok(report.reasons.includes(reason), `${label}: ${report.reasons.join(',')}`);
  });
}

test('a revision that moves during collection invalidates the evidence', async () => {
  for (const move of [pr => { pr.head.sha = OTHER; }, pr => { pr.base.sha = OTHER; },
    pr => { pr.merge_commit_sha = OTHER; }, pr => { pr.state = 'closed'; }]) {
    const w = world();
    const inner = w.get;
    let reads = 0;
    w.get = async p => {
      const res = await inner(p);
      if (p === `${ROOT}/pulls/7` && (reads += 1) === 2) move(res.body);
      return res;
    };
    assert.deepEqual((await collectEvidence(w)).reasons, ['revision_moved']);
  }
});

test('the GitHub adapter can only read allowlisted paths of one repository', async () => {
  const asked = [];
  const reader = createGitHubReader({ fullName: 'synthetic-org/synthetic-repo',
    get: async p => { asked.push(p); return { body: {}, observedAt: NOW }; } });
  assert.deepEqual(Object.keys(reader).sort(), ['calls', 'read', 'root']);
  for (const bad of ['/pulls/7/merge', '/pulls/7/reviews', '/pulls/7/requested_reviewers', '/actions/runs/8001/rerun',
    '/actions/runs/8001/cancel', '/dispatches', '/deployments', '/git/refs/heads/main', '/branches/main/protection',
    '/actions/secrets', '/pulls/7?x=1', `/git/commits/${HEAD}/../../../other/repo`]) {
    await assert.rejects(reader.read(ROOT + bad), /path_not_allowed/);
  }
  await assert.rejects(reader.read('/repos/other-org/other-repo/pulls/7'), /path_not_allowed/);
  await assert.rejects(reader.read(`https://example.invalid${ROOT}`), /path_not_allowed/);
  assert.deepEqual(asked, []);
});

test('collection makes zero mutations', async () => {
  const src = fs.readFileSync(path.join(here, 'evidence-collector.mjs'), 'utf8');
  assert.doesNotMatch(src, /writeFile|appendFile|createWriteStream|mkdir|rmSync|unlink|rename|copyFile|chmod|symlink/);
  assert.doesNotMatch(src, /child_process|spawn|execFile|\bexec\(|\bfetch\(|node:https?|node:net|import\(|process\.env|worker_threads/);
  assert.doesNotMatch(src, /\b(POST|PUT|PATCH|DELETE)\b|Authorization|[Tt]oken/);

  const freeze = v => { if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
  const tree = dir => fs.readdirSync(dir, { recursive: true }).sort().map(n => {
    const p = path.join(dir, n);
    return fs.statSync(p).isFile() ? `${n}:${digestOf(fs.readFileSync(p))}` : n;
  }).join('\n');
  const before = tree(here);
  const w = world();
  const asked = [];
  const inner = w.get;
  w.get = async p => { asked.push(p); return inner(p); };
  const snapshotOf = JSON.stringify([w.policy, w.r, w.observations, w.provenance]);
  freeze(w.policy); freeze(w.observations); freeze(w.provenance);
  assert.equal((await collectEvidence(w)).eligibleForReview, true);
  assert.equal(JSON.stringify([w.policy, w.r, w.observations, w.provenance]), snapshotOf);
  assert.equal(asked.length, 11);
  assert.ok(asked.every(p => p.startsWith(ROOT)));
  assert.equal(tree(here), before);
});

test('the report carries no synthetic secret and no raw identity', async () => {
  const [gh, rw, email] = SECRETS;
  const reports = [];
  reports.push(await collect(w => {
    w.pr.body = gh; w.pr.user.email = email; w.runs[0].conclusion = rw; w.runs[1].status = gh;
    w.reviews[0].submitted_at = `${iso(NOW - 600_000)} ${gh}`; w.reviews.push({ user: { login: email }, state: 'APPROVED', commit_id: HEAD, submitted_at: iso(NOW) });
    w.checks[0].output = { text: rw }; w.observations[0].note = gh; w.provenance.env = { TOKEN: rw };
  }));
  reports.push(await collect(w => { w.get = async () => { throw new Error(`401 ${gh} ${rw}`); }; }));
  reports.push(await collect(w => { w.pr.state = gh; w.pr.merge_commit_sha = rw; w.approvedDigest = gh; }));
  reports.push(await collect());
  const out = JSON.stringify(reports);
  for (const s of [...SECRETS, 'reviewer-two', 'dev-one', 'op-a', 'op-b']) assert.equal(out.includes(s), false, s);
  assert.equal(reports[0].eligibleForReview, false);
  assert.ok(reports[1].reasons.includes('unavailable_pull_request'));
});

test('the policy must sit outside the candidate and match its pin', async () => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus005-'));
  try {
    const policyBytes = fs.readFileSync(path.join(evidenceDir, 'pr-1449.policy.example.json'));
    const policyFile = path.join(outside, 'policy.json');
    fs.writeFileSync(policyFile, policyBytes);
    const args = o => Object.entries({ policy: policyFile, pin: digestOf(policyBytes), candidate: repoRoot,
      snapshot: path.join(evidenceDir, 'pr-1449.snapshot.json'), pr: '1449', now: '1', ...o }).flatMap(([k, v]) => [`--${k}`, v]);
    const reasons = async o => (await runCli(args(o))).reasons;
    assert.deepEqual(await reasons({ policy: path.join(evidenceDir, 'pr-1449.policy.example.json') }), ['policy_inside_candidate']);
    assert.deepEqual(await reasons({ pin: digestOf(Buffer.from('other')) }), ['policy_pin_mismatch']);
    assert.deepEqual(await reasons({ pin: 'latest' }), ['policy_pin_mismatch']);
    assert.deepEqual(await reasons({ snapshot: path.join(outside, 'missing.json') }), ['unreadable_input']);
    assert.deepEqual((await runCli(['--policy'])).reasons, ['bad_arguments']);

    // Historical example: PR 1449 as GitHub reported it after it merged.
    const snapshot = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'pr-1449.snapshot.json'), 'utf8'));
    const report = await runCli(args({ now: String(Date.parse(snapshot.capturedAt) + 1000) }));
    assert.equal(report.eligibleForReview, false);
    assert.deepEqual(report.reasons, ['base_moved', 'missing_approval', 'missing_artifact', 'pr_not_open',
      'provider_unobserved', 'test_merge_unavailable']);
    assert.deepEqual(report.subject, { repoId: 1250747668, pullRequest: 1449, state: 'closed',
      head: '411adb7bdb58af398cc16fc2d6c38691b9c2d70e', base: 'ef3f5f6366b1241dd5c8639cb9cf6808a20f6d2c',
      testMerge: 'c40f05fa9e86c8b27a8e53ff236f4aacb498ef17' });
    assert.deepEqual(report.runs.map(r => [r.workflowId, r.attempt, r.ranOn, r.conclusion]),
      [[326415858, 1, 'test_merge', 'success'], [326415859, 1, 'test_merge', 'success'], [470846250, 1, 'test_merge', 'success']]);
    assert.equal(JSON.stringify(report).includes('brandburrell2026/AForce-Command'), true);
    assert.equal(/"(by|path)":"brandburrell2026"/.test(JSON.stringify(report)), false);
  } finally { fs.rmSync(outside, { recursive: true, force: true }); }
});
