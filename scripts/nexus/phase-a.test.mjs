// NEXUS 008 Phase A. OFFLINE TESTS ONLY.
//
// Checks the pilot design in docs/NEXUS-008-PHASE-A.md against what the
// verifier and collector really do. Nothing here signs, contacts a network,
// or creates an attestation: every bundle is one of the Mission 007
// synthetic fixtures, read from disk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAttestationVerifier } from './attestation-verifier.mjs';
import { allowedPaths, collectEvidence, snapshotTransport } from './evidence-collector.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = path.resolve(here, '../..');
const evidenceDir = path.join(here, 'evidence');
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const doc = read(repoRoot, 'docs/NEXUS-008-PHASE-A.md');
const artifact = fs.readFileSync(path.join(evidenceDir, 'artifact.fixture.txt'));
const trustedRoot = fs.readFileSync(path.join(evidenceDir, 'trusted-root.fixture.json'));
const FX = JSON.parse(read(evidenceDir, 'attestations.fixture.json')).bundles;
const digestOf = b => `sha256:${createHash('sha256').update(b).digest('hex')}`;
const NOW = Date.parse('2026-12-01T12:00:00Z');
const iso = ms => new Date(ms).toISOString();
const [HEAD, BASE, MERGE, OTHER] = ['a', 'b', 'c', 'd'].map(c => c.repeat(40));
const SYNTHETIC = 'synthetic-org/synthetic-repo';
const ISSUER = 'https://token.actions.githubusercontent.com';
const CI = '.github/workflows/ci.yml';
const ATTESTED = `/attestations/${digestOf(artifact)}?per_page=100`;
const blocking = report => report.reasons.filter(r => r !== 'not_live_evidence');
const reports = [];

// ── the policy template in the design document ───────────────────────

const template = /<!-- pilot-policy-template -->\n```json\n([\s\S]*?)\n```/.exec(doc)[1];
/** The template with every placeholder replaced by a synthetic value. */
function filledPolicy() {
  const text = template
    .replace('"<PILOT_WORKFLOW_NUMERIC_ID>"', '501')
    .replaceAll('<PILOT_WORKFLOW_FILE>', 'ci.yml')
    .replace('<PILOT_JOB_NAME>', 'typecheck')
    .replace('<INDEPENDENT_REVIEWER_LOGIN>', 'reviewer-two')
    .replace('<UNSIGNED_PROVENANCE_BUILDER_LABEL>', 'builder-1')
    .replace('<SHA256_OF_INDEPENDENTLY_OBTAINED_TRUST_ROOT>', digestOf(trustedRoot))
    .replace('<PROVIDER>', 'railway').replace('<ACCOUNT_ID>', 'acct-1').replace('<PROJECT_ID>', 'proj-1')
    .replace('<SERVICE_ID>', 'svc-api').replace('<ENVIRONMENT_ID>', 'env-prod').replace('<SETTINGS_REVISION>', 'rev-41')
    .replace('<OBSERVER_ONE>', 'op-a').replace('<OBSERVER_TWO>', 'op-b');
  const policy = JSON.parse(text);
  // The fixtures were signed for a synthetic repository, never the real one.
  policy.repo = { id: 9001, fullName: SYNTHETIC };
  return policy;
}

/**
 * NOT the pilot. The designed pilot is a manual run, which the verifier
 * refuses (see the tests below). This is a shape the verifier does support,
 * a pull request run on GitHub's test merge, replayed offline to show the
 * existing checks still fail closed. Nothing may sign on pull_request.
 */
