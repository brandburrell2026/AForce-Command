import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGate, MAX_CLEANUP_ROWS, MAX_EVIDENCE_AGE_MS } from './release-gate.mjs';
import { MAX_TTL_MS } from './release-preflight.mjs';
import {
  A, B, DIGEST1, NOW, REV1, approved, approver, ciFor, cleanupScope, payload, request, seal,
  stranger, trusted,
} from './fixtures.mjs';

const run = (o = {}) => evaluateGate({ ...approved(), trusted: trusted(), ...o });
const policy = o => ({ ...trusted().policy, ...o });
const withApprover = o => policy({ approvers: { julius: { ...trusted().policy.approvers.julius, ...o } } });
const inventory = change => trusted().inventory.map((o, i) => change(o, i) || o);
const cleanup = (scope = cleanupScope()) => approved({ action: 'cleanup', cleanup: scope });
const enabled = { policy: policy({ maintenance: { enabled: true } }) };

test('allows an exact, signed, in-window approval with complete evidence', () => {
  const result = run();
  assert.equal(result.allow, true);
  assert.equal(result.reason, null);
  assert.match(result.approvalId, /^appr-\d+$/);
  const back = approved({ action: 'rollback', commit: REV1, digest: DIGEST1 });
  assert.equal(run({ ...back, trusted: trusted({ ci: ciFor(REV1) }) }).allow, true);
});

