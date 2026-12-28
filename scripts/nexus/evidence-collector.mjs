// NEXUS 005-007 evidence collector. READ-ONLY. REPORT ONLY.
//
// Gathers evidence about one pull request and says whether it is eligible
// for human review. It approves nothing, reserves nothing, writes nothing
// and holds no deployment authority.
//
// It never runs, imports or parses code from the candidate checkout. The
// only candidate bytes it touches are an artifact file, which it hashes.
// This file holds no network client and takes no credential: the caller
// injects a transport that can only be asked to GET an allowlisted path.
// Evidence read from a replay snapshot or a test double is labelled as such
// and is never eligible; only the live transport's evidence can be.
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createAttestationVerifier } from './attestation-verifier.mjs';
import { liveGitHubTransport, transportMode } from './github-transport.mjs';

const sha = v => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v);
const dig = v => typeof v === 'string' && /^sha256:[0-9a-f]{64}$/.test(v);
const str = v => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(v);
const wfPath = v => typeof v === 'string' && /^\.github\/workflows\/[A-Za-z0-9._-]{1,64}$/.test(v);
/** API strings reach the report only as a known code or a timestamp, never free text. */
const CODES = new Set(['open', 'closed', 'queued', 'in_progress', 'completed', 'waiting', 'pending',
  'requested', 'success', 'failure', 'cancelled', 'skipped', 'neutral', 'timed_out', 'action_required',
  'stale', 'startup_failure']);
const code = v => (CODES.has(v) ? v : null);
const when = v => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/.test(v) ? v : null);
const num = v => Number.isSafeInteger(v) && v > 0;
const list = (v, ok) => Array.isArray(v) && v.length > 0 && v.every(ok);
const exact = (v, keys) => v != null && Object.getPrototypeOf(v) === Object.prototype &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const sha256 = bytes => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
/** Identities leave the collector only as a stable, non-reversible label. */
export const redact = login => `id-${createHash('sha256').update(String(login)).digest('hex').slice(0, 12)}`;

const SEG = '[A-Za-z0-9._-]+';
const ALLOWED = [
  '', `/pulls/\\d+`, `/pulls/\\d+/reviews\\?per_page=100`, `/pulls/\\d+/commits\\?per_page=100`,
  `/git/commits/[0-9a-f]{40}`, `/branches/${SEG}`, `/actions/runs\\?head_sha=[0-9a-f]{40}&per_page=100`,
  `/actions/runs/\\d+/attempts/\\d+/jobs\\?per_page=100`, `/commits/[0-9a-f]{40}/check-runs\\?per_page=100`,
  // NEXUS 007 inventory: attestations for one digest, and one run's stored artifacts.
  `/attestations/sha256:[0-9a-f]{64}\\?per_page=100`, `/actions/runs/\\d+/artifacts\\?per_page=100`,
];

/**
 * The only way the collector reaches GitHub. It can ask for a path and
 * nothing else: there is no method, body or header to set, and a path
 * outside the allowlist for this one repository is refused before the
 * transport is called. `get(path)` resolves to `{ body, observedAt }`.
 */
export function allowedPaths(fullName) {
  if (typeof fullName !== 'string' || !new RegExp(`^${SEG}/${SEG}$`).test(fullName)) throw new Error('repo');
  return ALLOWED.map(p => new RegExp(`^/repos/${fullName.replace(/[.]/g, '\\.')}${p}$`));
}
export function createGitHubReader({ fullName, get }) {
  const allowed = allowedPaths(fullName);
  const root = `/repos/${fullName}`;
  const calls = [];
  return {
    root,
    calls,
    async read(p) {
      if (typeof p !== 'string' || !allowed.some(r => r.test(p))) throw new Error('path_not_allowed');
      calls.push(p);
      const res = await get(p);
      if (!exact(res, ['body', 'observedAt']) || !num(res.observedAt)) throw new Error('bad_response');
      return res;
    },
  };
}