function pilot(change = () => {}) {
  const policy = filledPolicy();
  policy.workflows[0].ranOn = 'test_merge';
  const target = policy.providers[0];
  const job = (id, name) => ({ id, name, status: 'completed', conclusion: 'success', run_attempt: 2, head_sha: HEAD });
  const jobs = [job(9101, 'typecheck'), job(9102, 'tests')];
  const w = {
    nowMs: NOW,
    prNumber: 7,
    policy,
    capturedAt: iso(NOW - 60_000),
    r: {
      '': { id: 9001, full_name: SYNTHETIC },
      '/pulls/7': { number: 7, state: 'open', draft: false, mergeable: true, merge_commit_sha: MERGE,
        user: { login: 'dev-one' }, head: { sha: HEAD, ref: 'feature', repo: { id: 9001 } },
        base: { sha: BASE, ref: 'main', repo: { id: 9001 } } },
      '/pulls/7/reviews?per_page=100': [{ user: { login: 'reviewer-two' }, state: 'APPROVED', commit_id: HEAD,
        submitted_at: iso(NOW - 600_000) }],
      '/pulls/7/commits?per_page=100': [{ sha: HEAD, author: { login: 'dev-one' }, committer: { login: 'dev-one' } }],
      [`/git/commits/${MERGE}`]: { sha: MERGE, parents: [{ sha: BASE }, { sha: HEAD }], committer: { date: iso(NOW - 900_000) } },
      '/branches/main': { name: 'main', commit: { sha: BASE } },
      [ATTESTED]: { attestations: [{ bundle: structuredClone(FX.mergeCi), repository_id: 9001 }] },
      '/actions/runs/8001/artifacts?per_page=100': { total_count: 0, artifacts: [] },
      [`/actions/runs?head_sha=${HEAD}&per_page=100`]: { workflow_runs: [{ id: 8001, workflow_id: 501, path: CI,
        event: 'pull_request', status: 'completed', conclusion: 'success', run_attempt: 2, run_number: 40,
        head_sha: HEAD, head_repository: { id: 9001 }, run_started_at: iso(NOW - 600_000),
        updated_at: iso(NOW - 300_000) }] },
      '/actions/runs/8001/attempts/2/jobs?per_page=100': { jobs },
      [`/commits/${HEAD}/check-runs?per_page=100`]: { check_runs: jobs.map(j => ({ id: j.id, name: j.name,
        status: 'completed', conclusion: 'success', head_sha: HEAD, app: { slug: 'github-actions' } })) },
    },
    artifactBytes: artifact,
    trustedRootBytes: trustedRoot,
    approvedDigest: digestOf(artifact),
    provenance: { subject: digestOf(artifact), builder: 'builder-1',
      source: { repo: 9001, commit: MERGE, kind: 'test_merge' }, run: { workflowId: 501, runId: 8001, attempt: 2 } },
    capture: { v: 1, kind: 'nexus-revision-capture', repositoryId: 9001, event: 'pull_request', pullRequest: 7,
      checkoutSha: MERGE, parents: [BASE, HEAD], workflowPath: CI, workflowSha: MERGE, runId: 8001, runAttempt: 2,
      artifactDigest: digestOf(artifact) },
    observations: ['op-a', 'op-b'].map(observer => ({ observer, observedAt: NOW - 120_000, status: 'observed',
      targets: [{ provider: target.provider, account: target.account, project: target.project, service: target.service,
        environment: target.environment, branch: target.branch, autoDeploy: 'disabled', previews: 'disabled',
        ...target.baseline }] })),
  };
  w.pr = w.r['/pulls/7'];
  w.run = w.r[`/actions/runs?head_sha=${HEAD}&per_page=100`].workflow_runs[0];
  change(w);
  const at = k => `/repos/${SYNTHETIC}${k}`;
  w.get = w.get ?? snapshotTransport({ capturedAt: w.capturedAt, notFound: (w.gone ?? []).map(at),
    responses: Object.fromEntries(Object.entries(w.r).map(([k, v]) => [at(k), v])) });
  return w;
}
const collect = async change => {
  const report = await collectEvidence(pilot(change));
  reports.push(report);
  return report;
};
const attested = (w, ...names) => {
  w.r[ATTESTED] = { attestations: names.map(n => ({ bundle: structuredClone(FX[n]), repository_id: 9001 })) };
};

// ── 1. the field map in the document matches the verifier ────────────

const mapRows = /<!-- field-map:start -->\n([\s\S]*?)\n<!-- field-map:end -->/.exec(doc)[1].split('\n').slice(2)
  .map(line => line.split('|').slice(1, -1).map(c => c.trim()))
  .map(([field, carriedIn, expects, reason, status]) => ({ field, carriedIn, expects, reason: reason.replaceAll('`', ''), status }));

test('every field in the design map is a check the verifier really makes, and none is left out', () => {
  assert.equal(mapRows.length, 17);
  for (const row of mapRows) {
    assert.ok(['tested', 'unconfirmed'].includes(row.status), row.field);
    assert.ok(['certificate', 'signed statement', 'transparency-log entry', 'bundle'].includes(row.carriedIn), row.field);
  }
  const emitted = new Set([
    ...read(here, 'attestation-verifier.mjs').match(/'attestation_[a-z_]+'/g),
    ...read(here, 'evidence-collector.mjs').match(/'(attestation_[a-z_]+|stale_attestation)'/g),
  ].map(s => s.replaceAll("'", '')));
  assert.deepEqual(mapRows.map(r => r.reason).sort(), [...emitted].sort());
  assert.equal(new Set(mapRows.map(r => r.reason)).size, mapRows.length);
});

