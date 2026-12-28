// NEXUS 007 attestation verifier. READ-ONLY. REPORT ONLY.
//
// A thin wrapper around the sigstore project's own verifier
// (@sigstore/verify, pinned in pnpm-lock.yaml). All cryptography, the
// certificate chain, the transparency-log checks and the identity policy
// are the library's. Nothing here signs, holds a key, opens a connection or
// runs an artifact: it is handed bundle JSON and a trust root, and answers.
//
// The trust root is not chosen here. It is supplied by the caller and must
// match a digest pinned in the policy, which itself sits outside the
// candidate checkout. Whoever pins the policy decides who is trusted.
//
// Identity is decided by the signing certificate (the fields the issuer
// vouches for). The signed statement must also be build provenance and
// nothing else: an in-toto Statement v1 carrying SLSA provenance v1 that
// names the same workflow, builder, commit and run as the certificate.
// The provenance is written by the build, so it can only narrow the
// answer: it is never trusted in place of the certificate.
import { createHash } from 'node:crypto';

const FULCIO = [1, 3, 6, 1, 4, 1, 57264, 1];
const STATEMENT_V1 = 'https://in-toto.io/Statement/v1';
const SLSA_PROVENANCE_V1 = 'https://slsa.dev/provenance/v1';
const GITHUB_WORKFLOW_BUILD = 'https://actions.github.io/buildtypes/workflow/v1';
/** DER UTF8String, as the certificate carries these fields. Encoding only. */
const utf8 = text => {
  const b = Buffer.from(String(text), 'utf8');
  if (b.length > 255) throw new Error('value_too_long');
  return Buffer.concat([Buffer.from(b.length < 128 ? [0x0c, b.length] : [0x0c, 0x81, b.length]), b]);
};
const field = (n, text) => ({ oids: [{ oid: { id: [...FULCIO, n] }, value: utf8(text) }] });
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const defaultLoad = async () => {
  const [verify, bundle, specs] = await Promise.all([import('@sigstore/verify'), import('@sigstore/bundle'),
    import('@sigstore/protobuf-specs')]);
  return { verify, bundle, specs };
};

/**
 * Build a verifier bound to one pinned trust root. Throws a reason code:
 * `missing_trust_root`, `trust_root_pin_mismatch`, `verifier_unavailable`
 * or `bad_trust_root`.
 */
export async function createAttestationVerifier({ trustedRootBytes, pin, load = defaultLoad }) {
  if (!(trustedRootBytes instanceof Uint8Array)) throw new Error('missing_trust_root');
  if (`sha256:${createHash('sha256').update(trustedRootBytes).digest('hex')}` !== pin) {
    throw new Error('trust_root_pin_mismatch');
  }
  let lib;
  try { lib = await load(); } catch { throw new Error('verifier_unavailable'); }
  let verifier;
  try {
    const root = lib.specs.TrustedRoot.fromJSON(JSON.parse(Buffer.from(trustedRootBytes).toString('utf8')));
    // Library defaults: at least one transparency-log entry and one
    // certificate-transparency timestamp. Not configurable from here.
    verifier = new lib.verify.Verifier(lib.verify.toTrustMaterial(root));
  } catch { throw new Error('bad_trust_root'); }

  /**
   * Check one bundle. `trusted` says the library accepted the signature,
   * certificate chain and log entry under the pinned root. `failures` lists
   * every expectation the certificate or statement did not meet.
   */
  return function check(bundleJson, x) {
    let entity;
    let bundle;
    try {
      bundle = lib.bundle.bundleFromJSON(bundleJson);
      entity = lib.verify.toSignedEntity(bundle);
      if (entity.key.$case !== 'certificate') throw new Error('no_certificate');
      verifier.verify(entity);
    } catch { return { trusted: false, signedAt: null, failures: [] }; }

    const failures = [];
    const expect = (reason, policy) => {
      try { verifier.verify(entity, policy); } catch { failures.push(reason); }
    };
    expect('attestation_wrong_issuer', field(8, x.issuer));
    expect('attestation_wrong_repository', field(15, x.repoId));
    expect('attestation_wrong_builder', { subjectAlternativeName:
      new RegExp(`^https://github\\.com/${esc(x.fullName)}/${esc(x.workflowPath)}@refs/`) });
    expect('attestation_wrong_revision', field(13, x.sha));
    expect('attestation_wrong_workflow_revision', field(10, x.sha));
    expect('attestation_wrong_event', field(20, x.event));
    const manual = x.event === 'workflow_dispatch';
    if (manual) {
      expect('attestation_wrong_ref', field(14, 'refs/heads/main'));
      expect('attestation_wrong_builder_ref', { subjectAlternativeName:
        new RegExp('^' + esc('https://github.com/' + x.fullName + '/' + x.workflowPath + '@refs/heads/main') + '$') });
    }
    expect('attestation_not_latest_run',
      field(21, `https://github.com/${x.fullName}/actions/runs/${x.runId}/attempts/${x.attempt}`));

    // The signed statement: the right kind, about the bytes we hashed
    // ourselves, with provenance that names this builder and this run.
    // Another kind of attestation for the same bytes (an SBOM, a scan
    // result) is not build proof, however well it is signed.
    let s = null;
    try {
      const env = bundle.content.dsseEnvelope;
      if (env.payloadType === 'application/vnd.in-toto+json') s = JSON.parse(env.payload.toString('utf8'));
    } catch { /* not a statement: every check below fails */ }
    const repoUrl = `https://github.com/${x.fullName}`;
    const def = s?.predicate?.buildDefinition;
    const run = s?.predicate?.runDetails;
    const wf = def?.externalParameters?.workflow;
    if (s?._type !== STATEMENT_V1) failures.push('attestation_wrong_statement_type');
    if (s?.predicateType !== SLSA_PROVENANCE_V1) failures.push('attestation_wrong_predicate_type');
    if (!(Array.isArray(s?.subject) && s.subject.some(d => `sha256:${d?.digest?.sha256}` === x.subjectDigest))) {
      failures.push('attestation_wrong_subject');
    }
    if (manual && (wf?.ref !== 'refs/heads/main' || s?.subject?.length !== 1)) {
      failures.push('attestation_manual_provenance_mismatch');
    }
    const bound = def?.buildType === GITHUB_WORKFLOW_BUILD &&
      wf?.repository === repoUrl && wf?.path === x.workflowPath && typeof wf?.ref === 'string' &&
      run?.builder?.id === `${repoUrl}/${x.workflowPath}@${wf.ref}` &&
      run?.metadata?.invocationId === `${repoUrl}/actions/runs/${x.runId}/attempts/${x.attempt}` &&
      def?.internalParameters?.github?.event_name === x.event &&
      def?.internalParameters?.github?.repository_id === String(x.repoId) &&
      Array.isArray(def?.resolvedDependencies) && def.resolvedDependencies.some(d =>
        d?.uri === `git+${repoUrl}@${wf.ref}` && d?.digest?.gitCommit === x.sha);
    if (!bound) failures.push('attestation_provenance_unbound');

    // Log time, covered by the log's own signature the library just checked.
    const times = bundle.verificationMaterial.tlogEntries.map(e => Number(e.integratedTime) * 1000)
      .filter(t => Number.isSafeInteger(t) && t > 0);
    const signedAt = times.length ? Math.min(...times) : null;
    if (signedAt === null) failures.push('attestation_untimed');
    return { trusted: true, signedAt, failures };
  };
}
