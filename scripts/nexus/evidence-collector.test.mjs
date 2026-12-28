import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { buildCapture } from './capture-revision.mjs';
import { collectEvidence, createGitHubReader, redact, runCli, snapshotTransport } from './evidence-collector.mjs';
import { createAttestationVerifier } from './attestation-verifier.mjs';
import { API_ORIGIN, LIVE_REPO, MAX_BYTES, liveGitHubTransport, transportMode } from './github-transport.mjs';

// Everything below is synthetic except the PR 1449 snapshot, which is a
// read-only capture of public metadata.
const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = path.resolve(here, '../..');
const evidenceDir = path.join(here, 'evidence');
const artifact = fs.readFileSync(path.join(evidenceDir, 'artifact.fixture.txt'));
const digestOf = b => `sha256:${createHash('sha256').update(b).digest('hex')}`;
const NOW = Date.parse('2026-12-01T12:00:00Z');
const iso = ms => new Date(ms).toISOString();
const [HEAD, BASE, MERGE, OTHER, PARENT] = ['a', 'b', 'c', 'd', 'e'].map(c => c.repeat(40));
const SYNTHETIC = 'synthetic-org/synthetic-repo';
const ROOT = `/repos/${SYNTHETIC}`;
/** Reasons other than the one every replay and test double carries. */
const blocking = report => report.reasons.filter(r => r !== 'not_live_evidence');
const SECRETS = ['ghp_SYNTHETIC0123456789abcdef', 'rw_Fe26.SYNTHETIC-railway-token', 'member@example.invalid'];
const RAILWAY = { provider: 'railway', account: 'acct-1', project: 'proj-1', service: 'svc-api',
  environment: 'env-prod', branch: 'main' };
const VERCEL = { provider: 'vercel', account: 'team-1', project: 'site-1', service: 'site-1',
  environment: 'production', branch: 'main' };
const BASELINE = { railway: { gitConnection: 'connected', settingsRevision: 'rev-41' },
  vercel: { gitConnection: 'disconnected', settingsRevision: 'rev-7' } };

/** A clean synthetic case. `change(w)` breaks one thing. */
// Synthetic attestations, signed by an in-memory mock authority whose keys
// were discarded, and the synthetic trust root that vouches for them.
const trustedRoot = fs.readFileSync(path.join(evidenceDir, 'trusted-root.fixture.json'));
const FX = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'attestations.fixture.json'), 'utf8')).bundles;
const ISSUER = 'https://token.actions.githubusercontent.com';
const ATTESTED = `/attestations/${digestOf(artifact)}?per_page=100`;
/** Replace what GitHub lists as attestations for the artifact. */
const attested = (w, ...names) => { w.r[ATTESTED] = { attestations: names.map(n => ({ bundle: structuredClone(FX[n]), repository_id: 9001 })) }; };

function world(change = () => {}, fullName = SYNTHETIC) {
  const run = (id, workflow, file) => ({ id, workflow_id: workflow, path: `.github/workflows/${file}`,
    event: 'push', status: 'completed', conclusion: 'success', run_attempt: 2, run_number: 40,
    head_sha: HEAD, head_repository: { id: 9001 }, run_started_at: iso(NOW - 600_000),
    updated_at: iso(NOW - 300_000) });
  const job = (id, name) => ({ id, name, status: 'completed', conclusion: 'success', run_attempt: 2, head_sha: HEAD });
  const check = j => ({ id: j.id, name: j.name, status: 'completed', conclusion: 'success', head_sha: HEAD,
    app: { slug: 'github-actions' } });
  const ci = [job(9101, 'typecheck'), job(9102, 'tests')];
  const nexus = [job(9103, 'nexus')];
  const row = t => ({ ...t, autoDeploy: 'disabled', previews: 'disabled', ...BASELINE[t.provider] });
  const w = {
    nowMs: NOW,
    prNumber: 7,
    policy: { v: 1, repo: { id: 9001, fullName }, baseBranch: 'main',
      maxAgeMs: 3_600_000, approvers: ['reviewer-two'], minApprovals: 1, builder: 'builder-1',
      attestation: { issuer: ISSUER, buildWorkflow: '.github/workflows/ci.yml', trustedRootDigest: digestOf(trustedRoot) },
      workflows: [{ id: 501, path: '.github/workflows/ci.yml', ranOn: 'exact_head', jobs: ['typecheck', 'tests'] },
        { id: 502, path: '.github/workflows/nexus.yml', ranOn: 'exact_head', jobs: ['nexus'] }],
      providers: [RAILWAY, VERCEL].map(t => ({ ...t, baseline: BASELINE[t.provider] })), observers: ['op-a', 'op-b'] },
    capturedAt: iso(NOW - 60_000),
    r: {
      '': { id: 9001, full_name: fullName },
      '/pulls/7': { number: 7, state: 'open', draft: false, mergeable: true, merge_commit_sha: MERGE,
        user: { login: 'dev-one' }, head: { sha: HEAD, ref: 'feature', repo: { id: 9001 } },
        base: { sha: BASE, ref: 'main', repo: { id: 9001 } } },
      '/pulls/7/reviews?per_page=100': [{ user: { login: 'reviewer-two' }, state: 'APPROVED', commit_id: HEAD,
        submitted_at: iso(NOW - 600_000) }],
      '/pulls/7/commits?per_page=100': [{ sha: HEAD, author: { login: 'dev-one' }, committer: { login: 'dev-one' } }],
      [`/git/commits/${MERGE}`]: { sha: MERGE, parents: [{ sha: BASE }, { sha: HEAD }], committer: { date: iso(NOW - 900_000) } },
      '/branches/main': { name: 'main', commit: { sha: BASE } },
      [`/git/commits/${HEAD}`]: { sha: HEAD, parents: [{ sha: PARENT }] },
      [ATTESTED]: { attestations: [{ bundle: structuredClone(FX.build), repository_id: 9001 }] },
      '/actions/runs/8001/artifacts?per_page=100': { total_count: 0, artifacts: [] },
      [`/actions/runs?head_sha=${HEAD}&per_page=100`]: { workflow_runs: [run(8001, 501, 'ci.yml'), run(8002, 502, 'nexus.yml')] },
      '/actions/runs/8001/attempts/2/jobs?per_page=100': { jobs: ci },
      '/actions/runs/8002/attempts/2/jobs?per_page=100': { jobs: nexus },
      [`/commits/${HEAD}/check-runs?per_page=100`]: { check_runs: [...ci, ...nexus].map(check) },
    },
    artifactBytes: artifact,
    trustedRootBytes: trustedRoot,
    approvedDigest: digestOf(artifact),
    provenance: { subject: digestOf(artifact), builder: 'builder-1',
      source: { repo: 9001, commit: HEAD, kind: 'exact_head' }, run: { workflowId: 501, runId: 8001, attempt: 2 } },
    capture: { v: 1, kind: 'nexus-revision-capture', repositoryId: 9001, event: 'push', pullRequest: null,
      checkoutSha: HEAD, parents: [PARENT], workflowPath: '.github/workflows/nexus.yml', workflowSha: HEAD,
      runId: 8002, runAttempt: 2, artifactDigest: digestOf(artifact) },
    observations: ['op-a', 'op-b'].map(observer => ({ observer, observedAt: NOW - 120_000, status: 'observed',
      targets: [row(RAILWAY), row(VERCEL)] })),
  };
  w.pr = w.r['/pulls/7'];
  w.runs = w.r[`/actions/runs?head_sha=${HEAD}&per_page=100`].workflow_runs;
  w.ciJobs = ci;
  w.checks = w.r[`/commits/${HEAD}/check-runs?per_page=100`].check_runs;
  w.reviews = w.r['/pulls/7/reviews?per_page=100'];
  change(w);
  w.responses = Object.fromEntries(Object.entries(w.r).map(([k, v]) => [`/repos/${fullName}${k}`, v]));
  // `gone` lists routes where GitHub answers "404 Not Found", as opposed to giving no answer.
  w.notFound = (w.gone ?? []).map(k => `/repos/${fullName}${k}`);
  w.get = w.get ?? snapshotTransport({ capturedAt: w.capturedAt, responses: w.responses, notFound: w.notFound });
  return w;
}
const collect = change => collectEvidence(world(change));