const DENIALS = [
  // binding
  ['wrong artifact digest', { approval: seal(payload({ digest: DIGEST1 })) }, 'wrong_digest'],
  ['wrong revision', { approval: seal(payload({ commit: REV1 })) }, 'wrong_commit'],
  ['wrong sibling service', { request: request(B) }, 'wrong_service'],
  ['wrong environment', { request: request({ environment: B.environment }) }, 'unauthorized_target'],
  ['wrong account', { request: request({ account: 'acct-other' }) }, 'unauthorized_target'],
  ['wrong repository', { request: request({ repo: 'R_2002' }) }, 'wrong_repo'],
  ['approval names another repository', { approval: seal(payload({ repo: 'R_2002' })) }, 'wrong_repo'],
  ['deploy approval used for rollback', { request: request({ action: 'rollback' }) }, 'wrong_action'],
  ['deploy approval used for cleanup', { request: request({ action: 'cleanup', cleanup: cleanupScope() }) }, 'wrong_action'],
  ['short revision', { request: request({ commit: '2222222' }) }, 'bad_request'],
  ['digest without algorithm', { request: request({ digest: 'b'.repeat(64) }) }, 'bad_request'],
  ['extra request field', { request: request({ force: true }) }, 'bad_request'],
  ['extra signed field', { approval: seal(payload({ force: true })) }, 'bad_binding'],
  ['non-canonical payload', { approval: seal(` ${JSON.stringify(payload())}`) }, 'bad_binding'],
  // authority
  ['signed by a stranger', { approval: seal(payload(), stranger.privateKey) }, 'bad_signature'],
  ['unknown key id', { approval: seal(payload({ approver: 'mallory' }), stranger.privateKey, 'mallory') }, 'unknown_authority'],
  ['inherited key id', { approval: seal(payload(), approver.privateKey, 'constructor') }, 'unknown_authority'],
  ['tampered payload', { approval: { ...seal(payload()), payload: JSON.stringify(payload({ commit: REV1 })) } }, 'bad_signature'],
  ['no approval', { approval: undefined }, 'bad_approval'],
  ['approver is the requesting actor', { trusted: trusted({ identity: { actor: 'julius', revisionAuthors: ['brandon'] } }) }, 'self_approval'],
  ['approver wrote the revision', { trusted: trusted({ identity: { actor: 'release-runner', revisionAuthors: ['brandon', 'julius'] } }) }, 'self_approval'],
  ['approver identity mapped to the author', { trusted: trusted({ policy: withApprover({ identity: 'brandon' }) }) }, 'self_approval'],
  ['no identity evidence', { trusted: trusted({ identity: undefined }) }, 'missing_identity'],
  // window
  ['expired', { approval: seal(payload({ issuedAt: NOW - 700_000, expiresAt: NOW })) }, 'invalid_window'],
  ['not yet valid', { approval: seal(payload({ issuedAt: NOW + 1 })) }, 'invalid_window'],
  ['expiry too far out', { approval: seal(payload({ expiresAt: NOW - 60_000 + MAX_TTL_MS + 1 })) }, 'invalid_window'],
  ['no trusted clock', { trusted: trusted({ nowMs: undefined }) }, 'missing_trusted_state'],
  ['no trusted state', { trusted: undefined }, 'missing_trusted_state'],
  ['policy without observers', { trusted: trusted({ policy: policy({ observers: ['op-a'] }) }) }, 'bad_policy'],
  // CI for the exact revision
  ['no CI evidence', { trusted: trusted({ ci: undefined }) }, 'missing_ci'],
  ['a required check is absent', { trusted: trusted({ ci: { ...ciFor(request().commit), checks: { typecheck: { conclusion: 'success' } } } }) }, 'missing_ci'],
  ['CI is for another revision', { trusted: trusted({ ci: ciFor(REV1) }) }, 'ci_wrong_revision'],
  ['CI is for another repository', { trusted: trusted({ ci: { ...trusted().ci, repo: 'R_2002' } }) }, 'ci_wrong_revision'],
  ['a required check failed', { trusted: trusted({ ci: { ...trusted().ci, checks: { typecheck: { conclusion: 'success' }, nexus: { conclusion: 'failure' } } } }) }, 'ci_not_green'],
  ['stale CI', { trusted: trusted({ ci: { ...trusted().ci, observedAt: NOW - MAX_EVIDENCE_AGE_MS - 1 } }) }, 'stale_ci'],
  ['CI observed in the future', { trusted: trusted({ ci: { ...trusted().ci, observedAt: NOW + 1 } }) }, 'stale_ci'],
  // provider inventory
  ['no inventory', { trusted: trusted({ inventory: undefined }) }, 'missing_inventory'],
  ['one observer only', { trusted: trusted({ inventory: trusted().inventory.slice(0, 1) }) }, 'missing_inventory'],
  ['same observer twice', { trusted: trusted({ inventory: inventory(o => ({ ...o, observer: 'op-a' })) }) }, 'missing_inventory'],
  ['observer not in policy', { trusted: trusted({ inventory: inventory((o, i) => i && { ...o, observer: 'op-z' }) }) }, 'missing_inventory'],
  ['approver attests their own inventory', { trusted: trusted({ policy: policy({ observers: ['op-a', 'julius'] }), inventory: inventory((o, i) => i && { ...o, observer: 'julius' }) }) }, 'missing_inventory'],
  ['stale inventory', { trusted: trusted({ inventory: inventory((o, i) => i && { ...o, observedAt: NOW - MAX_EVIDENCE_AGE_MS - 1 }) }) }, 'stale_inventory'],
  ['observers disagree', { trusted: trusted({ inventory: inventory((o, i) => i && { ...o, targets: o.targets.slice(0, 1) }) }) }, 'conflicting_inventory'],
  ['observers disagree on a setting', { trusted: trusted({ inventory: inventory((o, i) => i && { ...o, targets: o.targets.map(t => ({ ...t, autoDeployDisabled: false })) }) }) }, 'conflicting_inventory'],
  ['target listed twice', { trusted: trusted({ inventory: inventory(o => ({ ...o, targets: [...o.targets, { ...o.targets[0], account: 'acct-other' }] })) }) }, 'conflicting_inventory'],
  ['target not in inventory', { trusted: trusted({ inventory: inventory(o => ({ ...o, targets: o.targets.slice(1) })) }) }, 'unknown_target'],
  ['inventory puts the target in another account', { trusted: trusted({ inventory: inventory(o => ({ ...o, targets: o.targets.map(t => ({ ...t, account: 'acct-other' })) })) }) }, 'wrong_account'],
  ['automatic deployment on for a sibling', { trusted: trusted({ inventory: inventory(o => ({ ...o, targets: o.targets.map(t => ({ ...t, autoDeployDisabled: t.service === A.service })) })) }) }, 'unsafe_integration'],
  // cleanup
  ['cleanup while maintenance is off', cleanup(), 'cleanup_disabled'],
  ['cleanup without a scope', { ...approved({ action: 'cleanup' }), trusted: trusted(enabled) }, 'bad_request'],
  ['cleanup over the row cap', { ...cleanup(cleanupScope({ maxRows: MAX_CLEANUP_ROWS + 1 })), trusted: trusted(enabled) }, 'bad_cleanup_scope'],
  ['cleanup window already closed', { ...cleanup(cleanupScope({ windowEndsAt: NOW })), trusted: trusted(enabled) }, 'bad_cleanup_scope'],
  ['cleanup window too long', { ...cleanup(cleanupScope({ windowEndsAt: NOW + 2 * MAX_TTL_MS })), trusted: trusted(enabled) }, 'bad_cleanup_scope'],
  ['cleanup scope differs from the approval', { request: request({ action: 'cleanup', cleanup: cleanupScope({ maxRows: 500 }) }), approval: seal(payload({ action: 'cleanup', cleanup: cleanupScope() })), trusted: trusted(enabled) }, 'wrong_cleanup_scope'],
  ['scope smuggled onto a deploy', { request: request({ cleanup: cleanupScope() }) }, 'bad_request'],
];
for (const [label, overrides, reason] of DENIALS) {
  test(`denies: ${label}`, () => {
    assert.deepEqual(run(overrides), { allow: false, reason, approvalId: null, issuedAt: null });
  });
}

test('a bounded cleanup scope passes policy only when maintenance is enabled', () => {
  assert.equal(run({ ...cleanup(), trusted: trusted(enabled) }).allow, true);
});

test('denies with no input and with a trust key that is not a key', () => {
  assert.deepEqual(evaluateGate(), { allow: false, reason: 'invalid_input', approvalId: null, issuedAt: null });
  assert.equal(run({ trusted: trusted({ policy: withApprover({ publicKeyPem: 'x' }) }) }).reason, 'invalid_input');
});
