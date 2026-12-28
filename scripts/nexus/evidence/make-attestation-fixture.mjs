// NEXUS 007 fixture generator. DEVELOPMENT TOOL. Not run by tests or CI.
//
// Makes the synthetic attestation bundles and the synthetic trust root the
// tests verify offline. It uses the sigstore project's own mock certificate
// authority and logs (@sigstore/mock) and its signer (@sigstore/sign): no
// cryptography is written here. Every key is generated in memory, used once
// and discarded; no private key is written anywhere, and nothing here can
// produce evidence a real trust root would accept.
//
// To regenerate, in an empty directory outside the repository:
//   npm i --ignore-scripts @sigstore/mock@0.13.3 @sigstore/sign@5.1.3 @sigstore/bundle@5.0.1 @sigstore/protobuf-specs
//   cp <repo>/scripts/nexus/evidence/make-attestation-fixture.mjs .
//   node make-attestation-fixture.mjs <repo>/scripts/nexus/evidence
// The mock intercepts the signer's requests in-process; nothing is sent.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import timers from 'node:test';
import { bundleToJSON } from '@sigstore/bundle';
import mockPkg from '@sigstore/mock';
import mockKey from '@sigstore/mock/dist/util/key.js';
import mockHttp from '@sigstore/mock/dist/mock.js';
import specs from '@sigstore/protobuf-specs';
import { DSSEBundleBuilder, FulcioSigner, RekorWitness } from '@sigstore/sign';

const { fulcioHandler, initializeCA, initializeCTLog, initializeTLog, rekorHandler } = mockPkg;
const out = process.argv[2];
const artifact = readFileSync(path.join(out, 'artifact.fixture.txt'));
const sha256 = b => createHash('sha256').update(b).digest('hex');

// These mirror the synthetic world in evidence-collector.test.mjs.
const NOW = Date.parse('2026-12-01T12:00:00Z');
const REPO = 'synthetic-org/synthetic-repo';
const [HEAD, MERGE, OTHER] = ['a', 'c', 'd'].map(c => c.repeat(40));
const ISSUER = 'https://token.actions.githubusercontent.com';
const FULCIO = 'https://fulcio.mock.invalid';
const REKOR = 'https://rekor.mock.invalid';

async function authority(clock) {
  const ctlog = await initializeCTLog(mockKey.generateKeyPair(), clock);
  const ca = await initializeCA(mockKey.generateKeyPair(), ctlog, clock);
  const tlog = await initializeTLog(REKOR, mockKey.generateKeyPair(), clock);
  return { ctlog, ca, tlog };
}
const signedAt = new Date(NOW - 360_000);
// The mock dates its root certificates from the wall clock, so hold the
// clock inside the synthetic world while the authorities are created.
timers.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-01T00:00:00Z') });
const trusted = await authority(signedAt);
const old = await authority(new Date(NOW - 2 * 3_600_000));
const stranger = await authority(signedAt);
timers.mock.timers.reset();

const validFor = { start: new Date('2026-01-01T00:00:00Z') };
const logKey = k => ({ rawBytes: k, keyDetails: specs.PublicKeyDetails.PKIX_ECDSA_P256_SHA_256, validFor });
const trustedRoot = specs.TrustedRoot.toJSON({
  mediaType: 'application/vnd.dev.sigstore.trustedroot+json;version=0.1',
  tlogs: [trusted, old].map(a => ({ baseUrl: REKOR, hashAlgorithm: specs.HashAlgorithm.SHA2_256,
    publicKey: logKey(a.tlog.publicKey), logId: { keyId: createHash('sha256').update(a.tlog.publicKey).digest() } })),
  certificateAuthorities: [trusted, old].map(a => ({ subject: { organization: 'sigstore.mock', commonName: 'sigstore' },
    uri: FULCIO, certChain: { certificates: [{ rawBytes: Buffer.from(a.ca.rootCertificate.buffer) }] }, validFor })),
  ctlogs: [trusted, old].map(a => ({ baseUrl: 'https://ctfe.mock.invalid', hashAlgorithm: specs.HashAlgorithm.SHA2_256,
    publicKey: logKey(a.ctlog.publicKey), logId: { keyId: Buffer.from(a.ctlog.logID.buffer) } })),
  timestampAuthorities: [],
});

const jwt = claims => ['{"alg":"none"}', JSON.stringify(claims), 'unsigned']
  .map(p => Buffer.from(p).toString('base64url')).join('.');