/** The clean case, but required to run on the test merge, as pull_request runs do. */
const onTestMerge = w => {
  for (const wf of w.policy.workflows) wf.ranOn = 'test_merge';
  for (const r of w.runs) r.event = 'pull_request';
  w.provenance.source = { repo: 9001, commit: MERGE, kind: 'test_merge' };
  Object.assign(w.capture, { event: 'pull_request', pullRequest: 7, checkoutSha: MERGE, workflowSha: MERGE,
    parents: [BASE, HEAD] });
  // Nothing attests these runs: the Mission 005 and 006 position.
  attested(w);
};
/** The same, with a verifiable attestation issued to each run for the test merge commit. */
const onAttestedTestMerge = w => { onTestMerge(w); attested(w, 'mergeCi', 'mergeNexus'); };
const otherBytes = Buffer.from('altered fixture bytes\n');
const tamper = (w, at) => {
  attested(w, 'build');
  const b = w.r[ATTESTED].attestations[0].bundle;
  if (at === 'payload') {
    const s = JSON.parse(Buffer.from(b.dsseEnvelope.payload, 'base64'));
    s.subject[0].name = 'renamed';
    b.dsseEnvelope.payload = Buffer.from(JSON.stringify(s)).toString('base64');
  } else {
    const sig = Buffer.from(b.dsseEnvelope.signatures[0].sig, 'base64');
    sig[sig.length - 1] ^= 1;
    b.dsseEnvelope.signatures[0].sig = sig.toString('base64');
  }
};

