// NEXUS 004 policy. Builds on the Mission 003 preflight: same signature
// scheme and fail-closed shape, with a wider signed binding and evidence
// that must come from outside the candidate revision.
//
// Pure: no file, network or clock access. It holds no deployment authority.
// A protected caller supplies `trusted` (policy, clock, identity, CI and
// provider inventory). Nothing here may be read from the candidate branch.
import { createPublicKey, verify } from 'node:crypto';
import { MAX_TTL_MS } from './release-preflight.mjs';

export const DOMAIN_V2 = 'aforce-release-approval-v2\n';
export const MAX_EVIDENCE_AGE_MS = 15 * 60 * 1000;
export const MAX_CLEANUP_ROWS = 1000;
export const MAX_CLEANUP_WINDOW_MS = 60 * 60 * 1000;
export const ACTIONS = Object.freeze(['deploy', 'rollback', 'cleanup']);

export const id = v => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(v);
export const sha = v => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v);
export const time = v => Number.isSafeInteger(v) && v > 0;
export const exact = (v, keys) => v != null && Object.getPrototypeOf(v) === Object.prototype &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const digest = v => typeof v === 'string' && /^sha256:[0-9a-f]{64}$/.test(v);
const ids = v => Array.isArray(v) && v.length > 0 && Array.from(v).every(id) &&
  new Set(v).size === v.length;
const fresh = (at, now) => time(at) && at <= now && now - at <= MAX_EVIDENCE_AGE_MS;

// What the signature binds. `repo` is the provider's immutable repository
// ID, never a name; `service` and `environment` are provider IDs.
export const BINDING = Object.freeze(
  ['repo', 'commit', 'digest', 'account', 'service', 'environment', 'action']);
const CLEANUP = ['operation', 'database', 'maxRows', 'windowEndsAt'];
const TARGET = ['provider', 'account', 'project', 'service', 'environment', 'autoDeployDisabled'];
const keysFor = v => (v != null && v.action === 'cleanup' ? [...BINDING, 'cleanup'] : BINDING);
const bindingOk = v => id(v.repo) && sha(v.commit) && digest(v.digest) && id(v.account) &&
  id(v.service) && id(v.environment) && ACTIONS.includes(v.action) &&
  (v.action !== 'cleanup' || (exact(v.cleanup, CLEANUP) && id(v.cleanup.operation) &&
    id(v.cleanup.database) && Number.isSafeInteger(v.cleanup.maxRows) && time(v.cleanup.windowEndsAt)));

