// NEXUS 006 revision capture. READ-ONLY. Runs inside CI on the candidate.
//
// Prints what this job actually checked out: the commit, its parents in
// order, the pull request, the repository ID, the workflow file, the run
// and attempt, and the digest of a harmless fixture. It writes no file,
// uses no credential and contacts nothing.
//
// The output is an UNSIGNED CANDIDATE ASSERTION. The candidate controls
// this script and the workflow that runs it, so the capture proves nothing
// by itself. The collector compares it with GitHub's own metadata and never
// trusts it.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const sha = v => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v);

/** Build the capture from a raw commit object and the Actions environment. */
export function buildCapture({ headSha, commitObject, env, artifactBytes }) {
  const parents = String(commitObject).split('\n\n')[0].split('\n')
    .filter(l => l.startsWith('parent ')).map(l => l.slice(7).trim());
  const pr = /^refs\/pull\/(\d+)\/merge$/.exec(env.GITHUB_REF ?? '');
  const file = /^[^@]+?\/(\.github\/workflows\/[A-Za-z0-9._-]+)@/.exec(env.GITHUB_WORKFLOW_REF ?? '');
  const capture = {
    v: 1,
    kind: 'nexus-revision-capture',
    repositoryId: Number(env.GITHUB_REPOSITORY_ID),
    event: env.GITHUB_EVENT_NAME,
    pullRequest: pr ? Number(pr[1]) : null,
    checkoutSha: headSha,
    parents,
    workflowPath: file ? file[1] : null,
    workflowSha: env.GITHUB_WORKFLOW_SHA,
    runId: Number(env.GITHUB_RUN_ID),
    runAttempt: Number(env.GITHUB_RUN_ATTEMPT),
    artifactDigest: `sha256:${createHash('sha256').update(artifactBytes).digest('hex')}`,
  };
  if (!sha(capture.checkoutSha) || !parents.every(sha) || !sha(capture.workflowSha) ||
    !capture.workflowPath || !['pull_request', 'push'].includes(capture.event) ||
    ![capture.repositoryId, capture.runId, capture.runAttempt].every(n => Number.isSafeInteger(n) && n > 0)) {
    throw new Error('incomplete_capture');
  }
  return capture;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // `cat-file` prints the stored commit, so parents show even in a shallow clone.
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  const headSha = git('rev-parse', 'HEAD');
  const capture = buildCapture({ headSha, commitObject: git('cat-file', '-p', headSha), env: process.env,
    artifactBytes: readFileSync(new URL('./evidence/artifact.fixture.txt', import.meta.url)) });
  console.log(`NEXUS-REVISION-CAPTURE ${JSON.stringify(capture)}`);
}