test('clean synthetic case has no blocking reason, and a replay is still never eligible', async () => {
  const report = await collect();
  assert.deepEqual(report.reasons, ['not_live_evidence']);
  assert.equal(report.mode, 'replay');
  assert.equal(report.eligibleForReview, false);
  assert.deepEqual(report.unverified, []);
  assert.equal(report.eligibility, 'review_only');
  assert.match(report.notice, /approves and authorizes nothing/);
  assert.deepEqual(report.subject, { repoId: 9001, pullRequest: 7, state: 'open', head: HEAD, base: BASE, testMerge: MERGE });
  assert.deepEqual(report.runs.map(r => [r.workflowId, r.runId, r.attempt, r.ranOn, r.conclusion]),
    [[501, 8001, 2, 'exact_head', 'success'], [502, 8002, 2, 'exact_head', 'success']]);
  assert.deepEqual(report.runs.map(r => r.linkage), ['head_sha', 'head_sha']);
  assert.deepEqual(report.approvals, [{ by: redact('reviewer-two'), on: HEAD, at: iso(NOW - 600_000) }]);
  assert.equal(report.artifact.computed, digestOf(artifact));
  assert.equal(report.sources.length, 16);
  // Build proof and test proof are reported separately.
  assert.deepEqual(report.buildProof, { state: 'verified', verifier: 'sigstore', workflow: '.github/workflows/ci.yml',
    runId: 8001, attempt: 2, revisionKind: 'exact_head', revision: HEAD, signedAt: iso(NOW - 360_000) });
  assert.deepEqual(report.testProof, { state: 'verified', required: 2, passed: 2, linkage: 'head_sha' });
  assert.deepEqual(report.inventory, [
    { kind: 'attestations', subject: digestOf(artifact), state: 'present', answer: 'listed', listed: 1, trusted: 1 },
    { kind: 'run_artifacts', runId: 8001, state: 'missing', answer: 'empty', listed: 0, trusted: 0 }]);
  // The capture is recorded as the candidate's own statement, matched against GitHub.
  assert.deepEqual(report.revision, { kind: 'exact_head', checkout: HEAD, parents: [PARENT], runId: 8002, attempt: 2,
    statedBy: 'candidate_unsigned', agreesWithGitHub: true, linkage: 'head_sha' });
  assert.deepEqual(report.checks.map(c => [c.name, c.conclusion, c.ok]),
    [['typecheck', 'success', true], ['tests', 'success', true], ['nexus', 'success', true]]);
  assert.deepEqual(report.evidenceAgeMs, { newest: 60_000, oldest: 120_000 });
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
  ['ran on the test merge, not the head', w => { w.runs[0].event = 'pull_request'; }, 'wrong_revision_kind'],
  ['test-merge run cannot be tied to the test merge', onTestMerge, 'test_merge_linkage_unverified'],
  ['green checks from before the base moved', w => { onTestMerge(w); w.runs[0].run_started_at = iso(NOW - 1_000_000); }, 'ci_predates_test_merge'],
  ['no start time to compare with the test merge', w => { onTestMerge(w); delete w.runs[0].run_started_at; }, 'ci_predates_test_merge'],
  ['test merge carries no date', w => { onTestMerge(w); delete w.r[`/git/commits/${MERGE}`].committer; }, 'ci_predates_test_merge'],
  // CI revision capture: an unsigned candidate statement, compared and never trusted
  ['no revision capture', w => { delete w.capture; }, 'missing_revision_capture'],
  ['capture that asserts it is verified', w => { w.capture.verified = true; }, 'bad_revision_capture'],
  ['capture carrying its own signature', w => { w.capture.signature = 'c2lnbmVk'; }, 'bad_revision_capture'],
  ['capture asserting a linkage', w => { onTestMerge(w); w.capture.linkage = 'verified'; }, 'bad_revision_capture'],
  ['capture of another checkout', w => { w.capture.checkoutSha = OTHER; }, 'capture_wrong_checkout'],
  ['capture with another parent', w => { w.capture.parents = [OTHER]; }, 'capture_parent_mismatch'],
  ['capture with an extra parent', w => { w.capture.parents = [PARENT, OTHER]; }, 'capture_parent_mismatch'],
  ['test merge parents in the other order', w => { onTestMerge(w); w.capture.parents = [HEAD, BASE]; }, 'capture_parent_mismatch'],
  ['test merge on a changed base', w => { onTestMerge(w); w.capture.parents = [OTHER, HEAD]; }, 'capture_parent_mismatch'],
  ['GitHub records the merge on another base', w => { onTestMerge(w); w.r[`/git/commits/${MERGE}`].parents[0].sha = OTHER; }, 'capture_parent_mismatch'],
  ['capture from an old green attempt', w => { w.capture.runAttempt = 1; }, 'capture_not_latest_run'],
  ['capture from an old green run', w => { w.capture.runId = 7990; }, 'capture_not_latest_run'],
  ['a newer run supersedes the captured green one', w => { w.runs.push({ ...w.runs[1], id: 8010, run_number: 41, run_attempt: 1 }); }, 'capture_not_latest_run'],
  ['capture from another workflow file', w => { w.capture.workflowPath = '.github/workflows/other.yml'; }, 'capture_substituted_workflow'],
  ['capture from a workflow at another revision', w => { w.capture.workflowSha = OTHER; }, 'capture_substituted_workflow'],
  ['capture of a substituted artifact', w => { w.capture.artifactDigest = digestOf(Buffer.from('other')); }, 'capture_artifact_mismatch'],
  ['capture from another repository', w => { w.capture.repositoryId = 9002; }, 'capture_wrong_repository'],
  ['capture of a test merge where the head is required', w => { w.capture.event = 'pull_request'; }, 'capture_wrong_revision_kind'],
  ['capture for another pull request', w => { onTestMerge(w); w.capture.pullRequest = 8; }, 'capture_wrong_pull_request'],
  ['GitHub cannot confirm the checkout commit', w => { delete w.r[`/git/commits/${HEAD}`]; }, 'unavailable_checkout_commit'],
  ['required job listed twice', w => { w.ciJobs.push({ ...w.ciJobs[1] }); }, 'duplicate_check'],
  ['required job listed twice, second one failed', w => { w.ciJobs.push({ ...w.ciJobs[1], id: 9199, conclusion: 'failure' }); }, 'duplicate_check'],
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
  ['built from another commit than it claims', w => { w.provenance.source.commit = MERGE; }, 'provenance_wrong_revision'],
  ['head build relabelled as a test-merge build', w => { w.provenance.source = { repo: 9001, commit: MERGE, kind: 'test_merge' }; }, 'provenance_wrong_revision_kind'],
  ['test-merge build relabelled as a head build', w => { onTestMerge(w); w.provenance.source = { repo: 9001, commit: HEAD, kind: 'exact_head' }; }, 'provenance_wrong_revision_kind'],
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
  ['target repeated with previews on (found in review)', w => { for (const o of w.observations) o.targets.push({ ...o.targets[1], previews: 'enabled' }); }, 'conflicting_provider_target'],
  ['target repeated with automatic deployment on', w => { w.observations[0].targets.unshift({ ...w.observations[0].targets[0], autoDeploy: 'enabled' }); }, 'conflicting_provider_target'],
  ['target repeated identically', w => { w.observations[1].targets.push({ ...w.observations[1].targets[0] }); }, 'conflicting_provider_target'],
  ['Vercel repository reconnected', w => { for (const o of w.observations) o.targets[1].gitConnection = 'connected'; }, 'provider_reconnected'],
  ['one observer sees Vercel reconnected', w => { w.observations[1].targets[1].gitConnection = 'connected'; }, 'provider_reconnected'],
  ['Railway settings changed', w => { for (const o of w.observations) o.targets[0].settingsRevision = 'rev-42'; }, 'provider_changed'],
  ['Railway repository disconnected', w => { w.observations[0].targets[0].gitConnection = 'disconnected'; }, 'provider_changed'],
  ['Git connection not stated', w => { delete w.observations[0].targets[1].gitConnection; }, 'provider_target_unobserved'],
  ['settings revision not stated', w => { delete w.observations[1].targets[0].settingsRevision; }, 'provider_target_unobserved'],
  ['production deployment not stated', w => { delete w.observations[0].targets[0].autoDeploy; }, 'provider_target_unobserved'],
  ['policy without a provider baseline', w => { delete w.policy.providers[0].baseline; }, 'bad_policy'],
  ['a target nobody approved', w => { w.observations[0].targets.push({ ...w.observations[0].targets[0], service: 'svc-new' }); }, 'unexpected_provider_target'],
  // NEXUS 007: attestations, checked by the sigstore verifier under the pinned synthetic root
  ['GitHub answers not found, which does not confirm absence', w => { delete w.r[ATTESTED]; w.gone = [ATTESTED]; }, 'build_attestation_inaccessible'],
  // Correctly signed by the right run for the right bytes, but not build provenance
  ['signed SBOM offered as build proof', w => attested(w, 'sbom'), 'attestation_wrong_predicate_type'],
  ['signed SBOM carries no provenance', w => attested(w, 'sbom'), 'attestation_provenance_unbound'],
  ['older provenance version', w => attested(w, 'otherPredicateType'), 'attestation_wrong_predicate_type'],
  ['older statement version', w => attested(w, 'oldStatementType'), 'attestation_wrong_statement_type'],
  ['provenance with nothing in it', w => attested(w, 'emptyProvenance'), 'attestation_provenance_unbound'],
  ['provenance naming another run', w => attested(w, 'provenanceOtherRun'), 'attestation_provenance_unbound'],
  ['provenance naming another builder', w => attested(w, 'provenanceOtherBuilder'), 'attestation_provenance_unbound'],
  ['provenance naming another workflow', w => attested(w, 'provenanceOtherWorkflow'), 'attestation_provenance_unbound'],
  ['provenance naming another commit', w => attested(w, 'provenanceOtherCommit'), 'attestation_provenance_unbound'],
  ['provenance of another build type', w => attested(w, 'provenanceOtherBuildType'), 'attestation_provenance_unbound'],
  ['unrelated attestations only, several of them', w => attested(w, 'sbom', 'emptyProvenance', 'oldStatementType'), 'attestation_wrong_predicate_type'],
  ['attestation list is empty', w => attested(w), 'build_attestation_missing'],
  ['unsigned provenance offered in place of an attestation', w => { attested(w); w.provenance.signature = 'c2lnbmVk'; }, 'build_attestation_missing'],
  ['attestation API gives no answer', w => { delete w.r[ATTESTED]; }, 'build_attestation_inaccessible'],
  ['attestation listing malformed', w => { w.r[ATTESTED] = { attestations: 'none' }; }, 'build_attestation_inaccessible'],
  ['attestation row without a bundle', w => { w.r[ATTESTED] = { attestations: [{ bundle: null, bundle_url: 'https://example.invalid/b' }] }; }, 'attestation_rejected'],
  ['attestation offered for altered bytes', w => { w.artifactBytes = otherBytes; w.approvedDigest = digestOf(otherBytes); w.r[`/attestations/${digestOf(otherBytes)}?per_page=100`] = w.r[ATTESTED]; }, 'attestation_wrong_subject'],
  ['attestation that names other bytes', w => attested(w, 'wrongSubject'), 'attestation_wrong_subject'],
  ['attestation with an altered statement', w => tamper(w, 'payload'), 'attestation_rejected'],
  ['attestation with an altered signature', w => tamper(w, 'signature'), 'attestation_rejected'],
  ['attestation signed under an unknown root', w => attested(w, 'untrustedRoot'), 'attestation_rejected'],
  ['attestation from another issuer', w => attested(w, 'wrongIssuer'), 'attestation_wrong_issuer'],
  ['attestation from another workflow', w => attested(w, 'wrongBuilder'), 'attestation_wrong_builder'],
  ['attestation from another repository', w => attested(w, 'wrongRepository'), 'attestation_wrong_repository'],
  ['attestation for another commit', w => attested(w, 'wrongRevision'), 'attestation_wrong_revision'],
  ['attestation from a workflow at another revision', w => attested(w, 'wrongRevision'), 'attestation_wrong_workflow_revision'],
  ['attestation from another event', w => attested(w, 'wrongEvent'), 'attestation_wrong_event'],
  ['attestation from an old attempt', w => attested(w, 'oldAttempt'), 'attestation_not_latest_run'],
  ['attestation from an attempt since superseded', w => { for (const r of w.runs) r.run_attempt = 3; }, 'attestation_not_latest_run'],
  ['stale attestation', w => attested(w, 'stale'), 'stale_attestation'],
  ['no trust root supplied', w => { delete w.trustedRootBytes; }, 'missing_trust_root'],
  ['trust root other than the pinned one', w => { w.trustedRootBytes = Buffer.from(trustedRoot.toString().replace('sigstore.mock', 'sigstore.mock2')); }, 'trust_root_pin_mismatch'],
  ['pinned trust root is unreadable', w => { w.trustedRootBytes = Buffer.from('not json'); w.policy.attestation.trustedRootDigest = digestOf(w.trustedRootBytes); }, 'bad_trust_root'],
  ['pinned trust root trusts nobody', w => { w.trustedRootBytes = Buffer.from('{}'); w.policy.attestation.trustedRootDigest = digestOf(w.trustedRootBytes); }, 'attestation_rejected'],
  ['policy without attestation rules', w => { delete w.policy.attestation; }, 'bad_policy'],
  ['policy whose build workflow is not a required workflow', w => { w.policy.attestation.buildWorkflow = '.github/workflows/other.yml'; }, 'bad_policy'],
  ['policy with a loose issuer', w => { w.policy.attestation.issuer = 'token.actions.githubusercontent.com'; }, 'bad_policy'],
  ['test merge attested for one workflow only', w => { onTestMerge(w); attested(w, 'mergeCi'); }, 'test_merge_linkage_unverified'],
  ['test merge runs attested for the head instead', w => { onTestMerge(w); attested(w, 'build'); }, 'test_merge_linkage_unverified'],
  ['attested test merge, then the base changed', w => { onAttestedTestMerge(w); w.pr.merge_commit_sha = OTHER; w.r[`/git/commits/${OTHER}`] = { sha: OTHER, parents: [{ sha: BASE }, { sha: HEAD }], committer: { date: iso(NOW - 900_000) } }; }, 'attestation_wrong_revision'],
  ['attested test merge whose parents are reversed', w => { onAttestedTestMerge(w); w.r[`/git/commits/${MERGE}`].parents.reverse(); }, 'test_merge_not_head_on_base'],
  ['attested test merge, base branch moved', w => { onAttestedTestMerge(w); w.r['/branches/main'].commit.sha = OTHER; }, 'base_moved'],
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
    assert.deepEqual(blocking(await collectEvidence(w)), ['revision_moved']);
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
  const net = fs.readFileSync(path.join(here, 'github-transport.mjs'), 'utf8');
  assert.doesNotMatch(net, /node:fs|node:child_process|spawn|process\.env|import\(|\b(POST|PUT|PATCH|DELETE)\b|[Aa]uthorization|[Cc]ookie:|[Tt]oken/);
  assert.equal(net.match(/doFetch\(/g).length, 1);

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
  assert.deepEqual(blocking(await collectEvidence(w)), []);
  assert.equal(JSON.stringify([w.policy, w.r, w.observations, w.provenance]), snapshotOf);
  assert.equal(asked.length, 14);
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
    assert.deepEqual(await reasons({ live: 'yes' }), ['bad_arguments']);
    assert.deepEqual(await reasons({ snapshot: undefined }).catch(() => ['bad_arguments']), ['bad_arguments']);

    // Historical example: PR 1449 as GitHub reported it after it merged.
    const snapshot = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'pr-1449.snapshot.json'), 'utf8'));
    const report = await runCli(args({ now: String(Date.parse(snapshot.capturedAt) + 1000) }));
    assert.equal(report.eligibleForReview, false);
    assert.equal(report.mode, 'replay');
    assert.deepEqual(report.reasons, ['base_moved', 'ci_predates_test_merge', 'missing_approval', 'missing_artifact',
      'missing_revision_capture', 'not_live_evidence', 'pr_not_open', 'provider_unobserved', 'test_merge_linkage_unverified', 'test_merge_unavailable']);
    assert.deepEqual(report.unverified, ['test_merge_linkage']);
    assert.deepEqual(report.subject, { repoId: 1250747668, pullRequest: 1449, state: 'closed',
      head: '411adb7bdb58af398cc16fc2d6c38691b9c2d70e', base: 'ef3f5f6366b1241dd5c8639cb9cf6808a20f6d2c',
      testMerge: 'c40f05fa9e86c8b27a8e53ff236f4aacb498ef17' });
    assert.deepEqual(report.runs.map(r => [r.workflowId, r.attempt, r.ranOn, r.conclusion]),
      [[326415858, 1, 'test_merge', 'success'], [326415859, 1, 'test_merge', 'success'], [470846250, 1, 'test_merge', 'success']]);
    assert.equal(JSON.stringify(report).includes('brandburrell2026/AForce-Command'), true);
    assert.equal(/"(by|path)":"brandburrell2026"/.test(JSON.stringify(report)), false);
  } finally { fs.rmSync(outside, { recursive: true, force: true }); }
});