/**
 * Offline transport over a captured snapshot. Unknown paths are unavailable.
 * Paths listed in `notFound` replay GitHub answering "404 Not Found".
 */
export function snapshotTransport(snapshot) {
  const observedAt = Date.parse(snapshot.capturedAt);
  return async p => {
    if (Array.isArray(snapshot.notFound) && snapshot.notFound.includes(p)) throw new Error('not_found');
    if (!Object.hasOwn(snapshot.responses, p)) throw new Error('unavailable');
    return { body: structuredClone(snapshot.responses[p]), observedAt };
  };
}

const TARGET = ['provider', 'account', 'project', 'service', 'environment', 'branch'];
// What each observer must state for a target, beyond naming it: production
// and preview deployment, whether a Git repository is connected, and the
// provider's own settings revision. The last two are compared with the
// baseline the policy pinned, so a reconnect or a settings change blocks.
const STATE = ['autoDeploy', 'previews', 'gitConnection', 'settingsRevision'];
const CAPTURE = ['v', 'kind', 'repositoryId', 'event', 'pullRequest', 'checkoutSha', 'parents', 'workflowPath',
  'workflowSha', 'runId', 'runAttempt', 'artifactDigest'];
const captureOk = c => exact(c, CAPTURE) && c.v === 1 && c.kind === 'nexus-revision-capture' &&
  num(c.repositoryId) && ['pull_request', 'push'].includes(c.event) && (c.pullRequest === null || num(c.pullRequest)) &&
  sha(c.checkoutSha) && Array.isArray(c.parents) && c.parents.every(sha) && wfPath(c.workflowPath) &&
  sha(c.workflowSha) && num(c.runId) && num(c.runAttempt) && dig(c.artifactDigest);
const policyOk = p => exact(p, ['v', 'repo', 'baseBranch', 'maxAgeMs', 'approvers', 'minApprovals',
  'workflows', 'builder', 'attestation', 'providers', 'observers']) && p.v === 1 &&
  // Who may sign build evidence: the identity issuer, the one workflow that
  // builds, and the digest of the trust root the verifier must be given.
  exact(p.attestation, ['issuer', 'buildWorkflow', 'trustedRootDigest']) &&
  typeof p.attestation.issuer === 'string' && /^https:\/\/[a-z0-9.-]{1,100}$/.test(p.attestation.issuer) &&
  dig(p.attestation.trustedRootDigest) && Array.isArray(p.workflows) &&
  p.workflows.some(w => w?.path === p.attestation.buildWorkflow) &&
  exact(p.repo, ['id', 'fullName']) && num(p.repo.id) && str(p.repo.fullName) && str(p.baseBranch) &&
  num(p.maxAgeMs) && list(p.approvers, str) && num(p.minApprovals) && str(p.builder) &&
  list(p.workflows, w => exact(w, ['id', 'path', 'ranOn', 'jobs']) && num(w.id) && wfPath(w.path) &&
    ['test_merge', 'exact_head'].includes(w.ranOn) && list(w.jobs, str)) &&
  list(p.providers, t => exact(t, [...TARGET, 'baseline']) && TARGET.every(k => str(t[k])) &&
    exact(t.baseline, ['gitConnection', 'settingsRevision']) &&
    ['connected', 'disconnected'].includes(t.baseline.gitConnection) && str(t.baseline.settingsRevision)) &&
  list(p.observers, str) && new Set(p.observers).size >= 2;

/**
 * Load the policy from outside the candidate checkout and check it against
 * a digest the caller pinned in advance. Throws a reason code.
 */
export function loadPolicy(file, options) {
  return JSON.parse(loadPinnedBytes(file, options).toString('utf8'));
}

export function loadPinnedBytes(file, { pin, candidateDir }) {
  const f = realpathSync(file);
  const c = realpathSync(candidateDir);
  if (f.startsWith(c + path.sep)) throw new Error('policy_inside_candidate');
  const bytes = readFileSync(f);
  if (!dig(pin) || sha256(bytes) !== pin) throw new Error('policy_pin_mismatch');
  return bytes;
}