test('changing one expectation yields exactly the reason the map names', async () => {
  const check = await createAttestationVerifier({ trustedRootBytes: trustedRoot, pin: digestOf(trustedRoot) });
  const x = { issuer: ISSUER, repoId: 9001, fullName: SYNTHETIC, workflowPath: CI, sha: MERGE, event: 'pull_request',
    runId: 8001, attempt: 2, subjectDigest: digestOf(artifact) };
  assert.deepEqual(check(FX.mergeCi, x), { trusted: true, signedAt: NOW - 360_000, failures: [] });
  // The statement repeats most certificate fields, so a certificate
  // mismatch also leaves the provenance unbound. Nothing is ever fewer.
  const unbound = 'attestation_provenance_unbound';
  const cases = {
    attestation_wrong_issuer: [{ issuer: 'https://issuer.example.invalid' }, []],
    attestation_wrong_repository: [{ repoId: 9002 }, [unbound]],
    attestation_wrong_builder: [{ workflowPath: '.github/workflows/nexus.yml' }, [unbound]],
    attestation_wrong_revision: [{ sha: OTHER }, ['attestation_wrong_workflow_revision', unbound]],
    attestation_wrong_event: [{ event: 'push' }, [unbound]],
    attestation_not_latest_run: [{ attempt: 3 }, [unbound]],
    attestation_wrong_subject: [{ subjectDigest: digestOf(Buffer.from('altered')) }, []],
  };
  for (const [reason, [changed, also]] of Object.entries(cases)) {
    assert.ok(mapRows.some(r => r.reason === reason && r.status === 'tested'), reason);
    assert.deepEqual(check(FX.mergeCi, { ...x, ...changed }).failures.sort(), [reason, ...also].sort(), reason);
  }
  assert.deepEqual(check(FX.mergeCi, { ...x, runId: 8002 }).failures, ['attestation_not_latest_run', unbound]);
  // Statement-side rows, shown with the signed 007 negatives (issued for the head, by a push run).
  const head = { ...x, sha: HEAD, event: 'push' };
  assert.deepEqual(check(FX.oldStatementType, head).failures, ['attestation_wrong_statement_type']);
  assert.deepEqual(check(FX.sbom, head).failures, ['attestation_wrong_predicate_type', unbound]);
  assert.deepEqual(check(FX.emptyProvenance, head).failures, [unbound]);
  assert.deepEqual(check(FX.untrustedRoot, head), { trusted: false, signedAt: null, failures: [] });
  // The longest repository name a policy may carry still fits the certificate fields.
  const long = `${'o'.repeat(39)}/${'r'.repeat(88)}`;
  assert.ok(check(FX.mergeCi, { ...x, fullName: long, runId: Number.MAX_SAFE_INTEGER }).failures.includes('attestation_wrong_builder'));
});

// ── 2. the policy template ───────────────────────────────────────────

test('the policy template is refused until every placeholder is filled', async () => {
  const raw = JSON.parse(template);
  assert.deepEqual(raw.repo, { id: 1250747668, fullName: 'brandburrell2026/AForce-Command' });
  assert.deepEqual([raw.attestation.issuer, raw.workflows.length, raw.workflows[0].ranOn], [ISSUER, 1, 'workflow_dispatch']);
  assert.equal(raw.attestation.buildWorkflow, raw.workflows[0].path);
  assert.equal(raw.observers.length, 2);
  const placeholders = template.match(/<[A-Z0-9_]+>/g);
  assert.equal(new Set(placeholders).size, 14);
  // As written, with the real repository and unfilled values: refused.
  const asWritten = await collectEvidence({ ...pilot(), policy: raw });
  assert.deepEqual(asWritten.reasons, ['bad_policy', 'not_live_evidence']);
  // Leaving any single placeholder in place is enough to be refused, even with a supported run kind.
  const filled = JSON.stringify(pilot().policy);
  for (const [value, placeholder] of [['501', '"<PILOT_WORKFLOW_NUMERIC_ID>"'], ['"reviewer-two"', '"<INDEPENDENT_REVIEWER_LOGIN>"'],
    ['"typecheck"', '"<PILOT_JOB_NAME>"'], ['"op-b"', '"<OBSERVER_TWO>"'], ['"rev-41"', '"<SETTINGS_REVISION>"'],
    [`"${digestOf(trustedRoot)}"`, '"<SHA256_OF_INDEPENDENTLY_OBTAINED_TRUST_ROOT>"']]) {
    assert.ok(filled.includes(value), value);
    const report = await collectEvidence({ ...pilot(), policy: JSON.parse(filled.replace(value, placeholder)) });
    assert.deepEqual(report.reasons, ['bad_policy', 'not_live_evidence'], placeholder);
  }
});

test('the template stays refused with every placeholder filled, because it names a manual run', async () => {
  const filled = filledPolicy();
  assert.doesNotMatch(JSON.stringify(filled), /<[A-Z0-9_]+>/);
  assert.equal(filled.workflows[0].ranOn, 'workflow_dispatch');
  const refused = await collectEvidence({ ...pilot(), policy: filled });
  assert.deepEqual(refused.reasons, ['bad_policy', 'not_live_evidence']);
  assert.equal(refused.eligibleForReview, false);
  assert.notEqual(refused.buildProof?.state, 'verified');
  // The manual run is the only thing refusing it: the same policy with a supported run kind is read.
  const supported = await collectEvidence(pilot());
  assert.equal(supported.reasons.includes('bad_policy'), false);
  // No spelling of a manual or privileged pull request run gets through.
  for (const ranOn of ['workflow_dispatch', 'manual', 'pull_request_target', 'pull_request', 'push', 'main', '', null, undefined]) {
    const policy = filledPolicy();
    policy.workflows[0].ranOn = ranOn;
    assert.deepEqual((await collectEvidence({ ...pilot(), policy })).reasons, ['bad_policy', 'not_live_evidence'], String(ranOn));
  }
});