// ── live transport, exercised with a mocked fetch only ───────────────

const DATE = new Date(NOW - 2000).toUTCString();
/** A fetch double over the clean case, served as if by the fixed live repository. */
// The double stands in for the real repository: GitHub answers "not found"
// for attestations, which does not confirm absence, so its clean case stops
// at the build proof as inaccessible.
const liveBlocking = report => blocking(report).filter(r => r !== 'build_attestation_inaccessible');
function mock(change, reply) {
  const w = world(x => { delete x.r[ATTESTED]; change?.(x); }, LIVE_REPO);
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const p = url.slice(API_ORIGIN.length);
    const custom = reply?.(p, calls.length);
    if (custom) return custom;
    if (!Object.hasOwn(w.responses, p)) return new Response('{"message":"Not Found"}', { status: 404, headers: { 'content-type': 'application/json', date: DATE } });
    return new Response(JSON.stringify(w.responses[p]), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', date: DATE } });
  };
  w.get = liveGitHubTransport({ fetchImpl, now: () => NOW - 1000 });
  return { w, calls };
}
const json = (body, o = {}) => new Response(JSON.stringify(body), { status: 200, ...o,
  headers: { 'content-type': 'application/json', date: DATE, ...o.headers } });

test('live transport sends only credential-free GETs to api.github.com for the fixed repository', async () => {
  const { w, calls } = mock();
  const report = await collectEvidence(w);
  assert.equal(report.mode, 'test_double');
  assert.deepEqual(report.reasons, ['build_attestation_inaccessible', 'not_live_evidence']);
  assert.deepEqual(report.inventory[0], { kind: 'attestations', subject: digestOf(artifact), state: 'inaccessible',
    answer: 'not_found_unconfirmed', listed: 0, trusted: 0 });
  assert.equal(calls.length, 14);
  for (const { url, init } of calls) {
    assert.ok(url.startsWith(`https://api.github.com/repos/${LIVE_REPO}`), url);
    assert.deepEqual([init.method, init.redirect, init.credentials, init.body], ['GET', 'error', 'omit', undefined]);
    assert.deepEqual(Object.keys(init.headers).sort(), ['accept', 'user-agent', 'x-github-api-version']);
    assert.ok(init.signal instanceof AbortSignal);
  }
  // GitHub answered "not found" for attestations, so that one source carries no capture time.
  for (const s of report.sources.filter(x => !['provider_observation', 'attestations'].includes(x.kind))) assert.equal(s.observedAt, NOW - 1000);
});

