// NEXUS 004 disposable reservation store and decision journal.
//
// A directory on a local filesystem. Every record is written in full to a
// private temp file, flushed, then hard-linked to its final name. The link
// is one atomic step that fails if the name exists, so across any number
// of processes exactly one caller creates a given record, and a record is
// never visible half-written.
//
//   approvals/<hash>.json   an approval was reserved. Never removed.
//   approvals/<hash>.done   its simulated action finished.
//   targets/<hash>.lock     an action on that target is unfinished.
//   reconciled/<...>.json   an operator released a lock by hand.
//   world/<hash>.json       the simulated target state. Not a real target.
//
// Simulation only. This is not a production release ledger.
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { exact, id, sha, time } from './release-gate.mjs';

const MARKER = 'nexus-store.json';
const DIRS = ['approvals', 'targets', 'reconciled', 'world', 'tmp'];
const hash = v => createHash('sha256').update(v).digest('hex');
const at = (dir, ...rest) => path.join(dir, ...rest);

function flushDir(dir) {
  const fd = fs.openSync(dir, 'r');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

function open(dir) {
  const marker = JSON.parse(fs.readFileSync(at(dir, MARKER), 'utf8'));
  if (!exact(marker, ['v']) || marker.v !== 1) throw new Error('marker');
  for (const d of DIRS) if (!fs.statSync(at(dir, d)).isDirectory()) throw new Error('layout');
}

function createOnce(dir, sub, name, record) {
  const tmp = at(dir, 'tmp', randomUUID());
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try {
    fs.writeSync(fd, JSON.stringify(record));
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
  try {
    fs.linkSync(tmp, at(dir, sub, name));
    flushDir(at(dir, sub));
    return true;
  } catch (err) {
    if (err.code === 'EEXIST') return false;
    throw err;
  } finally { fs.rmSync(tmp, { force: true }); }
}

/** Provision an empty disposable store and journal. Never called by a decision. */
export function initStore(dir, journalFile) {
  fs.mkdirSync(dir, { recursive: true });
  if (fs.readdirSync(dir).length !== 0) throw new Error('store directory is not empty');
  for (const d of DIRS) fs.mkdirSync(at(dir, d));
  fs.writeFileSync(at(dir, MARKER), JSON.stringify({ v: 1 }));
  if (journalFile) fs.writeFileSync(journalFile, '', { flag: 'wx' });
}

/**
 * Reserve an approval and its target before any action. Order: target lock,
 * then the approval record. A crash between or after the two leaves the
 * lock, which denies every later attempt on that target until `reconcile`.
 */
export function reserve(dir, { approvalId, issuedAt, target, decisionId, at: when }) {
  try {
    open(dir);
    const a = hash(approvalId);
    const t = hash(target);
    if (fs.existsSync(at(dir, 'approvals', `${a}.json`))) {
      return { ok: false, reason: 'approval_already_used' };
    }
    // An approval signed before the target was last reconciled is not fresh.
    for (const name of fs.readdirSync(at(dir, 'reconciled'))) {
      if (name.startsWith(`${t}-`) &&
        !(issuedAt > JSON.parse(fs.readFileSync(at(dir, 'reconciled', name), 'utf8')).at)) {
        return { ok: false, reason: 'approval_predates_reconciliation' };
      }
    }
    if (!createOnce(dir, 'targets', `${t}.lock`, { approval: a, decisionId, at: when })) {
      return { ok: false, reason: 'target_locked' };
    }
    if (!createOnce(dir, 'approvals', `${a}.json`, { target: t, decisionId, at: when })) {
      fs.rmSync(at(dir, 'targets', `${t}.lock`));
      return { ok: false, reason: 'approval_already_used' };
    }
    return { ok: true, reason: null };
  } catch { return { ok: false, reason: 'store_unavailable' }; }
}

/** Mark the reserved action finished and release its target. Throws on failure. */
export function complete(dir, { approvalId, target, decisionId, at: when }) {
  open(dir);
  const a = hash(approvalId);
  const lock = at(dir, 'targets', `${hash(target)}.lock`);
  if (JSON.parse(fs.readFileSync(lock, 'utf8')).approval !== a) throw new Error('lock owner');
  if (!createOnce(dir, 'approvals', `${a}.done`, { decisionId, at: when })) throw new Error('done');
  fs.rmSync(lock);
  flushDir(at(dir, 'targets'));
}

/**
 * Manual reconciliation. An operator who has checked the real state of the
 * target records what they found and releases the lock. The approval that
 * held it stays spent, so the next action needs a fresh approval.
 */
export function reconcile(dir, { target, operator, outcome, nowMs }) {
  try {
    open(dir);
    if (typeof target !== 'string' || !id(operator) || !time(nowMs) ||
      !['applied', 'not_applied'].includes(outcome)) return { ok: false, reason: 'bad_reconciliation' };
    const t = hash(target);
    const lock = at(dir, 'targets', `${t}.lock`);
    if (!fs.existsSync(lock)) return { ok: false, reason: 'nothing_to_reconcile' };
    const held = JSON.parse(fs.readFileSync(lock, 'utf8'));
    createOnce(dir, 'reconciled', `${t}-${randomUUID()}.json`,
      { approval: held.approval, operator, outcome, at: nowMs });
    fs.rmSync(lock);
    flushDir(at(dir, 'targets'));
    return { ok: true, reason: null };
  } catch { return { ok: false, reason: 'store_unavailable' }; }
}

/** The simulated action: record the revision a disposable target now runs. */
export function applySimulated(dir, { service, environment, commit, digest, action }) {
  open(dir);
  const tmp = at(dir, 'tmp', randomUUID());
  fs.writeFileSync(tmp, JSON.stringify({ service, environment, commit, digest, action }));
  fs.renameSync(tmp, at(dir, 'world', `${hash(`${service}/${environment}`)}.json`));
}

export function readWorld(dir, service, environment) {
  const file = at(dir, 'world', `${hash(`${service}/${environment}`)}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}

export function isLocked(dir, target) {
  return fs.existsSync(at(dir, 'targets', `${hash(target)}.lock`));
}

const JOURNAL = ['decisionId', 'at', 'target', 'revision', 'reason'];
const journalOk = e => exact(e, JOURNAL) &&
  typeof e.decisionId === 'string' && /^[0-9a-f-]{36}$/.test(e.decisionId) &&
  (e.at === null || time(e.at)) &&
  (e.target === null || (typeof e.target === 'string' && e.target.split('/').length === 2 &&
    e.target.split('/').every(id))) &&
  (e.revision === null || sha(e.revision)) &&
  typeof e.reason === 'string' && /^[a-z][a-z_]{0,47}$/.test(e.reason);

/**
 * Append one decision line: ID, time, target, revision and reason code, and
 * nothing else. The file must already exist; a missing or unwritable journal
 * throws, and the caller denies.
 */
export function appendJournal(file, entry) {
  if (!journalOk(entry)) throw new Error('journal entry');
  const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_APPEND);
  try {
    fs.writeSync(fd, `${JSON.stringify(JOURNAL.reduce((o, k) => ({ ...o, [k]: entry[k] }), {}))}\n`);
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
}