test('a manual run is rejected by the verifier and by the collector', async () => {
  const check = await createAttestationVerifier({ trustedRootBytes: trustedRoot, pin: digestOf(trustedRoot) });
  const base = { issuer: ISSUER, repoId: 9001, fullName: SYNTHETIC, workflowPath: CI, runId: 8001, attempt: 2,
    subjectDigest: digestOf(artifact) };
  // No synthetic bundle satisfies an expectation of a manual or pull_request_target run.
  for (const event of ['workflow_dispatch', 'pull_request_target']) {
    for (const [name, bundle] of Object.entries(FX)) {
      for (const sha of [HEAD, MERGE]) {
        const r = check(bundle, { ...base, sha, event });
        assert.equal(r.trusted && r.failures.length === 0, false, `${event} ${name}`);
        if (r.trusted) assert.ok(r.failures.includes('attestation_wrong_event'), `${event} ${name}`);
      }
    }
  }
  // GitHub reporting the run as manual does not make the collector count it.
  for (const event of ['workflow_dispatch', 'pull_request_target']) {
    const report = await collect(w => { w.run.event = event; });
    assert.equal(report.eligibleForReview, false);
    assert.notDeepEqual(blocking(report), [], event);
    assert.notEqual(report.buildProof.state, 'verified', event);
    assert.notEqual(report.testProof.state, 'verified', event);
  }
});

test('with a supported run kind the policy pins the trust root and blocks on evidence only', async () => {
  const clean = await collect();
  assert.deepEqual(blocking(clean), []);
  assert.deepEqual([clean.mode, clean.eligibleForReview], ['replay', false]);
  assert.deepEqual(clean.buildProof, { state: 'verified', verifier: 'sigstore', workflow: CI, runId: 8001, attempt: 2,
    revisionKind: 'test_merge', revision: MERGE, signedAt: iso(NOW - 360_000) });
  assert.deepEqual(clean.testProof, { state: 'verified', required: 1, passed: 1, linkage: 'authenticated' });
  assert.deepEqual(clean.runs.map(r => [r.ranOn, r.linkage]), [['test_merge', 'authenticated']]);

  const pin = async change => blocking(await collect(change));
  assert.deepEqual(await pin(w => { delete w.trustedRootBytes; }), ['missing_trust_root', 'test_merge_linkage_unverified']);
  assert.deepEqual(await pin(w => { w.trustedRootBytes = Buffer.from(`${trustedRoot} `); }),
    ['test_merge_linkage_unverified', 'trust_root_pin_mismatch']);
  assert.deepEqual(await pin(w => { w.policy.attestation.trustedRootDigest = digestOf(artifact); }),
    ['test_merge_linkage_unverified', 'trust_root_pin_mismatch']);
  // A policy cannot name a build workflow it does not also require, or loosen the issuer.
  assert.deepEqual(await pin(w => { w.policy.attestation.buildWorkflow = '.github/workflows/pilot.yml'; }), ['bad_policy']);
  assert.deepEqual(await pin(w => { w.policy.attestation.issuer = 'https://token.actions.githubusercontent.com/'; }), ['bad_policy']);
  assert.deepEqual(await pin(w => { w.policy.attestation.thresholds = { tlog: 0 }; }), ['bad_policy']);
});

// ── 3. the pilot scenario fails closed ───────────────────────────────

