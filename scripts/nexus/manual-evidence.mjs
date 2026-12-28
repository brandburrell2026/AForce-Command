// Offline review only. No CLI, signing, dispatch, or release-gate output.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createGitHubReader, loadPinnedBytes, loadPolicy, snapshotTransport } from './evidence-collector.mjs';
import { createAttestationVerifier } from './attestation-verifier.mjs';

const fullName = 'brandburrell2026/AForce-Command';
const repoId = 1250747668;
const event = 'workflow_dispatch';
const subjectDigest = 'sha256:186ab6c158ec112e8269404332d520bf6e92565ff61e7e88f94e29d93e8f3ef7';
const digest = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const id = n => Number.isSafeInteger(n) && n > 0;
const repo = r => r?.id === repoId && r.full_name === fullName;
const green = r => r?.status === 'completed' && r.conclusion === 'success';
const report = reason => ({ releaseAuthorized: false, evidenceMatched: reason === null, reason });

export async function reviewManualSnapshot({ policyFile, pin, candidateDir, rootFile, snapshot, now = Date.now() }) {
  try {
    const p = loadPolicy(policyFile, { pin, candidateDir });
    const fresh = t => id(t) && t <= now && now - t <= 3600000;
    if (p.v !== 1 || p.event !== event || p.ref !== 'refs/heads/main' ||
        ![p.workflowId, p.runId, p.attempt, p.operatorId, p.reviewerId, p.authorId].every(id) ||
        [p.operatorId, p.authorId].includes(p.reviewerId) ||
        typeof p.sha !== 'string' || !/^[a-f0-9]{40}$/.test(p.sha) ||
        typeof p.workflowPath !== 'string' || !/^\.github\/workflows\/[\w-]+\.ya?ml$/.test(p.workflowPath) ||
        typeof p.job !== 'string' || !p.job.trim() || !fresh(p.reviewedAt)) return report('policy');
    const reader = createGitHubReader({ fullName, get: snapshotTransport(snapshot) });
    const read = async path => (await reader.read(reader.root + path)).body;
    const captured = Date.parse(snapshot.capturedAt);
    if (!fresh(captured) || !repo(await read('')) ||
        (await read('/branches/main')).commit.sha !== p.sha) return report('main');
    const page = await read('/actions/runs?head_sha=' + p.sha + '&per_page=100');
    const runs = page.workflow_runs;
    if (!Array.isArray(runs) || runs.length >= 100 || page.total_count !== runs.length ||
        runs.some(r => !id(r.workflow_id))) return report('inventory');
    const matches = runs.filter(r => r.workflow_id === p.workflowId);
    const r = matches[0];
    if (matches.length !== 1 || !green(r) || r.id !== p.runId || r.run_attempt !== p.attempt ||
        r.event !== event || r.path !== p.workflowPath || r.head_branch !== 'main' ||
        r.head_sha !== p.sha || !repo(r.repository) || !repo(r.head_repository) ||
        r.actor?.id !== p.operatorId || r.triggering_actor?.id !== p.operatorId ||
        !(Date.parse(r.created_at) >= p.reviewedAt && Date.parse(r.created_at) <= captured)) return report('run');
    const jobs = await read('/actions/runs/' + r.id + '/attempts/' + p.attempt + '/jobs?per_page=100');
    const j = jobs.jobs[0];
    if (!Array.isArray(jobs.jobs) || jobs.total_count !== 1 || jobs.jobs.length !== 1 || !green(j) || j.name !== p.job ||
        j.head_sha !== p.sha || j.run_id !== r.id || j.run_attempt !== p.attempt) return report('job');
    if (digest(readFileSync(new URL('./evidence/artifact.fixture.txt', import.meta.url))) !== subjectDigest) {
      return report('fixture');
    }
    const rows = (await read('/attestations/' + subjectDigest + '?per_page=100')).attestations;
    if (!Array.isArray(rows) || !rows.length || rows.length >= 100) return report('inventory');
    // Reuse the external-file boundary and digest enforcement before loading the root.
    const trustedRootBytes = loadPinnedBytes(rootFile, { pin: p.rootDigest, candidateDir });
    const check = await createAttestationVerifier({ trustedRootBytes, pin: p.rootDigest });
    const hits = rows.filter(({ bundle }) => {
      const result = check(bundle, { issuer: 'https://token.actions.githubusercontent.com',
        fullName, repoId, event, subjectDigest, workflowPath: p.workflowPath, sha: p.sha,
        runId: r.id, attempt: p.attempt });
      return result.trusted && !result.failures.length && result.signedAt >= Date.parse(r.created_at) &&
        result.signedAt <= captured;
    });
    return report(hits.length === 1 ? null : 'attestation');
  } catch { return report('unavailable'); }
}