test('live transport refuses unsupported routes before any request', async () => {
  const { w, calls } = mock();
  const root = `/repos/${LIVE_REPO}`;
  for (const p of [`${root}/pulls/7/merge`, `${root}/pulls/7/reviews`, `${root}/actions/runs/8001/rerun`, `${root}/dispatches`,
    `${root}/deployments`, `${root}/actions/secrets`, `${root}/contents/package.json`, `${root}/git/refs/heads/main`,
    `${ROOT}/pulls/7`, '/user', '/repos/brandburrell2026/AForce-Command-fork/pulls/7', `https://example.invalid${root}`,
    `${root}/pulls/7#x`, `${root}/pulls/7?access=1`, `@evil.invalid${root}`, undefined]) {
    await assert.rejects(w.get(p), /path_not_allowed/);
  }
  assert.equal(calls.length, 0);
  // A policy naming another repository gets nothing from the live transport.
  const other = world();
  other.get = w.get;
  const report = await collectEvidence(other);
  assert.ok(report.reasons.includes('unavailable_pull_request'));
  assert.equal(calls.length, 0);
});

test('live transport treats redirects, errors, odd bodies and slow or large responses as unavailable', async () => {
  const pulls = p => p.endsWith('/pulls/7');
  const big = 'x'.repeat(MAX_BYTES + 1);
  const cases = {
    redirect_status: p => pulls(p) && new Response('', { status: 302, headers: { location: 'https://example.invalid/', date: DATE } }),
    redirected: p => pulls(p) && Object.defineProperty(json({}), 'redirected', { value: true }),
    other_final_url: p => pulls(p) && Object.defineProperty(json({}), 'url', { value: 'https://example.invalid/x' }),
    rate_limited: p => pulls(p) && json({ message: 'rate limit' }, { status: 403 }),
    server_error: p => pulls(p) && json({}, { status: 503 }),
    not_json_type: p => pulls(p) && new Response('<html>', { status: 200, headers: { 'content-type': 'text/html', date: DATE } }),
    not_json_body: p => pulls(p) && new Response('<html>', { status: 200, headers: { 'content-type': 'application/json', date: DATE } }),
    declared_too_large: p => pulls(p) && json({}, { headers: { 'content-length': String(MAX_BYTES + 1) } }),
    streamed_too_large: p => pulls(p) && json({ pad: big }),
    stale_capture: p => pulls(p) && json({}, { headers: { date: new Date(NOW - 3_600_000).toUTCString() } }),
    no_server_time: p => pulls(p) && new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
    timeout: p => { if (pulls(p)) throw new DOMException('timed out', 'TimeoutError'); },
    network_down: () => { throw new TypeError(`fetch failed ${SECRETS[0]}`); },
  };
  for (const [label, reply] of Object.entries(cases)) {
    const { w } = mock(undefined, reply);
    const report = await collectEvidence(w);
    assert.ok(report.reasons.includes('unavailable_pull_request'), `${label}: ${report.reasons}`);
    assert.equal(report.eligibleForReview, false);
    assert.equal(JSON.stringify(report).includes(SECRETS[0]), false);
  }
  // One later source failing is enough, and a stale or unavailable provider still blocks.
  const jobsDown = await collectEvidence(mock(undefined, p => p.includes('/jobs?') && json({}, { status: 502 })).w);
  assert.ok(jobsDown.reasons.includes('unavailable_jobs'));
  const provider = await collectEvidence(mock(w => { w.observations[0].status = 'unavailable'; w.observations[0].targets = []; }).w);
  assert.deepEqual(liveBlocking(provider), ['provider_unavailable', 'provider_unobserved']);
  const staleProvider = await collectEvidence(mock(w => { w.observations[1].observedAt = NOW - 4_000_000; }).w);
  assert.deepEqual(liveBlocking(staleProvider), ['provider_unobserved', 'stale_observation']);
});