const altered = Buffer.from('altered fixture bytes\n');
const BLOCKED = [
  ['fixture bytes altered after signing', w => { w.artifactBytes = altered; w.approvedDigest = digestOf(altered);
    w.r[`/attestations/${digestOf(altered)}?per_page=100`] = w.r[ATTESTED]; }, 'attestation_wrong_subject'],
  ['fixture bytes altered, nothing attests the new digest', w => { w.artifactBytes = altered; w.approvedDigest = digestOf(altered); }, 'build_attestation_inaccessible'],
  ['fixture bytes differ from the approved digest', w => { w.approvedDigest = digestOf(altered); }, 'artifact_digest_mismatch'],
  ['signed SBOM instead of provenance', w => attested(w, 'sbom'), 'attestation_wrong_predicate_type'],
  ['older provenance version', w => attested(w, 'otherPredicateType'), 'attestation_wrong_predicate_type'],
  ['older statement version', w => attested(w, 'oldStatementType'), 'attestation_wrong_statement_type'],
  ['empty provenance', w => attested(w, 'emptyProvenance'), 'attestation_provenance_unbound'],
  ['provenance for another run', w => attested(w, 'provenanceOtherRun'), 'attestation_provenance_unbound'],
  ['attestation from another issuer', w => attested(w, 'wrongIssuer'), 'attestation_wrong_issuer'],
  ['attestation from another repository', w => attested(w, 'wrongRepository'), 'attestation_wrong_repository'],
  ['attestation from another workflow', w => attested(w, 'mergeNexus'), 'attestation_wrong_builder'],
  ['attestation for the head, not the test merge', w => attested(w, 'build'), 'attestation_wrong_revision'],
  ['attestation from a push run', w => attested(w, 'build'), 'attestation_wrong_event'],
  ['attestation under an unknown root', w => attested(w, 'untrustedRoot'), 'attestation_rejected'],
  ['attestation with an altered statement', w => { const b = w.r[ATTESTED].attestations[0].bundle;
    b.dsseEnvelope.payload = Buffer.from(Buffer.from(b.dsseEnvelope.payload, 'base64').toString().replace(MERGE, OTHER)).toString('base64'); }, 'attestation_rejected'],
  ['parents reversed', w => { w.r[`/git/commits/${MERGE}`].parents.reverse(); }, 'test_merge_not_head_on_base'],
  ['parents reversed in the capture', w => { w.capture.parents.reverse(); }, 'capture_parent_mismatch'],
  ['base moved after the attestation', w => { w.r['/branches/main'].commit.sha = OTHER; }, 'base_moved'],
  ['test merge recomputed on a new base', w => { w.pr.merge_commit_sha = OTHER; w.r[`/git/commits/${OTHER}`] =
    { sha: OTHER, parents: [{ sha: BASE }, { sha: HEAD }], committer: { date: iso(NOW - 100_000) } }; }, 'attestation_wrong_revision'],
  ['attempt superseded by a rerun', w => { w.run.run_attempt = 3; }, 'attestation_not_latest_run'],
  ['run superseded by a newer run', w => { w.r[`/actions/runs?head_sha=${HEAD}&per_page=100`].workflow_runs.push({ ...w.run, id: 8050, run_number: 41, run_attempt: 1 }); }, 'attestation_not_latest_run'],
  ['old green attempt offered by the capture', w => { w.capture.runAttempt = 1; }, 'capture_not_latest_run'],
  ['attestation older than the policy allows', w => { w.policy.maxAgeMs = 300_000; }, 'stale_attestation'],
  ['evidence captured too long ago', w => { w.capturedAt = iso(NOW - 4_000_000); }, 'stale_source'],
  ['attestation listing answers not found', w => { delete w.r[ATTESTED]; w.gone = [ATTESTED]; }, 'build_attestation_inaccessible'],
  ['attestation listing gives no answer', w => { delete w.r[ATTESTED]; }, 'build_attestation_inaccessible'],
  ['attestation listing malformed', w => { w.r[ATTESTED] = { message: 'Server Error' }; }, 'build_attestation_inaccessible'],
  ['no attestation exists yet (confirmed empty)', w => attested(w), 'build_attestation_missing'],
  ['pull request API unavailable', w => { delete w.r['/pulls/7']; }, 'unavailable_pull_request'],
  ['jobs API unavailable', w => { delete w.r['/actions/runs/8001/attempts/2/jobs?per_page=100']; }, 'unavailable_jobs'],
  ['approval by the author', w => { w.r['/pulls/7/reviews?per_page=100'][0].user.login = 'dev-one'; }, 'self_approval'],
  ['only one provider observer', w => { w.observations.pop(); }, 'provider_unobserved'],
  ['pull request from a fork', w => { w.pr.head.repo.id = 9002; }, 'foreign_repository'],
];
for (const [label, change, reason] of BLOCKED) {
  test(`supported shape blocked: ${label}`, async () => {
    const report = await collect(change);
    assert.equal(report.eligibleForReview, false);
    assert.ok(report.reasons.includes(reason), `${label}: ${report.reasons.join(',')}`);
    if (reason !== 'artifact_digest_mismatch' && !reason.startsWith('capture_') && !['stale_source',
      'unavailable_jobs', 'self_approval', 'provider_unobserved', 'foreign_repository', 'base_moved',
      'test_merge_not_head_on_base'].includes(reason)) {
      assert.notEqual(report.buildProof.state, 'verified', label);
    }
  });
}

test('inaccessible evidence is never reported as missing, and missing never as inaccessible', async () => {
  const row = async change => { const r = await collect(change); return [r.inventory[0].state, r.inventory[0].answer, r.buildProof.state]; };
  assert.deepEqual(await row(w => { delete w.r[ATTESTED]; w.gone = [ATTESTED]; }), ['inaccessible', 'not_found_unconfirmed', 'inaccessible']);
  assert.deepEqual(await row(w => { delete w.r[ATTESTED]; }), ['inaccessible', 'no_answer', 'inaccessible']);
  assert.deepEqual(await row(w => { w.r[ATTESTED] = {}; }), ['inaccessible', 'malformed', 'inaccessible']);
  assert.deepEqual(await row(w => attested(w)), ['missing', 'empty', 'missing']);
  for (const change of [w => { delete w.r[ATTESTED]; w.gone = [ATTESTED]; }, w => { delete w.r[ATTESTED]; }]) {
    const report = await collect(change);
    assert.equal(report.reasons.includes('build_attestation_missing'), false);
    // Without a verified attestation the Mission 005 and 006 block is back.
    assert.ok(report.reasons.includes('test_merge_linkage_unverified'));
    assert.deepEqual([report.testProof.state, report.testProof.linkage], ['unverified', 'unverified']);
  }
});

