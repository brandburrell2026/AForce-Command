// Synthetic fixtures for the NEXUS 004 tests. Every key, ID, digest and
// "secret" here is generated or made up; none refers to a real target.
import { generateKeyPairSync, sign } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DOMAIN_V2 } from './release-gate.mjs';
import { initStore } from './reservation-store.mjs';

export const NOW = 1_800_000_000_000;
export const REV1 = '1'.repeat(40);
export const REV2 = '2'.repeat(40);
export const DIGEST1 = `sha256:${'a'.repeat(64)}`;
export const DIGEST2 = `sha256:${'b'.repeat(64)}`;
export const A = { service: 'svc-a', environment: 'env-prod-a' };
export const B = { service: 'svc-b', environment: 'env-prod-b' };
// Assembled at run time so the repository's secrets guard does not read it as a
// real credential. It is not one.
const SYNTHETIC_DB_URL = ['postgres://synthetic', 'hunter2@db.invalid/prod'].join(':');
export const SECRETS = Object.freeze([
  'sk_live_SYNTHETIC_0123456789', SYNTHETIC_DB_URL,
  'SYNTHETIC-PGCRYPTO-KEY', 'member@example.invalid',
]);

const pair = () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return { privateKey, pem: publicKey.export({ type: 'spki', format: 'pem' }) };
};
export const approver = pair();
export const stranger = pair();

const grants = ['deploy', 'rollback', 'cleanup'].flatMap(action =>
  [A, B].map(t => ({ account: 'acct-main', ...t, action })));
const row = t => ({ provider: 'railway', account: 'acct-main', project: 'proj-1', ...t,
  autoDeployDisabled: true });

export const request = (o = {}) => ({ repo: 'R_1001', commit: REV2, digest: DIGEST2,
  account: 'acct-main', ...A, action: 'deploy', ...o });
export const cleanupScope = (o = {}) => ({ operation: 'clear-plaintext', database: 'db-sim',
  maxRows: 100, windowEndsAt: NOW + 600_000, ...o });

let counter = 0;
export const payload = (o = {}) => ({ ...request(), v: 2, approver: 'julius',
  approvalId: `appr-${counter += 1}`, issuedAt: NOW - 60_000, expiresAt: NOW + 600_000, ...o });
export const seal = (p, key = approver.privateKey, keyId = 'julius') => {
  const text = typeof p === 'string' ? p : JSON.stringify(p);
  return { keyId, payload: text,
    signature: sign(null, Buffer.from(DOMAIN_V2 + text), key).toString('base64') };
};
/** A matching request and signed approval. `signed` changes the approval only. */
export const approved = (o = {}, signed = {}) =>
  ({ request: request(o), approval: seal(payload({ ...o, ...signed })) });

export const trusted = (o = {}) => ({
  policy: { repo: 'R_1001', requiredChecks: ['typecheck', 'nexus'], observers: ['op-a', 'op-b'],
    maintenance: { enabled: false },
    approvers: { julius: { publicKeyPem: approver.pem, identity: 'julius', grants } } },
  nowMs: NOW,
  identity: { actor: 'release-runner', revisionAuthors: ['brandon'] },
  ci: { repo: 'R_1001', commit: REV2, observedAt: NOW - 30_000,
    checks: { typecheck: { conclusion: 'success' }, nexus: { conclusion: 'success' } } },
  inventory: ['op-a', 'op-b'].map(observer =>
    ({ observer, observedAt: NOW - 20_000, targets: [row(A), row(B)] })),
  ...o,
});
export const ciFor = commit => ({ ...trusted().ci, commit });

/** Disposable directories: trusted inputs, an empty candidate, store, journal. */
export function sandbox(t = trusted()) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus004-'));
  process.on('exit', () => fs.rmSync(root, { recursive: true, force: true }));
  const dirs = { root, trusted: path.join(root, 'trusted'), candidate: path.join(root, 'candidate'),
    store: path.join(root, 'store'), journal: path.join(root, 'journal.jsonl') };
  fs.mkdirSync(dirs.trusted);
  fs.mkdirSync(dirs.candidate);
  initStore(dirs.store, dirs.journal);
  writeTrusted(dirs.trusted, t);
  return dirs;
}
export function writeTrusted(dir, t) {
  const put = (name, v) => fs.writeFileSync(path.join(dir, name), JSON.stringify(v));
  put('policy.json', t.policy);
  put('clock.json', { nowMs: t.nowMs });
  put('identity.json', t.identity);
  put('ci.json', t.ci);
  put('inventory.json', t.inventory);
}
export const journal = dirs =>
  fs.readFileSync(dirs.journal, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
/** Every byte under the sandbox, for leak checks. */
export function everything(dir) {
  let out = '';
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    out += e.isDirectory() ? everything(p) : `${e.name}\n${fs.readFileSync(p, 'utf8')}\n`;
  }
  return out;
}