test('a replay or a test double can never be reported as live', async () => {
  assert.equal(transportMode(liveGitHubTransport()), 'live');
  assert.equal(transportMode(liveGitHubTransport({ fetchImpl: async () => json({}) })), 'test_double');
  const replay = snapshotTransport({ capturedAt: iso(NOW), responses: {}, mode: 'live', live: true });
  replay.live = true;
  replay.mode = 'live';
  for (const forged of [replay, Object.assign(async () => ({}), { mode: 'live' }), liveGitHubTransport.bind(null), undefined]) {
    assert.equal(transportMode(forged), 'replay');
  }
  // A snapshot that claims to be live, replaying a clean case, is still a replay.
  const w = world();
  w.get = snapshotTransport({ capturedAt: w.capturedAt, responses: w.responses, mode: 'live', verified: true });
  const report = await collectEvidence(w);
  assert.deepEqual([report.mode, report.eligibleForReview, report.reasons], ['replay', false, ['not_live_evidence']]);
  // Wrapping the real transport loses its standing too.
  const real = liveGitHubTransport();
  assert.equal(transportMode(async p => real(p)), 'replay');
});

// ── Mission 006: revision capture ────────────────────────────────────

test('a consistent capture of a test merge is recorded but does not lift the block', async () => {
  const report = await collect(onTestMerge);
  assert.deepEqual(blocking(report), ['build_attestation_missing', 'test_merge_linkage_unverified']);
  assert.deepEqual(report.unverified, ['test_merge_linkage']);
  assert.deepEqual(report.revision, { kind: 'test_merge', checkout: MERGE, parents: [BASE, HEAD], runId: 8002, attempt: 2,
    statedBy: 'candidate_unsigned', agreesWithGitHub: true, linkage: 'unverified' });
  assert.equal(report.eligibleForReview, false);
});

test('a capture is worth nothing without GitHub metadata, and a closed replay stays blocked', async () => {
  // Every GitHub read fails; the capture, artifact and observations are all "clean".
  const alone = await collect(w => { w.get = async () => { throw new Error('down'); }; });
  assert.equal(alone.eligibleForReview, false);
  assert.ok(alone.reasons.includes('unavailable_pull_request'));
  assert.equal(alone.revision, null);
  // A capture cannot stand in for one source either.
  const partial = await collect(w => { delete w.r[`/actions/runs?head_sha=${HEAD}&per_page=100`]; });
  assert.ok(['unavailable_workflow_runs', 'capture_substituted_workflow'].every(r => partial.reasons.includes(r)));
  // A merged, closed pull request replayed with a matching capture.
  const closed = await collect(w => { w.pr.state = 'closed'; w.pr.merged = true; });
  assert.deepEqual(closed.reasons, ['not_live_evidence', 'pr_not_open']);
  assert.equal(closed.eligibleForReview, false);
});