function check({ request: r, approval: a, trusted: t }) {
  if (!exact(t, ['policy', 'nowMs', 'identity', 'ci', 'inventory']) || !time(t.nowMs)) {
    return 'missing_trusted_state';
  }
  const now = t.nowMs;
  const policy = t.policy;
  if (!exact(policy, ['repo', 'approvers', 'requiredChecks', 'observers', 'maintenance']) ||
    !id(policy.repo) || !ids(policy.requiredChecks) || !ids(policy.observers) ||
    policy.observers.length < 2 || !exact(policy.maintenance, ['enabled']) ||
    policy.approvers == null || Object.getPrototypeOf(policy.approvers) !== Object.prototype) {
    return 'bad_policy';
  }
  if (!exact(r, keysFor(r)) || !bindingOk(r)) return 'bad_request';
  if (!exact(a, ['keyId', 'payload', 'signature']) || !id(a.keyId) ||
    typeof a.payload !== 'string' || a.payload.length > 4096 ||
    typeof a.signature !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(a.signature)) {
    return 'bad_approval';
  }
  if (r.repo !== policy.repo) return 'wrong_repo';
  if (!Object.hasOwn(policy.approvers, a.keyId)) return 'unknown_authority';
  const auth = policy.approvers[a.keyId];
  const grant = ['account', 'service', 'environment', 'action'];
  if (!exact(auth, ['publicKeyPem', 'identity', 'grants']) || !id(auth.identity) ||
    !Array.isArray(auth.grants) ||
    !auth.grants.some(g => exact(g, grant) && grant.every(k => g[k] === r[k]))) {
    return 'unauthorized_target';
  }
  const key = createPublicKey(auth.publicKeyPem);
  if (key.asymmetricKeyType !== 'ed25519' ||
    !verify(null, Buffer.from(DOMAIN_V2 + a.payload), key, Buffer.from(a.signature, 'base64'))) {
    return 'bad_signature';
  }

  const p = JSON.parse(a.payload);
  if (p != null && typeof p === 'object' && p.action !== r.action) return 'wrong_action';
  if (!exact(p, [...keysFor(r), 'v', 'approver', 'approvalId', 'issuedAt', 'expiresAt']) ||
    p.v !== 2 || p.approver !== a.keyId || !id(p.approvalId) || !bindingOk(p) ||
    JSON.stringify(p) !== a.payload) return 'bad_binding';
  for (const k of BINDING) if (p[k] !== r[k]) return `wrong_${k}`;
  if (r.action === 'cleanup' && CLEANUP.some(k => p.cleanup[k] !== r.cleanup[k])) {
    return 'wrong_cleanup_scope';
  }
  if (!time(p.issuedAt) || !time(p.expiresAt) || p.issuedAt > now || now >= p.expiresAt ||
    p.expiresAt - p.issuedAt > MAX_TTL_MS) return 'invalid_window';

  // Who is asking, and who wrote the revision. The approver must be neither.
  const who = t.identity;
  if (!exact(who, ['actor', 'revisionAuthors']) || !id(who.actor) || !ids(who.revisionAuthors)) {
    return 'missing_identity';
  }
  if (auth.identity === who.actor || who.revisionAuthors.includes(auth.identity)) {
    return 'self_approval';
  }

  // Required checks, reported for this exact repository and revision.
  const ci = t.ci;
  if (!exact(ci, ['repo', 'commit', 'observedAt', 'checks']) || ci.checks == null ||
    Object.getPrototypeOf(ci.checks) !== Object.prototype) return 'missing_ci';
  if (ci.repo !== r.repo || ci.commit !== r.commit) return 'ci_wrong_revision';
  if (!fresh(ci.observedAt, now)) return 'stale_ci';
  for (const name of policy.requiredChecks) {
    if (!Object.hasOwn(ci.checks, name)) return 'missing_ci';
    if (!exact(ci.checks[name], ['conclusion']) || ci.checks[name].conclusion !== 'success') {
      return 'ci_not_green';
    }
  }

  // Provider inventory: two independent observers, identical findings,
  // automatic deployment off on every listed target.
  const inv = t.inventory;
  if (!Array.isArray(inv) || inv.length < 2) return 'missing_inventory';
  const seen = new Set();
  const views = [];
  for (const o of inv) {
    if (!exact(o, ['observer', 'observedAt', 'targets']) || !Array.isArray(o.targets) ||
      o.targets.length === 0 || !policy.observers.includes(o.observer) || seen.has(o.observer) ||
      o.observer === auth.identity) return 'missing_inventory';
    seen.add(o.observer);
    if (!fresh(o.observedAt, now)) return 'stale_inventory';
    const rows = [];
    for (const row of o.targets) {
      if (!exact(row, TARGET) || !TARGET.slice(0, 5).every(k => id(row[k])) ||
        typeof row.autoDeployDisabled !== 'boolean') return 'missing_inventory';
      rows.push(JSON.stringify(TARGET.map(k => row[k])));
    }
    const places = o.targets.map(row => `${row.service}\n${row.environment}`);
    if (new Set(places).size !== places.length) return 'conflicting_inventory';
    views.push(JSON.stringify(rows.sort()));
  }
  if (new Set(views).size !== 1) return 'conflicting_inventory';
  const rows = inv[0].targets;
  const hit = rows.find(row => row.service === r.service && row.environment === r.environment);
  if (!hit) return 'unknown_target';
  if (hit.account !== r.account) return 'wrong_account';
  if (rows.some(row => row.autoDeployDisabled !== true)) return 'unsafe_integration';

  if (r.action === 'cleanup') {
    if (policy.maintenance.enabled !== true) return 'cleanup_disabled';
    const c = r.cleanup;
    if (c.maxRows < 1 || c.maxRows > MAX_CLEANUP_ROWS || c.windowEndsAt <= now ||
      c.windowEndsAt - now > MAX_CLEANUP_WINDOW_MS) return 'bad_cleanup_scope';
  }
  return { approvalId: p.approvalId, issuedAt: p.issuedAt };
}

export function evaluateGate(input) {
  let result;
  try { result = check(input); } catch { result = 'invalid_input'; }
  return typeof result === 'string'
    ? Object.freeze({ allow: false, reason: result, approvalId: null, issuedAt: null })
    : Object.freeze({ allow: true, reason: null, ...result });
}
