// NEXUS 004 release simulator. SIMULATION ONLY.
//
// Runs the gate, reserves the approval, then records a pretend result in a
// disposable store directory. It never contacts a provider, runs a command,
// or touches a real service, database or credential. It holds no deployment
// authority and a passing run authorizes nothing.
//
//   node scripts/nexus/simulate.mjs attempt --store D --journal F \
//     --trusted D --candidate D --request F --approval F
//   node scripts/nexus/simulate.mjs reconcile --store D --trusted D --candidate D \
//     --service ID --environment ID --operator ID --outcome applied|not_applied
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluateGate, id, sha, time } from './release-gate.mjs';
import { appendJournal, applySimulated, complete, reconcile, reserve } from './reservation-store.mjs';

/**
 * One decision. Order: policy, journal, reservation, simulated action,
 * completion. Any failure denies. A failure after the reservation leaves
 * the target locked for manual reconciliation.
 */
export function attempt({ request, approval, trusted, storeDir, journalFile, hooks = {} }) {
  const decisionId = randomUUID();
  const at = time(trusted?.nowMs) ? trusted.nowMs : null;
  const target = id(request?.service) && id(request?.environment)
    ? `${request.service}/${request.environment}` : null;
  const revision = sha(request?.commit) ? request.commit : null;
  const note = reason => appendJournal(journalFile, { decisionId, at, target, revision, reason });
  const result = (allow, reason) => Object.freeze({ allow, reason, decisionId });
  const deny = reason => {
    try { note(reason); } catch { /* still denied */ }
    return result(false, reason);
  };
  let reserved = false;
  try {
    const verdict = evaluateGate({ request, approval, trusted });
    if (!verdict.allow) return deny(verdict.reason);
    // No maintenance executor ships here, whatever the policy says.
    if (request.action === 'cleanup') return deny('no_cleanup_executor');
    try { note('policy_passed'); } catch { return result(false, 'journal_unavailable'); }
    const held = reserve(storeDir, {
      approvalId: verdict.approvalId, issuedAt: verdict.issuedAt, target, decisionId, at,
    });
    if (!held.ok) return deny(held.reason);
    reserved = true;
    hooks.afterReservation?.();
    applySimulated(storeDir, request);
    note('completed');
    complete(storeDir, { approvalId: verdict.approvalId, target, decisionId, at });
    return result(true, null);
  } catch {
    return deny(reserved ? 'reconcile_required' : 'internal_error');
  }
}

const within = (a, b) => a === b || a.startsWith(b + path.sep);

/** Read trusted inputs from a directory that must lie outside the candidate checkout. */
export function loadTrusted(trustedDir, candidateDir) {
  const t = fs.realpathSync(trustedDir);
  const c = fs.realpathSync(candidateDir);
  if (within(t, c) || within(c, t)) throw new Error('trust_inside_candidate');
  const read = name => JSON.parse(fs.readFileSync(path.join(t, name), 'utf8'));
  return {
    policy: read('policy.json'),
    // A fixed clock file is a simulation stand-in. A real runner must use a
    // time source the candidate and the approver cannot set.
    nowMs: read('clock.json').nowMs,
    identity: read('identity.json'),
    ci: read('ci.json'),
    inventory: read('inventory.json'),
  };
}

function parseArgs(argv) {
  const out = Object.create(null);
  const flags = new Set(['--crash-after-reservation']);
  for (let i = 0; i < argv.length; i += 1) {
    if (flags.has(argv[i])) { out[argv[i].slice(2)] = true; continue; }
    if (!/^--[a-z-]+$/.test(argv[i]) || typeof argv[i + 1] !== 'string') throw new Error('args');
    out[argv[i].slice(2)] = argv[i += 1];
  }
  return out;
}

export function runCli(argv) {
  const failed = reason => ({ allow: false, reason, decisionId: null });
  let mode;
  let a;
  let trusted;
  try {
    mode = argv[0];
    a = parseArgs(argv.slice(1));
    const candidate = fs.realpathSync(a.candidate);
    // The store and journal are trusted state too.
    if (within(path.resolve(a.store), candidate) ||
      (a.journal && within(path.resolve(a.journal), candidate))) return failed('trust_inside_candidate');
    trusted = loadTrusted(a.trusted, a.candidate);
  } catch (err) {
    return failed(err.message === 'trust_inside_candidate' ? err.message : 'invalid_invocation');
  }
  if (mode === 'reconcile') {
    const done = reconcile(a.store, {
      target: `${a.service}/${a.environment}`, operator: a.operator,
      outcome: a.outcome, nowMs: trusted.nowMs,
    });
    return { allow: done.ok, reason: done.reason, decisionId: null };
  }
  if (mode !== 'attempt') return failed('invalid_invocation');
  let request;
  let approval;
  try {
    request = JSON.parse(fs.readFileSync(a.request, 'utf8'));
    approval = JSON.parse(fs.readFileSync(a.approval, 'utf8'));
  } catch { /* the gate denies undefined input and journals it */ }
  // Test aids, simulation only: line up concurrent starts; die after reserving.
  if (a['start-at']) {
    const wait = Number(a['start-at']) - Date.now();
    if (wait > 0 && wait < 60000) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wait);
  }
  const hooks = a['crash-after-reservation'] ? { afterReservation: () => process.exit(137) } : {};
  return attempt({ request, approval, trusted, storeDir: a.store, journalFile: a.journal, hooks });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = runCli(process.argv.slice(2));
  console.log(JSON.stringify({ ...out, simulation: true }));
  process.exitCode = out.allow ? 0 : 1;
}