test('the capture script reports the real checkout and ordered parents, unsigned', () => {
  const env = { GITHUB_REPOSITORY_ID: '9001', GITHUB_EVENT_NAME: 'pull_request', GITHUB_REF: 'refs/pull/7/merge',
    GITHUB_WORKFLOW_REF: 'synthetic-org/synthetic-repo/.github/workflows/nexus.yml@refs/pull/7/merge',
    GITHUB_WORKFLOW_SHA: MERGE, GITHUB_RUN_ID: '8002', GITHUB_RUN_ATTEMPT: '2' };
  const commitObject = `tree ${OTHER}\nparent ${BASE}\nparent ${HEAD}\nauthor x <x@example.invalid> 1 +0000\n\nsubject\n\nparent ${OTHER}\n`;
  const capture = buildCapture({ headSha: MERGE, commitObject, env, artifactBytes: artifact });
  assert.deepEqual(capture, { v: 1, kind: 'nexus-revision-capture', repositoryId: 9001, event: 'pull_request',
    pullRequest: 7, checkoutSha: MERGE, parents: [BASE, HEAD], workflowPath: '.github/workflows/nexus.yml',
    workflowSha: MERGE, runId: 8002, runAttempt: 2, artifactDigest: digestOf(artifact) });
  assert.equal(buildCapture({ headSha: HEAD, commitObject: `tree ${OTHER}\nparent ${PARENT}\n\nx`, artifactBytes: artifact,
    env: { ...env, GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/main' } }).pullRequest, null);
  for (const broken of [{ GITHUB_RUN_ID: '' }, { GITHUB_EVENT_NAME: 'pull_request_target' }, { GITHUB_WORKFLOW_SHA: 'main' },
    { GITHUB_WORKFLOW_REF: 'x' }, { GITHUB_REPOSITORY_ID: 'name' }]) {
    assert.throws(() => buildCapture({ headSha: MERGE, commitObject, env: { ...env, ...broken }, artifactBytes: artifact }), /incomplete_capture/);
  }

  // Run it for real in this checkout with a synthetic Actions environment.
  const script = path.join(here, 'capture-revision.mjs');
  const out = execFileSync(process.execPath, [script], { cwd: repoRoot, encoding: 'utf8',
    env: { PATH: process.env.PATH, ...env, [SECRETS[0].slice(0, 3).toUpperCase() + '_SYNTHETIC']: SECRETS[0] } });
  assert.match(out, /^NEXUS-REVISION-CAPTURE \{.*\}\n$/);
  const real = JSON.parse(out.slice('NEXUS-REVISION-CAPTURE '.length));
  const git = (...a) => execFileSync('git', a, { cwd: repoRoot, encoding: 'utf8' }).trim();
  assert.equal(real.checkoutSha, git('rev-parse', 'HEAD'));
  assert.deepEqual(real.parents, git('cat-file', '-p', 'HEAD').split('\n\n')[0].split('\n').filter(l => l.startsWith('parent ')).map(l => l.slice(7)));
  assert.equal(real.artifactDigest, digestOf(artifact));
  assert.equal(out.includes(SECRETS[0]), false);
  assert.deepEqual(Object.keys(real).filter(k => /sign|verif|trust|approv|token/i.test(k)), []);

  const src = fs.readFileSync(script, 'utf8');
  assert.doesNotMatch(src, /writeFile|appendFile|mkdir|rmSync|unlink|fetch\(|node:https?|node:net|import\(|GITHUB_TOKEN|ACTIONS_/);
  assert.deepEqual(src.match(/git\('[a-z-]+'/g), ["git('rev-parse'", "git('cat-file'"]);
});

test('collection consumes no approval and touches no production artifact', () => {
  for (const f of ['evidence-collector.mjs', 'github-transport.mjs', 'capture-revision.mjs']) {
    const src = fs.readFileSync(path.join(here, f), 'utf8');
    assert.doesNotMatch(src, /reservation-store|simulate\.mjs|release-gate|release-preflight|reserve\(|complete\(|reconcile\(/);
    assert.doesNotMatch(src, /railway\.app|vercel\.com|replit|expo\.dev|DATABASE_URL/i);
  }
  assert.deepEqual(fs.readdirSync(evidenceDir).sort(),
    ['artifact.fixture.txt', 'attestations.fixture.json', 'make-attestation-fixture.mjs',
      'pr-1449.policy.example.json', 'pr-1449.snapshot.json', 'trusted-root.fixture.json']);
});

// ── Mission 007: attestations, build proof and test proof ─────────────

test('an attested test merge is linked by the verifier, never by the candidate', async () => {
  const report = await collect(onAttestedTestMerge);
  assert.deepEqual(blocking(report), []);
  assert.equal(report.eligibleForReview, false);
  assert.deepEqual(report.unverified, []);
  assert.deepEqual(report.runs.map(r => [r.runId, r.ranOn, r.linkage]),
    [[8001, 'test_merge', 'authenticated'], [8002, 'test_merge', 'authenticated']]);
  assert.equal(report.revision.linkage, 'authenticated');
  assert.deepEqual(report.testProof, { state: 'verified', required: 2, passed: 2, linkage: 'authenticated' });
  assert.deepEqual([report.buildProof.state, report.buildProof.revisionKind, report.buildProof.revision],
    ['verified', 'test_merge', MERGE]);

  // The same runs with the capture and unsigned provenance but no attestation: blocked as before.
  const bare = await collect(onTestMerge);
  assert.deepEqual(blocking(bare), ['build_attestation_missing', 'test_merge_linkage_unverified']);
  assert.deepEqual(bare.runs.map(r => r.linkage), ['unverified', 'unverified']);
  assert.equal(bare.testProof.state, 'unverified');
  // A run that predates the merge commit is still ruled out when nothing attests it.
  const early = await collect(w => { onTestMerge(w); w.runs[0].run_started_at = iso(NOW - 1_000_000); });
  assert.ok(early.reasons.includes('ci_predates_test_merge'));
});

test('build proof and test proof are separate, and neither stands in for the other', async () => {
  const builtNotTested = await collect(w => { w.ciJobs[1].conclusion = 'failure'; });
  assert.equal(builtNotTested.buildProof.state, 'verified');
  assert.deepEqual(builtNotTested.testProof, { state: 'unverified', required: 2, passed: 1, linkage: 'head_sha' });
  assert.ok(builtNotTested.reasons.includes('check_failed'));

  const testedNotBuilt = await collect(w => attested(w));
  assert.equal(testedNotBuilt.testProof.state, 'verified');
  assert.equal(testedNotBuilt.buildProof.state, 'missing');
  assert.deepEqual(blocking(testedNotBuilt), ['build_attestation_missing']);

  // A second, unrelated attestation beside a valid one does not spoil the proof.
  const mixed = await collect(w => attested(w, 'wrongIssuer', 'sbom', 'build', 'untrustedRoot'));
  assert.deepEqual(blocking(mixed), []);
  assert.deepEqual([mixed.inventory[0].listed, mixed.inventory[0].trusted], [4, 3]);
  // An SBOM signed by a test-merge run does not link that run either.
  const sbomOnly = await collect(w => { onTestMerge(w); attested(w, 'sbom'); });
  assert.ok(sbomOnly.reasons.includes('test_merge_linkage_unverified'));
  assert.equal(sbomOnly.buildProof.state, 'rejected');
  // Approvals and provider checks are still required beside a verified build.
  const noApproval = await collect(w => { w.r['/pulls/7/reviews?per_page=100'] = []; });
  assert.deepEqual([noApproval.buildProof.state, blocking(noApproval)], ['verified', ['missing_approval']]);
  const noProvider = await collect(w => { w.observations.pop(); });
  assert.deepEqual([noProvider.buildProof.state, blocking(noProvider)], ['verified', ['provider_unobserved']]);
});

test('missing evidence and inaccessible evidence are reported apart', async () => {
  const state = async change => {
    const r = await collect(change);
    return [r.inventory[0].state, r.inventory[0].answer, r.buildProof.state, blocking(r).join()];
  };
  // A 404 is also what a caller without access is told, so it confirms nothing.
  assert.deepEqual(await state(w => { delete w.r[ATTESTED]; w.gone = [ATTESTED]; }),
    ['inaccessible', 'not_found_unconfirmed', 'inaccessible', 'build_attestation_inaccessible']);
  assert.deepEqual(await state(w => attested(w)), ['missing', 'empty', 'missing', 'build_attestation_missing']);
  assert.deepEqual(await state(w => { delete w.r[ATTESTED]; }),
    ['inaccessible', 'no_answer', 'inaccessible', 'build_attestation_inaccessible']);
  assert.deepEqual(await state(w => { w.r[ATTESTED] = { attestations: null }; }),
    ['inaccessible', 'malformed', 'inaccessible', 'build_attestation_inaccessible']);
  // The stored-artifact listing keeps the same distinction and never blocks by itself.
  const artifacts = await collect(w => { delete w.r['/actions/runs/8001/artifacts?per_page=100']; });
  assert.deepEqual([artifacts.inventory[1].state, blocking(artifacts)], ['inaccessible', []]);

  // Through the live transport: only a listed, empty collection confirms absence.
  const gone = await collectEvidence(mock().w);
  assert.deepEqual([gone.inventory[0].state, gone.inventory[0].answer], ['inaccessible', 'not_found_unconfirmed']);
  assert.equal(gone.reasons.includes('build_attestation_missing'), false);
  const empty = await collectEvidence(mock(undefined, p => p.includes('/attestations/') && json({ attestations: [] })).w);
  assert.deepEqual([empty.inventory[0].state, empty.inventory[0].answer, empty.buildProof.state], ['missing', 'empty', 'missing']);
  assert.ok(empty.reasons.includes('build_attestation_missing'));
  for (const status of [401, 403, 429, 500, 503]) {
    const down = await collectEvidence(mock(undefined, p => p.includes('/attestations/') && json({}, { status })).w);
    assert.deepEqual([down.inventory[0].state, down.buildProof.state], ['inaccessible', 'inaccessible'], String(status));
    assert.ok(down.reasons.includes('build_attestation_inaccessible'));
    assert.equal(down.reasons.includes('build_attestation_missing'), false);
  }
  const slow = await collectEvidence(mock(undefined, p => { if (p.includes('/attestations/')) throw new DOMException('timed out', 'TimeoutError'); }).w);
  assert.equal(slow.inventory[0].state, 'inaccessible');
});

test('the verifier is the pinned sigstore library, with no cryptography or keys of our own', async () => {
  const x = { issuer: ISSUER, repoId: 9001, fullName: SYNTHETIC, workflowPath: '.github/workflows/ci.yml', sha: HEAD,
    event: 'push', runId: 8001, attempt: 2, subjectDigest: digestOf(artifact) };
  const check = await createAttestationVerifier({ trustedRootBytes: trustedRoot, pin: digestOf(trustedRoot) });
  assert.deepEqual(check(FX.build, x), { trusted: true, signedAt: NOW - 360_000, failures: [] });
  assert.deepEqual(check(FX.untrustedRoot, x), { trusted: false, signedAt: null, failures: [] });
  assert.deepEqual(check({}, x), { trusted: false, signedAt: null, failures: [] });
  assert.deepEqual(check(FX.build, { ...x, fullName: 'synthetic-org/synthetic-repo-fork' }).failures,
    ['attestation_wrong_builder', 'attestation_not_latest_run', 'attestation_provenance_unbound']);
  // A workflow whose name merely starts the same is another builder.
  assert.deepEqual(check(FX.build, { ...x, workflowPath: '.github/workflows/ci.ym' }).failures,
    ['attestation_wrong_builder', 'attestation_provenance_unbound']);
  // Signed by the right run for the right bytes, but not SLSA build provenance: never build proof.
  assert.deepEqual(check(FX.sbom, x), { trusted: true, signedAt: NOW - 360_000,
    failures: ['attestation_wrong_predicate_type', 'attestation_provenance_unbound'] });
  assert.deepEqual(check(FX.oldStatementType, x).failures, ['attestation_wrong_statement_type']);
  assert.deepEqual(check(FX.otherPredicateType, x).failures, ['attestation_wrong_predicate_type']);
  for (const n of ['emptyProvenance', 'provenanceOtherRun', 'provenanceOtherBuilder', 'provenanceOtherWorkflow',
    'provenanceOtherCommit', 'provenanceOtherBuildType']) {
    assert.deepEqual(check(FX[n], x), { trusted: true, signedAt: NOW - 360_000, failures: ['attestation_provenance_unbound'] }, n);
  }
  // Provenance cannot widen the answer: a certificate for another run fails whatever the statement says.
  assert.ok(check(FX.oldAttempt, x).failures.includes('attestation_not_latest_run'));

  await assert.rejects(createAttestationVerifier({ trustedRootBytes: trustedRoot, pin: digestOf(artifact) }), /trust_root_pin_mismatch/);
  await assert.rejects(createAttestationVerifier({ pin: digestOf(trustedRoot) }), /missing_trust_root/);
  await assert.rejects(createAttestationVerifier({ trustedRootBytes: trustedRoot, pin: digestOf(trustedRoot),
    load: async () => { throw new Error('not installed'); } }), /verifier_unavailable/);

  for (const f of ['attestation-verifier.mjs', 'evidence-collector.mjs', 'github-transport.mjs']) {
    const src = fs.readFileSync(path.join(here, f), 'utf8');
    assert.doesNotMatch(src, /createSign|createVerify|crypto\.(sign|verify)|generateKey|createPrivateKey|createPublicKey|subtle|createHmac|createCipher/);
  }
  const src = fs.readFileSync(path.join(here, 'attestation-verifier.mjs'), 'utf8');
  assert.doesNotMatch(src, /node:fs|node:child_process|node:https?|node:net|fetch\(|process\.env|spawn/);
  assert.deepEqual(src.match(/import\('[^']+'\)/g), ["import('@sigstore/verify')", "import('@sigstore/bundle')", "import('@sigstore/protobuf-specs')"]);
  // Exact versions, locked with integrity hashes.
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'scripts/package.json'), 'utf8')).devDependencies;
  const lock = fs.readFileSync(path.join(repoRoot, 'pnpm-lock.yaml'), 'utf8');
  for (const name of ['@sigstore/verify', '@sigstore/bundle', '@sigstore/protobuf-specs']) {
    assert.match(pkg[name], /^\d+\.\d+\.\d+$/);
    assert.match(lock, new RegExp(`'${name}@${pkg[name].replaceAll('.', '\\.')}':\\n    resolution: \\{integrity: sha512-`));
  }
  // The fixtures hold certificates and signatures only: no private key, and nothing the collector runs.
  for (const f of ['attestations.fixture.json', 'trusted-root.fixture.json', 'make-attestation-fixture.mjs']) {
    assert.doesNotMatch(fs.readFileSync(path.join(evidenceDir, f), 'utf8'), /PRIVATE KEY|"d":|privateKeyPem/);
  }
  for (const f of ['evidence-collector.mjs', 'attestation-verifier.mjs', 'github-transport.mjs', 'capture-revision.mjs']) {
    assert.doesNotMatch(fs.readFileSync(path.join(here, f), 'utf8'), /make-attestation-fixture|@sigstore\/(mock|sign)/);
  }
});

test('attestation contents never reach the report', async () => {
  for (const change of [undefined, onAttestedTestMerge, w => attested(w, 'wrongIssuer', 'stale')]) {
    const text = JSON.stringify(await collect(change));
    for (const b of Object.values(FX)) {
      assert.equal(text.includes(b.verificationMaterial.certificate.rawBytes.slice(0, 40)), false);
      assert.equal(text.includes(b.dsseEnvelope.signatures[0].sig.slice(0, 24)), false);
    }
    assert.equal(text.includes('issuer.example.invalid'), false);
    for (const s of SECRETS) assert.equal(text.includes(s), false);
  }
});
