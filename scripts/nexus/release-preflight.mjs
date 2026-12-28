// Adapted from Claude's Mission 003 design. Pure policy, no deployment authority.
// Only a protected caller may supply trust, live evidence, clock and nonce state.
import { createPublicKey, verify } from 'node:crypto';
export const DOMAIN = 'aforce-release-approval-v1\n';
export const MAX_TTL_MS = 3600000;
const name = v => typeof v === 'string' && /^[a-z0-9][a-z0-9._-]{0,95}$/.test(v);
const time = v => Number.isSafeInteger(v) && v > 0;
const exact = (v, keys) => v != null && Object.getPrototypeOf(v) === Object.prototype &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k));
const list = v => Array.isArray(v) && v.length > 0 && Array.from(v).every(name)
  && new Set(v).size === v.length;
const target = ['sha','service','environment','action'];
const scope = r => r.action === 'cleanup' ? [...target,'cleanupScope'] : target;
function check({request:r, approval:a, trust:t, evidence, nowMs:now, usedNonces}) {
  if (!time(now) || !(usedNonces instanceof Set)) return 'missing_state';
  if (!exact(r, scope(r)) || typeof r.sha !== 'string' || !/^[0-9a-f]{40}$/.test(r.sha)
    || !name(r.service) || !name(r.environment) || !['deploy','rollback','cleanup'].includes(r.action)
    || (r.action === 'cleanup' && !name(r.cleanupScope))) return 'bad_request';
  if (!exact(a,['keyId','payload','signature']) || !name(a.keyId)
    || typeof a.payload !== 'string' || a.payload.length > 2048
    || typeof a.signature !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(a.signature)) return 'bad_approval';
  if (!exact(t,['approvers','integrations']) || !list(t.integrations)
    || !Object.hasOwn(t.approvers,a.keyId)) return 'unknown_authority';
  const auth = t.approvers[a.keyId];
  if (!exact(auth,['publicKeyPem','grants']) || !Array.isArray(auth.grants)
    || !auth.grants.some(g => exact(g,scope(r).slice(1)) &&
      scope(r).slice(1).every(k => g[k] === r[k]))) return 'unauthorized_target';
  const key = createPublicKey(auth.publicKeyPem);
  if (key.asymmetricKeyType !== 'ed25519' ||
    !verify(null,Buffer.from(DOMAIN+a.payload),key,Buffer.from(a.signature,'base64'))) return 'bad_signature';
  const p = JSON.parse(a.payload);
  if (!exact(p,[...scope(r),'v','approver','issuedAt','expiresAt','nonce','autoDeploy']) ||
    p.v !== 1 || p.approver !== a.keyId || scope(r).some(k => r[k] !== p[k]) ||
    JSON.stringify(p) !== a.payload) return 'bad_binding';
  if (!name(p.nonce) || usedNonces.has(p.nonce)) return 'bad_nonce';
  if (!time(p.issuedAt) || !time(p.expiresAt) || p.issuedAt > now || now >= p.expiresAt ||
    p.expiresAt - p.issuedAt > MAX_TTL_MS) return 'invalid_window';
  if (!exact(p.autoDeploy,t.integrations) || !exact(evidence,t.integrations)) return 'missing_evidence';
  for (const id of t.integrations) {
    for (const item of [p.autoDeploy[id],evidence[id]]) {
      if (!exact(item,['disabled','observedAt']) || item.disabled !== true ||
        !time(item.observedAt) || item.observedAt > now || now-item.observedAt > MAX_TTL_MS)
        return 'unsafe_integration';
    }
    if (p.autoDeploy[id].observedAt > p.issuedAt || evidence[id].observedAt < p.issuedAt)
      return 'unconfirmed_evidence';
  }
  return null;
}
export function evaluatePreflight(input) {
  try {
    const reason = check(input);
    return Object.freeze({allow:reason === null, reason});
  } catch { return Object.freeze({allow:false, reason:'invalid_input'}); }
}
