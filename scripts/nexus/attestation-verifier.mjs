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
// Identity is read from the signing certificate only (the fields the
// issuer vouches for). The statement's predicate is written by the build
// itself, so it is never used; only the statement's subject digest is.
import { createHash } from 'node:crypto';

const FULCIO = [1, 3, 6, 1, 4, 1, 57264, 1];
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
    expect('attestation_not_latest_run',
      field(21, `https://github.com/${x.fullName}/actions/runs/${x.runId}/attempts/${x.attempt}`));

    // The signed statement must name the bytes we hashed ourselves.
    let named = false;
    try {
      const env = bundle.content.dsseEnvelope;
      const statement = JSON.parse(env.payload.toString('utf8'));
      named = env.payloadType === 'application/vnd.in-toto+json' && Array.isArray(statement.subject) &&
        statement.subject.some(s => `sha256:${s?.digest?.sha256}` === x.subjectDigest);
    } catch { /* not a statement: fails below */ }
    if (!named) failures.push('attestation_wrong_subject');

    // Log time, covered by the log's own signature the library just checked.
    const times = bundle.verificationMaterial.tlogEntries.map(e => Number(e.integratedTime) * 1000)
      .filter(t => Number.isSafeInteger(t) && t > 0);
    const signedAt = times.length ? Math.min(...times) : null;
    if (signedAt === null) failures.push('attestation_untimed');
    return { trusted: true, signedAt, failures };
  };
}