export async function collectEvidence({ policy, prNumber, get, artifactBytes, approvedDigest,
  provenance, observations, capture, trustedRootBytes, nowMs }) {
  const reasons = new Set();
  const sources = [];
  // 'live', 'replay' or 'test_double'. Decided by the transport module, not by input.
  const mode = transportMode(get);
  const report = { report: 'nexus-evidence', v: 1, generatedAt: num(nowMs) ? nowMs : null, mode,
    eligibility: 'review_only', eligibleForReview: false, reasons: [], unverified: [], subject: null, revision: null, runs: [], checks: [],
    approvals: [], artifact: null, inventory: [],
    // Two separate questions. Build proof: was this artifact built by the
    // approved workflow at the tested revision? Test proof: did the
    // required checks pass on that revision? Neither stands in for the other.
    buildProof: { state: 'not_checked' }, testProof: { state: 'unverified' }, sources,
    notice: 'Evidence for human review only. This report approves and authorizes nothing.' };
  const done = () => {
    if (mode !== 'live') reasons.add('not_live_evidence');
    const ages = sources.filter(s => num(s.observedAt)).map(s => nowMs - s.observedAt);
    report.evidenceAgeMs = ages.length ? { newest: Math.min(...ages), oldest: Math.max(...ages) } : null;
    report.reasons = [...reasons].sort();
    report.eligibleForReview = report.reasons.length === 0;
    return report;
  };
  if (!num(nowMs) || !num(prNumber) || !policyOk(policy)) {
    reasons.add(policyOk(policy) ? 'bad_input' : 'bad_policy');
    return done();
  }
  const old = at => !(num(at) && at <= nowMs && nowMs - at <= policy.maxAgeMs);
  const reader = createGitHubReader({ fullName: policy.repo.fullName, get });
  const read = async (kind, p) => {
    try {
      const res = await reader.read(reader.root + p);
      sources.push({ kind, path: reader.root + p, observedAt: res.observedAt });
      if (old(res.observedAt)) reasons.add('stale_source');
      return res.body;
    } catch {
      sources.push({ kind, path: reader.root + p, observedAt: null });
      reasons.add(`unavailable_${kind}`);
      return null;
    }
  };
  // An inventory read keeps three answers apart. `missing`: GitHub listed
  // the collection and it is empty; only that confirms absence.
  // `inaccessible`: nothing is known, either because there was no usable
  // answer or because GitHub said "not found", which it also says to a
  // caller who may not see the rows. `present`: rows were listed.
  const inventory = async (kind, p, rowsOf) => {
    const at = reader.root + p;
    try {
      const res = await reader.read(at);
      sources.push({ kind, path: at, observedAt: res.observedAt });
      if (old(res.observedAt)) reasons.add('stale_source');
      const rows = rowsOf(res.body);
      if (!Array.isArray(rows)) return { state: 'inaccessible', answer: 'malformed', rows: [] };
      if (rows.length >= 100) reasons.add('evidence_truncated');
      return rows.length ? { state: 'present', answer: 'listed', rows } : { state: 'missing', answer: 'empty', rows };
    } catch (err) {
      sources.push({ kind, path: at, observedAt: null });
      return { state: 'inaccessible', rows: [],
        answer: err?.message === 'not_found' ? 'not_found_unconfirmed' : 'no_answer' };
    }
  };
  const full = (kind, rows) => {
    if (!Array.isArray(rows)) { reasons.add(`unavailable_${kind}`); return []; }
    if (rows.length >= 100) reasons.add('evidence_truncated');
    return rows;
  };

  // 1. Repository and pull request: exact head, base and GitHub's test merge.
  const repo = await read('repository', '');
  if (repo && repo.id !== policy.repo.id) reasons.add('wrong_repository');
  const pr = await read('pull_request', `/pulls/${prNumber}`);
  if (!pr || !sha(pr.head?.sha) || !sha(pr.base?.sha)) {
    reasons.add('unavailable_pull_request');
    return done();
  }
  const head = pr.head.sha;
  const merge = sha(pr.merge_commit_sha) ? pr.merge_commit_sha : null;
  report.subject = { repoId: policy.repo.id, pullRequest: prNumber, state: code(pr.state),
    head, base: pr.base.sha, testMerge: merge };
  if (pr.state !== 'open') reasons.add('pr_not_open');
  if (pr.draft !== false) reasons.add('pr_draft');
  if (pr.base.ref !== policy.baseBranch) reasons.add('wrong_base_branch');
  if (pr.head.repo?.id !== policy.repo.id || pr.base.repo?.id !== policy.repo.id) reasons.add('foreign_repository');
  if (pr.mergeable !== true || !merge) reasons.add('test_merge_unavailable');
  let mergeAt = NaN;
  if (merge) {
    const commit = await read('test_merge', `/git/commits/${merge}`);
    mergeAt = Date.parse(commit?.committer?.date ?? '');
    const parents = (commit?.parents ?? []).map(x => x.sha);
    if (commit && (parents.length !== 2 || parents[0] !== pr.base.sha || parents[1] !== head)) {
      reasons.add('test_merge_not_head_on_base');
    }
  }
  const tip = await read('base_branch', `/branches/${policy.baseBranch}`);
  if (tip && tip.commit?.sha !== pr.base.sha) reasons.add('base_moved');

  // 2. Identities: who wrote the revision, and who approved this exact head.
  const commits = full('commits', await read('commits', `/pulls/${prNumber}/commits?per_page=100`));
  const authors = new Set([pr.user?.login]);
  for (const c of commits) for (const who of [c.author?.login, c.committer?.login]) authors.add(who);
  if ([...authors].some(a => typeof a !== 'string')) reasons.add('unidentified_author');
  if (commits.length && commits.at(-1).sha !== head) reasons.add('head_mismatch');
  const latest = new Map();
  for (const r of full('reviews', await read('reviews', `/pulls/${prNumber}/reviews?per_page=100`))) {
    if (typeof r.user?.login === 'string' && r.state !== 'COMMENTED') latest.set(r.user.login, r);
  }
  const why = new Set();
  for (const [login, r] of latest) {
    if (r.state === 'CHANGES_REQUESTED' && policy.approvers.includes(login)) reasons.add('changes_requested');
    if (r.state !== 'APPROVED') continue;
    if (authors.has(login)) why.add('self_approval');
    else if (!policy.approvers.includes(login)) why.add('approver_not_authorized');
    else if (r.commit_id !== head) why.add('approval_not_on_head');
    else if (old(Date.parse(r.submitted_at))) why.add('stale_approval');
    else report.approvals.push({ by: redact(login), on: r.commit_id, at: when(r.submitted_at) });
  }
  if (report.approvals.length < policy.minApprovals) {
    reasons.add('missing_approval');
    for (const w of why) reasons.add(w);
  }

  // 3. Required workflows by fixed ID, latest attempt, and their checks.
  const runs = (await read('workflow_runs', `/actions/runs?head_sha=${head}&per_page=100`))?.workflow_runs;
  const checks = (await read('check_runs', `/commits/${head}/check-runs?per_page=100`))?.check_runs;
  const allRuns = full('workflow_runs', runs);
  const allChecks = full('check_runs', checks);
  const verified = [];
  const chosen = new Map();
  const awaiting = [];
  for (const w of policy.workflows) {
    const event = w.ranOn === 'test_merge' ? 'pull_request' : 'push';
    const mine = allRuns.filter(r => r.workflow_id === w.id);
    if (mine.length === 0) {
      reasons.add(allRuns.some(r => r.path === w.path) ? 'substituted_workflow' : 'missing_workflow_run');
      continue;
    }
    if (mine.some(r => r.path !== w.path)) { reasons.add('substituted_workflow'); continue; }
    const fit = mine.filter(r => r.head_sha === head && r.head_repository?.id === policy.repo.id &&
      r.event === event).sort((a, b) => b.run_number - a.run_number || b.run_attempt - a.run_attempt);
    if (fit.length === 0) { reasons.add('wrong_revision_kind'); continue; }
    const run = fit[0];
    chosen.set(w.path, { w, run });
    // A pull_request run names the PR head, not the merge commit it tested,
    // and no route read here links the two. So a test-merge run is never
    // proven to have tested the current test merge: it is flagged, and it
    // is ruled out when it started before that merge commit existed (for
    // example, green checks from before the base branch moved).
    // NEXUS 007: the one thing that can lift this is an attestation the
    // pinned verifier accepts, issued to this very run and attempt for the
    // test merge commit. That is decided in step 3c.
    const linkage = w.ranOn === 'exact_head' ? 'head_sha' : 'unverified';
    const row = { workflowId: w.id, runId: run.id, attempt: run.run_attempt, ranOn: w.ranOn, linkage,
      status: code(run.status), conclusion: code(run.conclusion), updatedAt: when(run.updated_at) };
    chosen.get(w.path).row = row;
    report.runs.push(row);
    if (run.status !== 'completed') { reasons.add('run_incomplete'); continue; }
    if (run.conclusion !== 'success') {
      reasons.add(['skipped', 'cancelled'].includes(run.conclusion) ? `run_${run.conclusion}` : 'run_failed');
      continue;
    }
    if (old(Date.parse(run.updated_at))) reasons.add('stale_run');
    if (linkage === 'unverified') awaiting.push({ row, run });
    const jobs = full('jobs', (await read('jobs',
      `/actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`))?.jobs);
    let green = jobs.length > 0;
    for (const name of w.jobs) {
      const job = jobs.find(j => j.name === name);
      if (jobs.filter(j => j.name === name).length > 1) { reasons.add('duplicate_check'); green = false; }
      const bad = !job ? 'missing_check'
        : job.head_sha !== head ? 'check_wrong_revision'
          : job.run_attempt !== run.run_attempt ? 'attempt_mismatch'
            : ['skipped', 'cancelled'].includes(job.conclusion) ? `check_${job.conclusion}`
              : job.conclusion !== 'success' ? 'check_failed' : null;
      // The newest check of that name on the head must be this very job.
      const named = allChecks.filter(c => c.name === name).sort((a, b) => b.id - a.id)[0];
      const swapped = job && (!named || named.id !== job.id || named.app?.slug !== 'github-actions' ||
        named.conclusion !== 'success' || named.head_sha !== head) ? 'substituted_check' : null;
      for (const r of [bad, swapped]) if (r) { reasons.add(r); green = false; }
      report.checks.push({ name, workflowId: w.id, runId: run.id, attempt: run.run_attempt,
        conclusion: code(job?.conclusion), ok: !bad && !swapped });
    }
    if (green) verified.push({ workflowId: w.id, runId: run.id, attempt: run.run_attempt, ranOn: w.ranOn });
  }

  // 3c. Attestations: inventory first, then verification by the established
  // verifier under the trust root the policy pinned. Only GitHub's listing
  // and the artifact bytes we hashed ourselves are inputs; nothing is run.
  const build = chosen.get(policy.attestation.buildWorkflow);
  const digest = artifactBytes instanceof Uint8Array ? sha256(artifactBytes) : null;
  if (digest) {
    const found = await inventory('attestations', `/attestations/${digest}?per_page=100`, b => b?.attestations);
    const bundles = found.rows.slice(0, 20).map(r => r?.bundle).filter(b => b && typeof b === 'object');
    let check = null;
    let blocked = null;
    if (found.state === 'present') {
      try {
        check = await createAttestationVerifier({ trustedRootBytes, pin: policy.attestation.trustedRootDigest });
      } catch (err) {
        blocked = ['missing_trust_root', 'trust_root_pin_mismatch', 'verifier_unavailable', 'bad_trust_root']
          .includes(err?.message) ? err.message : 'verifier_unavailable';
        reasons.add(blocked);
      }
    }
    const why = new Set();
    let trusted = 0;
    // Does a trusted attestation bind this run, attempt, event and commit?
    const boundTo = ({ w, run }, collect) => {
      const x = { issuer: policy.attestation.issuer, repoId: policy.repo.id, fullName: policy.repo.fullName,
        workflowPath: w.path, sha: w.ranOn === 'test_merge' ? merge : head,
        event: w.ranOn === 'test_merge' ? 'pull_request' : 'push', runId: run.id, attempt: run.run_attempt,
        subjectDigest: digest };
      if (!check || !sha(x.sha)) return null;
      let hit = null;
      trusted = 0;
      for (const b of bundles) {
        const r = check(b, x);
        if (!r.trusted) continue;
        trusted += 1;
        const failures = [...r.failures, ...(old(r.signedAt) ? ['stale_attestation'] : [])];
        if (failures.length === 0) hit = hit ?? r;
        else if (collect) for (const f of failures) why.add(f);
      }
      return hit;
    };
    const proof = build ? boundTo(build, true) : null;
    const state = proof ? 'verified' : found.state === 'present' ? (blocked ? 'not_checked' : 'rejected') : found.state;
    report.inventory.push({ kind: 'attestations', subject: digest, state: found.state, answer: found.answer,
      listed: found.rows.length, trusted });
    report.buildProof = { state, verifier: 'sigstore', workflow: policy.attestation.buildWorkflow,
      runId: build?.run.id ?? null, attempt: build?.run.run_attempt ?? null,
      revisionKind: build?.w.ranOn ?? null, revision: build ? (build.w.ranOn === 'test_merge' ? merge : head) : null,
      signedAt: proof ? new Date(proof.signedAt).toISOString() : null };
    if (!proof && !blocked) {
      if (found.state === 'missing') reasons.add('build_attestation_missing');
      else if (found.state === 'inaccessible') reasons.add('build_attestation_inaccessible');
      else if (!build) reasons.add('build_run_unresolved');
      else if (why.size === 0) reasons.add('attestation_rejected');
      else for (const r of why) reasons.add(r);
    }
    // Authenticated test linkage, per run. The build attestation counts for
    // its own run only; every other test-merge run needs its own.
    for (const u of awaiting) {
      const at = [...chosen.values()].find(c => c.row === u.row);
      if (at && boundTo(at, false)) u.row.linkage = 'authenticated';
    }
    // Stored run artifacts are listed for the record. They are not proof:
    // GitHub's digest is of an archive the collector does not open.
    if (build) {
      const kept = await inventory('run_artifacts', `/actions/runs/${build.run.id}/artifacts?per_page=100`, b => b?.artifacts);
      report.inventory.push({ kind: 'run_artifacts', runId: build.run.id, state: kept.state, answer: kept.answer,
        listed: kept.rows.length, trusted: 0 });
    }
  }
  for (const { row, run } of awaiting) {
    if (row.linkage === 'authenticated') continue;
    reasons.add('test_merge_linkage_unverified');
    if (!report.unverified.includes('test_merge_linkage')) report.unverified.push('test_merge_linkage');
    if (!(Date.parse(run.run_started_at) >= mergeAt)) reasons.add('ci_predates_test_merge');
  }
  const linked = report.runs.length === policy.workflows.length &&
    report.runs.every(r => ['head_sha', 'authenticated'].includes(r.linkage));
  report.testProof = { state: verified.length === policy.workflows.length && linked ? 'verified' : 'unverified',
    required: policy.workflows.length, passed: verified.length,
    linkage: linked ? (report.runs.some(r => r.linkage === 'authenticated') ? 'authenticated' : 'head_sha') : 'unverified' };

  // 3b. The CI revision capture: an unsigned statement by the candidate
  // about what it checked out. Every field is compared with GitHub's own
  // metadata. Agreement corroborates; it never replaces that metadata, and
  // it does not lift the test-merge block.
  if (capture === undefined) reasons.add('missing_revision_capture');
  else if (!captureOk(capture)) reasons.add('bad_revision_capture');
  else {
    const at = chosen.get(capture.workflowPath);
    const before = reasons.size;
    const fail = r => reasons.add(r);
    if (capture.repositoryId !== policy.repo.id) fail('capture_wrong_repository');
    if (!at) fail('capture_substituted_workflow');
    else {
      const testMerge = at.w.ranOn === 'test_merge';
      const expected = testMerge ? merge : head;
      if (capture.runId !== at.run.id || capture.runAttempt !== at.run.run_attempt) fail('capture_not_latest_run');
      if (capture.event !== (testMerge ? 'pull_request' : 'push')) fail('capture_wrong_revision_kind');
      if (capture.pullRequest !== (testMerge ? prNumber : null)) fail('capture_wrong_pull_request');
      if (capture.checkoutSha !== expected) fail('capture_wrong_checkout');
      if (capture.workflowSha !== expected) fail('capture_substituted_workflow');
      // Parents, in order, as GitHub records them for that commit.
      const commit = expected ? await read('checkout_commit', `/git/commits/${expected}`) : null;
      const parents = Array.isArray(commit?.parents) ? commit.parents.map(x => x.sha) : null;
      if (!parents || parents.length !== capture.parents.length ||
        parents.some((s, i) => s !== capture.parents[i])) fail('capture_parent_mismatch');
      if (!(artifactBytes instanceof Uint8Array) || capture.artifactDigest !== sha256(artifactBytes)) {
        fail('capture_artifact_mismatch');
      }
      report.revision = { kind: at.w.ranOn, checkout: capture.checkoutSha, parents: capture.parents,
        runId: capture.runId, attempt: capture.runAttempt, statedBy: 'candidate_unsigned',
        agreesWithGitHub: reasons.size === before, linkage: at.row?.linkage ?? 'unverified' };
    }
  }

  // 4. Nothing may have moved while we looked.
  const again = await read('pull_request_recheck', `/pulls/${prNumber}`);
  if (again && (again.head?.sha !== head || again.base?.sha !== pr.base.sha ||
    again.merge_commit_sha !== pr.merge_commit_sha || again.state !== pr.state)) reasons.add('revision_moved');

  // 5. Artifact bytes, approved digest and build provenance.
  if (!(artifactBytes instanceof Uint8Array)) reasons.add('missing_artifact');
  else {
    const computed = sha256(artifactBytes);
    report.artifact = { computed, approved: dig(approvedDigest) ? approvedDigest : null };
    if (!dig(approvedDigest)) reasons.add('missing_approved_digest');
    else if (computed !== approvedDigest) reasons.add('artifact_digest_mismatch');
    const p = provenance;
    if (!exact(p, ['subject', 'builder', 'source', 'run']) || !exact(p.source, ['repo', 'commit', 'kind']) ||
      !exact(p.run, ['workflowId', 'runId', 'attempt'])) reasons.add('missing_provenance');
    else {
      if (p.subject !== computed) reasons.add('provenance_subject_mismatch');
      if (p.builder !== policy.builder) reasons.add('wrong_builder');
      const built = p.source.kind === 'exact_head' ? head : p.source.kind === 'test_merge' ? merge : null;
      if (p.source.repo !== policy.repo.id || !built || p.source.commit !== built) reasons.add('provenance_wrong_revision');
      const by = verified.find(v => v.workflowId === p.run.workflowId && v.runId === p.run.runId &&
        v.attempt === p.run.attempt);
      if (!by) reasons.add('provenance_unverified_run');
      // The build must claim the same kind of revision its run actually tested.
      else if (by.ranOn !== p.source.kind) reasons.add('provenance_wrong_revision_kind');
    }
  }

  // 6. Provider state: stated by independent observers, never inferred.
  const seen = new Set();
  for (const o of Array.isArray(observations) ? observations : []) {
    if (!exact(o, ['observer', 'observedAt', 'status', 'targets']) || !policy.observers.includes(o.observer) ||
      seen.has(o.observer) || authors.has(o.observer)) { reasons.add('provider_observation_invalid'); continue; }
    sources.push({ kind: 'provider_observation', path: redact(o.observer), observedAt: num(o.observedAt) ? o.observedAt : null });
    if (o.status !== 'observed' || !Array.isArray(o.targets)) { reasons.add('provider_unavailable'); continue; }
    if (old(o.observedAt)) { reasons.add('stale_observation'); continue; }
    seen.add(o.observer);
    const same = (a, b) => TARGET.every(k => a?.[k] === b[k]);
    // One row per target. A second row for the same target, agreeing or not, is a conflict.
    const keys = o.targets.map(x => JSON.stringify(TARGET.map(k => x?.[k])));
    if (new Set(keys).size !== keys.length) reasons.add('conflicting_provider_target');
    for (const t of policy.providers) {
      const row = o.targets.find(x => exact(x, [...TARGET, ...STATE]) && same(x, t));
      if (!row) { reasons.add('provider_target_unobserved'); continue; }
      if (row.autoDeploy !== 'disabled') reasons.add('auto_deploy_active');
      if (row.previews !== 'disabled') reasons.add('previews_active');
      if (row.gitConnection !== t.baseline.gitConnection) {
        reasons.add(row.gitConnection === 'connected' ? 'provider_reconnected' : 'provider_changed');
      }
      if (row.settingsRevision !== t.baseline.settingsRevision) reasons.add('provider_changed');
    }
    if (o.targets.some(x => !policy.providers.some(t => exact(x, [...TARGET, ...STATE]) && same(x, t)))) {
      reasons.add('unexpected_provider_target');
    }
  }
  if (seen.size < 2) reasons.add('provider_unobserved');
  return done();
}