test('build proof and test proof stay separate', async () => {
  const builtNotTested = await collect(w => { w.r['/actions/runs/8001/attempts/2/jobs?per_page=100'].jobs[0].conclusion = 'failure'; });
  assert.deepEqual([builtNotTested.buildProof.state, builtNotTested.testProof.state], ['verified', 'unverified']);
  assert.ok(builtNotTested.reasons.includes('check_failed'));
  const testedNotBuilt = await collect(w => attested(w));
  assert.deepEqual([testedNotBuilt.buildProof.state, testedNotBuilt.testProof.passed], ['missing', 1]);
  // One attested workflow does not cover a second required workflow.
  const second = await collect(w => {
    w.policy.workflows.push({ id: 502, path: '.github/workflows/nexus.yml', ranOn: 'test_merge', jobs: ['nexus'] });
    w.r[`/actions/runs?head_sha=${HEAD}&per_page=100`].workflow_runs.push({ ...w.run, id: 8002, workflow_id: 502, path: '.github/workflows/nexus.yml' });
    w.r['/actions/runs/8002/attempts/2/jobs?per_page=100'] = { jobs: [{ id: 9103, name: 'nexus', status: 'completed', conclusion: 'success', run_attempt: 2, head_sha: HEAD }] };
    w.r[`/commits/${HEAD}/check-runs?per_page=100`].check_runs.push({ id: 9103, name: 'nexus', status: 'completed', conclusion: 'success', head_sha: HEAD, app: { slug: 'github-actions' } });
  });
  assert.deepEqual(second.runs.map(r => r.linkage), ['authenticated', 'unverified']);
  assert.deepEqual([second.buildProof.state, second.testProof.state, blocking(second)],
    ['verified', 'unverified', ['test_merge_linkage_unverified']]);
});

// ── 4. incompatibilities block with the checks as they are ───────────

test('known incompatibilities are blocked, not accommodated', async () => {
  const check = await createAttestationVerifier({ trustedRootBytes: trustedRoot, pin: digestOf(trustedRoot) });
  const x = { issuer: ISSUER, repoId: 9001, fullName: SYNTHETIC, workflowPath: CI, sha: MERGE, event: 'pull_request',
    runId: 8001, attempt: 2, subjectDigest: digestOf(artifact) };
  const mutate = fn => { const b = structuredClone(FX.mergeCi); fn(b.verificationMaterial); return check(b, x); };
  const rejected = { trusted: false, signedAt: null, failures: [] };
  // I-4: no public log entry at all, as a private-repository attestation would have.
  assert.deepEqual(mutate(v => { v.tlogEntries = []; }), rejected);
  // I-2: a log entry with no signed time. The library finds no verified time and rejects.
  assert.deepEqual(mutate(v => { delete v.tlogEntries[0].inclusionPromise; v.tlogEntries[0].integratedTime = '0'; }), rejected);
  assert.deepEqual(mutate(v => { v.tlogEntries[0].integratedTime = String(Math.floor(NOW / 1000)); }), rejected);
  // I-3: the fixtures really are the mock log's entry type, so the real one is untested here.
  assert.deepEqual(Object.values(FX).map(b => b.verificationMaterial.tlogEntries[0].kindVersion.kind)
    .filter((k, i, all) => all.indexOf(k) === i), ['intoto']);
  // I-8: a row that links to a bundle instead of carrying it is not followed.
  const linked = await collect(w => { w.r[ATTESTED] = { attestations: [{ bundle: null, bundle_url: 'https://example.invalid/bundle' }] }; });
  assert.deepEqual([linked.inventory[0].state, linked.buildProof.state], ['present', 'rejected']);
  assert.ok(linked.reasons.includes('attestation_rejected'));
  // I-7 and I-13: the policy can name two kinds of run and nothing else.
  for (const ranOn of ['workflow_dispatch', 'merge_group', 'release', 'tag', 'schedule']) {
    assert.deepEqual(blocking(await collect(w => { w.policy.workflows[0].ranOn = ranOn; })), ['bad_policy'], ranOn);
  }
  // I-12: only the first twenty listed bundles are checked.
  const crowded = await collect(w => attested(w, ...Array(20).fill('sbom'), 'mergeCi'));
  assert.deepEqual([crowded.inventory[0].listed, crowded.buildProof.state], [21, 'rejected']);
  // Each item is written down in the design, with what it does today.
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]) assert.match(doc, new RegExp(`\\| I-${n} \\| \\*\\*`));
});

// ── 5. no authority, no mutation, nothing executable ─────────────────