async function attest(change = {}, { by = trusted, subject = sha256(artifact), alter = s => s } = {}) {
  const c = { workflow: 'ci.yml', runId: 8001, attempt: 2, sha: HEAD, event: 'push', ref: 'refs/heads/feature',
    issuer: ISSUER, repositoryId: 9001, ...change };
  const signer = `${REPO}/.github/workflows/${c.workflow}@${c.ref}`;
  const claims = { iss: c.issuer, sub: `repo:${REPO}:ref:${c.ref}`, san: `https://github.com/${signer}`, event_name: c.event, sha: c.sha, ref: c.ref,
    repository: REPO, repository_id: String(c.repositoryId), repository_owner: 'synthetic-org',
    repository_owner_id: '9000', job_workflow_ref: signer, job_workflow_sha: c.sha, workflow_ref: signer,
    workflow_sha: c.sha, runner_environment: 'github-hosted', run_id: String(c.runId),
    run_attempt: String(c.attempt), repository_visibility: 'public' };
  mockHttp.mock(FULCIO, fulcioHandler(by.ca, { subjectClaim: 'san' }));
  mockHttp.mock(REKOR, rekorHandler(by.tlog));
  const builder = new DSSEBundleBuilder({
    signer: new FulcioSigner({ fulcioBaseURL: FULCIO, identityProvider: { getToken: async () => jwt(claims) } }),
    witnesses: [new RekorWitness({ rekorBaseURL: REKOR, entryType: 'intoto' })],
  });
  // The shape GitHub's build-provenance action signs (SLSA provenance v1).
  const statement = alter({ _type: 'https://in-toto.io/Statement/v1',
    subject: [{ name: 'artifact.fixture.txt', digest: { sha256: subject } }],
    predicateType: 'https://slsa.dev/provenance/v1',
    predicate: {
      buildDefinition: {
        buildType: 'https://actions.github.io/buildtypes/workflow/v1',
        externalParameters: { workflow: { ref: c.ref, repository: `https://github.com/${REPO}`,
          path: `.github/workflows/${c.workflow}` } },
        internalParameters: { github: { event_name: c.event, repository_id: String(c.repositoryId),
          repository_owner_id: '9000', runner_environment: 'github-hosted' } },
        resolvedDependencies: [{ uri: `git+https://github.com/${REPO}@${c.ref}`, digest: { gitCommit: c.sha } }],
      },
      runDetails: {
        builder: { id: `https://github.com/${signer}` },
        metadata: { invocationId: `https://github.com/${REPO}/actions/runs/${c.runId}/attempts/${c.attempt}` },
      },
    } });
  return bundleToJSON(await builder.create({ data: Buffer.from(JSON.stringify(statement)),
    type: 'application/vnd.in-toto+json' }));
}

const merged = { sha: MERGE, event: 'pull_request', ref: 'refs/pull/7/merge' };
const bundles = {
  build: await attest(),
  mergeCi: await attest(merged),
  mergeNexus: await attest({ ...merged, workflow: 'nexus.yml', runId: 8002 }),
  wrongIssuer: await attest({ issuer: 'https://issuer.example.invalid' }),
  wrongBuilder: await attest({ workflow: 'other.yml' }),
  oldAttempt: await attest({ attempt: 1 }),
  wrongRevision: await attest({ sha: OTHER }),
  wrongRepository: await attest({ repositoryId: 9002 }),
  wrongEvent: await attest({ event: 'pull_request' }),
  wrongSubject: await attest({}, { subject: sha256(Buffer.from('other bytes')) }),
  stale: await attest({}, { by: old }),
  untrustedRoot: await attest({}, { by: stranger }),
  // Correctly signed by the right run for the right bytes, but not build provenance.
  sbom: await attest({}, { alter: s => ({ ...s, predicateType: 'https://spdx.dev/Document',
    predicate: { spdxVersion: 'SPDX-2.3', name: 'synthetic' } }) }),
  otherPredicateType: await attest({}, { alter: s => ({ ...s, predicateType: 'https://slsa.dev/provenance/v0.2' }) }),
  oldStatementType: await attest({}, { alter: s => ({ ...s, _type: 'https://in-toto.io/Statement/v0.1' }) }),
  emptyProvenance: await attest({}, { alter: s => ({ ...s, predicate: {} }) }),
  // Provenance that disagrees with the certificate that signed it.
  provenanceOtherRun: await attest({}, { alter: s => { s.predicate.runDetails.metadata.invocationId =
    `https://github.com/${REPO}/actions/runs/7000/attempts/1`; return s; } }),
  provenanceOtherBuilder: await attest({}, { alter: s => { s.predicate.runDetails.builder.id =
    `https://github.com/${REPO}/.github/workflows/other.yml@refs/heads/feature`; return s; } }),
  provenanceOtherWorkflow: await attest({}, { alter: s => {
    s.predicate.buildDefinition.externalParameters.workflow.path = '.github/workflows/other.yml'; return s; } }),
  provenanceOtherCommit: await attest({}, { alter: s => {
    s.predicate.buildDefinition.resolvedDependencies[0].digest.gitCommit = OTHER; return s; } }),
  provenanceOtherBuildType: await attest({}, { alter: s => {
    s.predicate.buildDefinition.buildType = 'https://example.invalid/buildtypes/custom/v1'; return s; } }),
};

writeFileSync(path.join(out, 'trusted-root.fixture.json'), `${JSON.stringify(trustedRoot, null, 1)}\n`);
writeFileSync(path.join(out, 'attestations.fixture.json'), `${JSON.stringify({
  note: 'SYNTHETIC. Signed by an in-memory mock authority whose keys were discarded. Proves nothing about any real build.',
  signedAt: signedAt.toISOString(), subject: `sha256:${sha256(artifact)}`, bundles }, null, 1)}\n`);
console.log(Object.keys(bundles).join(' '));