// node scripts/nexus/evidence-collector.mjs --policy F --pin sha256:… --candidate D --pr N
//   (--snapshot F --now MS | --live yes) [--artifact F --approved-digest sha256:… --provenance F --observations F --capture F --trusted-root F]
// --snapshot replays a capture and is never eligible. --live reads public
// GitHub metadata without credentials. Prints the report; writes nothing.
function liveOrReplay(a, json) {
  if ((a.live === undefined) === (a.snapshot === undefined) || (a.live && (a.live !== 'yes' || a.now))) {
    throw new Error('bad_arguments');
  }
  return a.live ? { nowMs: Date.now(), get: liveGitHubTransport() }
    : { nowMs: Number(a.now), get: snapshotTransport(json(a.snapshot)) };
}

export async function runCli(argv) {
  const a = Object.create(null);
  const json = f => JSON.parse(readFileSync(f, 'utf8'));
  let input;
  try {
    for (let i = 0; i < argv.length; i += 2) {
      if (!/^--[a-z-]+$/.test(argv[i]) || typeof argv[i + 1] !== 'string') throw new Error('bad_arguments');
      a[argv[i].slice(2)] = argv[i + 1];
    }
    input = { policy: loadPolicy(a.policy, { pin: a.pin, candidateDir: a.candidate }),
      prNumber: Number(a.pr), ...liveOrReplay(a, json),
      artifactBytes: a.artifact ? readFileSync(a.artifact) : undefined, approvedDigest: a['approved-digest'],
      provenance: a.provenance ? json(a.provenance) : undefined,
      observations: a.observations ? json(a.observations) : undefined,
      capture: a.capture ? json(a.capture) : undefined,
      trustedRootBytes: a['trusted-root'] ? readFileSync(a['trusted-root']) : undefined };
  } catch (err) {
    const known = ['policy_inside_candidate', 'policy_pin_mismatch', 'bad_arguments'];
    return { report: 'nexus-evidence', v: 1, mode: null, eligibility: 'review_only', eligibleForReview: false,
      reasons: [known.includes(err.message) ? err.message : 'unreadable_input'] };
  }
  return collectEvidence(input);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = await runCli(process.argv.slice(2));
  console.log(JSON.stringify(out, null, 2));
  process.exitCode = out.eligibleForReview ? 0 : 1;
}