test('collection mutates nothing and asks only for allowlisted GET paths', async () => {
  const tree = dir => fs.readdirSync(dir, { recursive: true }).filter(n => !n.includes('node_modules')).sort().map(n => {
    const p = path.join(dir, n);
    return fs.statSync(p).isFile() ? `${n}:${digestOf(fs.readFileSync(p))}` : n;
  }).join('\n');
  const before = [tree(here), tree(path.join(repoRoot, 'docs')), tree(path.join(repoRoot, '.github'))];
  const freeze = v => { if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
  const w = pilot();
  const asked = [];
  const inner = w.get;
  w.get = async p => { asked.push(p); return inner(p); };
  freeze(w.policy); freeze(w.observations); freeze(w.provenance); freeze(w.capture);
  const inputs = JSON.stringify([w.policy, w.r, w.observations, w.provenance, w.capture]);
  assert.deepEqual(blocking(await collectEvidence(w)), []);
  assert.equal(JSON.stringify([w.policy, w.r, w.observations, w.provenance, w.capture]), inputs);
  assert.deepEqual([tree(here), tree(path.join(repoRoot, 'docs')), tree(path.join(repoRoot, '.github'))], before);
  const allowed = allowedPaths(SYNTHETIC);
  assert.equal(asked.length, 13);
  for (const p of asked) assert.ok(allowed.some(r => r.test(p)), p);
});

test('no report in this file grants anything', () => {
  assert.ok(reports.length > 50);
  for (const r of reports) {
    assert.deepEqual([r.eligibility, r.eligibleForReview, r.mode], ['review_only', false, 'replay']);
    assert.ok(r.reasons.includes('not_live_evidence'));
    assert.match(r.notice, /approves and authorizes nothing/);
    assert.deepEqual(Object.keys(r).filter(k => /approv(e|ed)$|authori|deploy|token|signature|permit|grant/i.test(k)), []);
  }
});

test('Phase A adds no workflow, permission, dependency, key or executable pilot', () => {
  const workflows = path.join(repoRoot, '.github/workflows');
  assert.deepEqual(fs.readdirSync(workflows).sort(), ['ci.yml', 'integration.yml', 'nexus.yml']);
  for (const f of fs.readdirSync(workflows)) {
    const code = read(workflows, f).split('\n').filter(l => !l.trim().startsWith('#')).join('\n');
    assert.doesNotMatch(code, /id-token|attestations\s*:|actions\/attest|cosign|sigstore/, f);
  }
  assert.match(read(workflows, 'nexus.yml'), /^permissions:\n {2}contents: read\n\n/m);
  // The verifier packages are the three Mission 007 pinned, and nothing that can sign.
  const deps = JSON.parse(read(repoRoot, 'scripts/package.json'));
  assert.deepEqual(Object.keys({ ...deps.dependencies, ...deps.devDependencies }).filter(n => /sigstore|cosign|attest/.test(n)),
    ['@sigstore/bundle', '@sigstore/protobuf-specs', '@sigstore/verify']);
  // Fixtures are the Mission 007 set, unchanged in number, with no private key.
  assert.deepEqual(fs.readdirSync(evidenceDir).sort(), ['artifact.fixture.txt', 'attestations.fixture.json',
    'make-attestation-fixture.mjs', 'pr-1449.policy.example.json', 'pr-1449.snapshot.json', 'trusted-root.fixture.json']);
  assert.equal(Object.keys(FX).length, 21);
  // This file verifies; it cannot sign, spawn, fetch or write.
  const self = read(here, 'phase-a.test.mjs');
  for (const banned of ['@sigstore/' + 'sign', '@sigstore/' + 'mock', 'child_' + 'process', 'write' + 'FileSync',
    'generate' + 'KeyPair', 'create' + 'Sign', 'fetch' + '(', 'node:' + 'https']) {
    assert.equal(self.includes(banned), false, banned);
  }
});

// ── 6. signing rules and the basis of each statement ─────────────────

/** The trigger block of a workflow file, comments removed. */
const triggers = file => {
  const code = read(repoRoot, '.github/workflows', file).split('\n').filter(l => !l.trim().startsWith('#')).join('\n');
  return /^on:\n((?: .*\n)+)/m.exec(code)[1];
};

test('the design prohibits signing on pull requests and from candidate workflows', () => {
  const rules = /### 4\.1 Signing rules\n([\s\S]*?)\n### 4\.2/.exec(doc)[1];
  assert.match(rules, /These are prohibitions, not preferences\./);
  assert.match(rules, /\*\*Manual only\.\*\* .*Nothing starts it automatically\./);
  assert.match(rules, /\*\*Never on `pull_request`\.\*\* No workflow that can sign may run on the `pull_request` event\./);
  assert.match(rules, /\*\*Never on `pull_request_target`\.\*\* .*prohibited outright/);
  assert.match(rules, /\*\*Never from a candidate workflow\.\*\* .*already on `main`, reviewed and merged.*must never sign\./);
  assert.match(rules, /\*\*Trusted, reviewed revision only\.\*\* .*isolated from pull request code.*never checks out, builds, or reads anything from a pull request ref or a fork\./);
  assert.equal(rules.match(/^\d+\. \*\*/gm).length, 8);
  // The earlier pull-request-triggered proposal is gone.
  assert.doesNotMatch(doc, /pilot runs on one pull request|issued for GitHub's test merge of that head|Never on forks, never on main/);
  // The manual-run block is stated as a block, with no loosening.
  const block = /### 4\.2 [^\n]*\n([\s\S]*?)\n### 4\.3/.exec(doc)[1];
  assert.match(block, /This is a block/);
  assert.match(block, /\*\*No check will be loosened to make it pass\.\*\*/);
  assert.match(block, /separate future work\. It needs its own proposal, review and approval before any pilot is run\./);
  assert.match(doc, /\| I-7 \| \*\*Manual runs \(`workflow_dispatch`\)\.\*\* .*\| \*\*Blocked\.\*\* .*`bad_policy`.*`attestation_wrong_event`.*its own approval\./);
  assert.match(doc, /Since no workflow may sign on `pull_request`, test-merge runs stay unlinked and keep blocking\./);
});

test('existing workflows run on pull requests and main pushes only, as I-1 says, and none is manual or can sign', () => {
  for (const file of ['ci.yml', 'integration.yml', 'nexus.yml']) {
    assert.equal(triggers(file).replace(/\n+$/, ''), '  pull_request:\n  push:\n    branches: [main]', file);
    const code = read(repoRoot, '.github/workflows', file).split('\n').filter(l => !l.trim().startsWith('#')).join('\n');
    assert.doesNotMatch(code, /workflow_dispatch|pull_request_target|workflow_call|schedule:|merge_group|id-token|attestations/, file);
  }
  const i1 = /^\| I-1 \|.*$/m.exec(doc)[0];
  assert.match(i1, /`ci\.yml`, `integration\.yml`, `nexus\.yml`\) each run on `pull_request` and on pushes to `main`/);
  assert.match(i1, /`main` push runs are never matched to a pull request/);
  assert.doesNotMatch(doc, /workflows run on `pull_request`, so a pilot/);
});

test('every statement is marked confirmed or assumed, and cost, forks and disclosure are assumptions', () => {
  const rows = /<!-- basis:start -->\n([\s\S]*?)\n<!-- basis:end -->/.exec(doc)[1].split('\n').slice(2)
    .map(line => line.split('|').slice(1, -1).map(c => c.trim()));
  assert.equal(rows.length, 16);
  for (const [statement, basis, standing] of rows) {
    assert.ok(['confirmed', 'confirmed then, not re-read', 'assumed'].includes(standing), statement);
    // Anything from memory is an assumption; anything confirmed names what was read or tested.
    assert.equal(basis === 'documentation memory', standing === 'assumed', statement);
    if (standing === 'confirmed') assert.match(basis, /checked by test/, statement);
  }
  const standingOf = text => rows.find(r => r[0].includes(text))[2];
  assert.equal(standingOf('cost nothing'), 'assumed');
  assert.equal(standingOf('forks get no identity'), 'assumed');
  assert.equal(standingOf('permanent public log entry'), 'assumed');
  assert.equal(standingOf('field names and shapes'), 'assumed');
  assert.equal(standingOf('`workflow_dispatch` is refused'), 'confirmed');
  assert.equal(rows.filter(r => r[2] === 'assumed').length, 8);
  // The prose does not state these as fact.
  const costs = /### 4\.8 Costs and disclosure\n([\s\S]*?)\n### 4\.9/.exec(doc)[1];
  assert.match(costs, /Nothing in this section was checked against a live account or a real log entry\./);
  assert.match(costs, /\*\*Money: assumed nil, not confirmed\.\*\*/);
  assert.match(costs, /\*\*Disclosure: assumed permanent and public\.\*\*/);
  assert.match(/^\| I-6 \|.*$/m.exec(doc)[0], /it is assumed that GitHub gives fork runs no identity/);
  assert.doesNotMatch(doc, /expected to be free of charge|\| GitHub gives fork runs no identity/);
});

test('the pilot design is prose, not something that can be run', () => {
  // Only the two test commands and one JSON template are fenced.
  assert.deepEqual(doc.match(/^```[a-z]*$/gm).filter(f => f !== '```'), ['```bash', '```bash', '```json']);
  const bash = [...doc.matchAll(/```bash\n([\s\S]*?)\n```/g)].map(m => m[1]);
  assert.deepEqual(bash, ['pnpm install --frozen-lockfile --ignore-scripts --filter @workspace/scripts',
    'node --test "scripts/nexus/*.test.mjs"']);
  // No workflow syntax anywhere in the document.
  assert.doesNotMatch(doc, /^\s*(on|jobs|steps|runs-on|uses|with|run)\s*:/m);
  assert.doesNotMatch(doc, /actions\/[a-z-]+@|gh attestation|cosign |npx /);
  assert.match(doc, /Phase B \(running a pilot\) is not authorized/);
  // The permission comparison names exactly what a pilot would add, and today's workflow has neither.
  assert.match(doc, /\| `id-token` \| none \| `write` \|/);
  assert.match(doc, /\| `attestations` \| none \| `write` \|/);
  assert.match(doc, /\| `contents` \| `read` \| `read` \|/);
  // The required sections are all present.
  for (const heading of ['Signing rules', 'The current verifier cannot check a manual pilot',
    'Independent policy and trust root', 'What verification would check, once supported',
    'Build proof and test proof stay separate', 'Permission comparison', 'Risk register', 'Costs and disclosure',
    'Stop procedure', 'Confirmed facts and assumptions', 'Limitations']) {
    assert.match(doc, new RegExp(`^#{2,3} [0-9. ]*${heading}`, 'm'), heading);
  }
  assert.equal(doc.match(/^\| R-\d+ \|/gm).length, 11);
});
