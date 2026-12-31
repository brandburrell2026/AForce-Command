#!/usr/bin/env node
/**
 * External beta release hold — Beta Sprint 004.
 *
 *   node scripts/release/release-hold.mjs
 *   node scripts/release/release-hold.mjs --json
 *
 * One command that answers "may an outside tester be invited?" from what is
 * committed in this repository. Offline: Node only, no install, no network,
 * nothing written. It reads four things: the EAS configuration, the app
 * folder's file names, the Clerk pairing evidence file if there is one, and
 * the beta release checklist.
 *
 * Exit codes
 *   0  every gate this script can check is clear. THIS IS NOT A RELEASE
 *      AUTHORIZATION: the manual gates are printed every time and are cleared
 *      only by the founders, with recorded evidence (Master Directive M64).
 *   1  HOLD. Do not build, submit or invite.
 *   2  the check could not run. Treat as a hold.
 *
 * There is no override flag.
 *
 * It adds three checks the two existing guards do not make, and repeats
 * neither of theirs:
 *   - an environment file in the app folder (Expo inlines `EXPO_PUBLIC_*`
 *     from `.env*` files, which the preflight never reads);
 *   - any EAS submit profile at all. EAS can send any build through any
 *     submit profile, so a submit profile under any name is a store route for
 *     the external beta. It is a manual hold: no file in this repository
 *     clears it, only the founders' recorded release authorization;
 *   - the member-isolation marker on a profile that is not external, and any
 *     profile that inherits from the external beta without being one of the
 *     audited profiles (or whose inheritance cannot be resolved).
 *
 * The report prints names, fields and reason codes. It never prints a value.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PROFILES, main as preflightMain } from './beta-external-preflight.mjs';
import { main as pairingMain } from './clerk-pairing-guard.mjs';

export const ISOLATION_MARKER = 'EXPO_PUBLIC_BETA_EXTERNAL';
/** The one profile that sets the marker itself. The APK inherits it. */
export const MARKER_PROFILE = 'beta-external';
/** An example file documents variables and is never loaded by Expo. */
const ENV_FILE = /^\.env(\..+)?$/;
const ENV_FILE_ALLOWED = new Set(['.env.example']);

/**
 * Gates no script can observe. Each is cleared only by recorded evidence and
 * is listed in docs/release/SPRINT004-READINESS.md with its source.
 */
export const MANUAL_GATES = Object.freeze([
  ['M64_S1_STOP_SHIP', 'SS-01, SS-02, SS-03, SS-04, SS-05 and SS-26 are fixed. These six cannot be accepted in writing.'],
  ['M64_PRODUCTION_CLERK', 'The server validates against the production Clerk instance, with evidence from the deployed service.'],
  ['M64_SERVER_DENIALS', 'Every unapproved capability is denied by the server (matrix D1-D15), observed as an outside tester.'],
  ['M64_DEVICE_JOURNEY', 'The approved journey and the health integrations are verified on physical devices.'],
  ['M64_TWO_ACCOUNT_IPHONE', 'The two-account, one-iPhone member-switch pass is recorded with no cross-member data.'],
  ['M64_ONE_BREATH', 'One Breath passes the two-investor-call test.'],
  ['M64_HYDROSCAN_TRAVEL', 'HydroScan recognition, uncertainty, logging and Undo are verified, and Travel behaves as approved.'],
  ['CIRCLE_MODERATION', 'Circle stays off for outside testers, or blocking and reporting are live and a reviewer is named.'],
  ['MONITORING_ROLLBACK', 'Monitoring is watched by a named person and each rollback lever has been rehearsed.'],
  ['M64_CODEX_REVIEW', 'Independent Codex review is complete with no critical blocker.'],
  ['M64_FOUNDER_AUTHORIZATION', 'Release authorization by both founders is recorded.'],
]);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const SILENT = { out: () => {}, err: () => {}, now: () => Date.now() };

function gate(id, title, held, note) {
  const g = { id, title, status: held.length === 0 ? 'CLEAR' : 'HELD', findings: held };
  if (note) g.note = note;
  return g;
}

/** Which profiles set the marker themselves, at the top level or per platform. */
export function markerSetters(eas) {
  const found = [];
  const build = isObject(eas) && isObject(eas.build) ? eas.build : {};
  for (const [name, profile] of Object.entries(build)) {
    if (!isObject(profile)) continue;
    const sections = [profile.env, profile.ios?.env, profile.android?.env];
    if (sections.some((env) => isObject(env) && Object.hasOwn(env, ISOLATION_MARKER))) found.push(name);
  }
  return found.sort();
}

export function checkMarker(eas) {
  const held = [];
  for (const name of markerSetters(eas)) {
    if (name !== MARKER_PROFILE) {
      held.push({ code: 'MARKER_ON_OTHER_PROFILE', field: `build.${name}.env`, detail: 'a profile other than the external beta sets the member-isolation marker' });
    }
  }
  return [...held, ...checkDescendants(eas)];
}

/**
 * Profiles the preflight never audits but which inherit the external beta's
 * configuration, directly or through any number of `extends` steps. A chain
 * that loops, is malformed or names a parent that is not defined cannot be shown to stay clear of the external
 * beta, so it is held too.
 */
export function checkDescendants(eas) {
  const held = [];
  const build = isObject(eas) && isObject(eas.build) ? eas.build : {};
  for (const name of Object.keys(build).sort()) {
    if (PROFILES.includes(name) || !isObject(build[name])) continue;
    const field = `build.${name}.extends`;
    const seen = new Set([name]);
    let profile = build[name];
    for (;;) {
      if (!Object.hasOwn(profile, 'extends')) break;
      const parent = profile.extends;
      if (typeof parent !== 'string' || parent.trim() === '') {
        held.push({ code: 'EXTENDS_UNRESOLVED', field, detail: 'an extends value in the chain is not a profile name, so descent from the external beta cannot be ruled out' });
        break;
      }
      if (PROFILES.includes(parent)) {
        held.push({ code: 'UNAUDITED_EXTERNAL_DESCENDANT', field, detail: 'inherits from the external beta but is not one of the audited profiles' });
        break;
      }
      if (seen.has(parent)) {
        held.push({ code: 'EXTENDS_UNRESOLVED', field, detail: 'the extends chain loops, so descent from the external beta cannot be ruled out' });
        break;
      }
      seen.add(parent);
      if (!Object.hasOwn(build, parent)) {
        held.push({ code: 'EXTENDS_UNRESOLVED', field, detail: 'the chain extends a profile that is not defined, so what it inherits cannot be shown' });
        break;
      }
      if (!isObject(build[parent])) {
        held.push({ code: 'EXTENDS_UNRESOLVED', field, detail: 'the chain extends a profile that is not an object, so descent from the external beta cannot be ruled out' });
        break;
      }
      profile = build[parent];
    }
  }
  return held;
}

/**
 * Printed with the gate every time. A submit profile is not tied to a build
 * profile, so its name proves nothing about which build it can send.
 */
export const SUBMIT_NOTE =
  'EAS can send any build through any submit profile, so every submit profile is a route for the external beta. CLEAR means only that this file defines none; it does not mean store submission is impossible.';

/** How many submit profiles exist under names not tied to the external beta. */
export function otherSubmitProfiles(eas) {
  const submit = isObject(eas) && isObject(eas.submit) ? eas.submit : {};
  return Object.keys(submit).filter((name) => !PROFILES.includes(name) && !/external/i.test(name)).length;
}

/**
 * Any submit profile holds. One named for the external beta is reported as
 * such; every other one is a manual hold, because the name does not limit
 * which build it sends. The configuration is not edited to clear this: the
 * hold stands until both founders record the release authorization.
 */
export function checkSubmitRoutes(eas) {
  const held = [];
  if (!isObject(eas) || !Object.hasOwn(eas, 'submit')) return held;
  const submit = eas.submit;
  if (!isObject(submit)) {
    return [{ code: 'SUBMIT_MALFORMED', field: 'submit', detail: 'the submit section is not an object' }];
  }
  for (const name of Object.keys(submit).sort()) {
    if (PROFILES.includes(name) || /external/i.test(name)) {
      held.push({ code: 'EXTERNAL_SUBMIT_ROUTE', field: `submit.${name}`, detail: 'a submit profile named for the external beta exists before release is authorized' });
    } else {
      held.push({ code: 'SUBMIT_ROUTE_MANUAL_HOLD', field: `submit.${name}`, detail: 'a submit profile can send any build, the external beta included; held until both founders record the release authorization' });
    }
  }
  return held;
}

export function checkEnvFiles(names) {
  return names
    .filter((n) => ENV_FILE.test(n) && !ENV_FILE_ALLOWED.has(n))
    .sort()
    .map((n) => ({ code: 'ENV_FILE_PRESENT', field: n, detail: 'an environment file in the app folder can add build variables the preflight never reads' }));
}

/**
 * A task box: optional block-quote markers, then a bullet (`-`, `*`, `+`, `•`)
 * or a number (`1.`, `1)`), optionally both, then `[mark]`. The mark is at most one
 * character or any run of white space; `[text](link)` items are not boxes.
 */
const TASK_BOX = /^\s*(?:>\s*)*(?:(?:[-*+\u2022]|\d+[.)])\s+){1,2}\[(\s*|[^\]\s])\](?![(\[])/;

const FENCE = /^\s*(?:>\s*)*(`{3,}|~{3,})/;
/** A box-shaped token anywhere in a line: `[ ]`, `[]`, `[x]`, `[?]`; not a link. */
const LOOSE_BOX = /(?<!\])\[(\s*|[^\]\s])\](?![(\[])/;
/** Ballot and tick symbols used in place of a task box. */
const SYMBOL_BOX = /[\u2610-\u2612\u2705\u2713\u2714\u2717\u2718\u274C\u274E\u2B1C\u2B1B\u{1F532}\u{1F533}]/u;
const HTML_BOX = /<input\b/i;
/** A table cell that is nothing but an unfinished status. */
const OPEN_CELL = /^(?:to ?do|open|pending|tbd|wip|blocked|incomplete|not done|not started|in progress)$/i;
const withoutCode = (text) => text.replace(/`[^`]*`/g, '');

function looksLikeBox(text) {
  const plain = withoutCode(text);
  if (LOOSE_BOX.test(plain) || SYMBOL_BOX.test(plain) || HTML_BOX.test(plain)) return true;
  return /^\s*\|/.test(plain) && plain.split('|').some((cell) => OPEN_CELL.test(cell.trim().replace(/[*_]/g, '')));
}

/**
 * Read the beta release checklist (M64: the checklist must pass).
 *   ticked        task boxes marked `x` or `X`
 *   open          task boxes that are empty or carry any other mark
 *   unrecognized  lines that look like a checklist item in a form this script
 *                 does not count: a box without a bullet, in a table, a
 *                 heading or a code fence, a ballot or tick symbol, an HTML
 *                 checkbox, a table cell that only says the item is
 *                 unfinished, or a second box on a task line. Whether such
 *                 an item is done cannot be told, so it holds.
 */
export function scanChecklist(markdown) {
  let open = 0;
  let ticked = 0;
  let unrecognized = 0;
  if (typeof markdown !== 'string') return { open, ticked, unrecognized };
  let fence = null;
  for (const line of markdown.split(/\r\n|\r|\n/)) {
    const mark = FENCE.exec(line);
    if (mark && (fence === null || mark[1][0] === fence)) {
      fence = fence === null ? mark[1][0] : null;
      continue;
    }
    const box = TASK_BOX.exec(line);
    if (fence !== null) {
      if (box || looksLikeBox(line)) unrecognized += 1;
      continue;
    }
    if (!box) {
      if (looksLikeBox(line)) unrecognized += 1;
      continue;
    }
    if (/^[xX]$/.test(box[1])) ticked += 1;
    else open += 1;
    if (looksLikeBox(line.slice(box[0].length))) unrecognized += 1;
  }
  return { open, ticked, unrecognized };
}

/** Task boxes only. Only `x` or `X` is ticked; an empty box and any other mark are open. */
export function checklistBoxes(markdown) {
  const { open, ticked } = scanChecklist(markdown);
  return { open, ticked };
}

export function openChecklistBoxes(markdown) {
  return checklistBoxes(markdown).open;
}

export function checkChecklist(markdown) {
  const field = 'governance/BETA-RELEASE-CHECKLIST.md';
  const { open, ticked, unrecognized } = scanChecklist(markdown);
  const held = [];
  if (open > 0) held.push({ code: 'CHECKLIST_OPEN', field, detail: `${open} box(es) are not ticked` });
  if (unrecognized > 0) held.push({ code: 'CHECKLIST_UNRECOGNIZED', field, detail: `${unrecognized} line(s) look like checklist items in a form that cannot be counted` });
  if (held.length === 0 && ticked === 0) held.push({ code: 'CHECKLIST_EMPTY', field, detail: 'the checklist has no box at all, so nothing shows it was worked through' });
  return held;
}

/**
 * @param input.preflightExit  exit code of the release preflight
 * @param input.pairingExit    exit code of the Clerk pairing guard
 * @param input.eas            parsed eas.json
 * @param input.appFiles       file names in the app folder
 * @param input.checklist      text of the beta release checklist
 */
export function evaluateReleaseHold({ preflightExit, pairingExit, eas, appFiles, checklist }) {
  const exitFinding = (code, exit, name) =>
    exit === 0 ? [] : [{ code, field: name, detail: exit === 1 ? 'the guard reports BLOCKED' : 'the guard could not run' }];
  const others = otherSubmitProfiles(eas);
  const gates = [
    gate('PREFLIGHT', 'External beta release preflight exits 0', exitFinding('PREFLIGHT_BLOCKED', preflightExit, 'beta-external-preflight')),
    gate('CLERK_PAIRING', 'Clerk pairing guard exits 0 with accepted server evidence', exitFinding('PAIRING_BLOCKED', pairingExit, 'clerk-pairing-guard')),
    gate('ENV_FILES', 'No environment file in the app folder', checkEnvFiles(appFiles)),
    gate(
      'SUBMIT_ROUTE',
      'No submit profile is defined (any one is a manual hold)',
      checkSubmitRoutes(eas),
      `${SUBMIT_NOTE} ${others} submit profile(s) not named for the external beta are defined.`,
    ),
    gate('ISOLATION_MARKER', 'Only the external beta sets the member-isolation marker, and nothing unaudited inherits from it', checkMarker(eas)),
    gate('CHECKLIST', 'Beta release checklist has boxes, none is open and every item is in a countable form', checkChecklist(checklist)),
  ];
  const held = gates.filter((g) => g.status === 'HELD');
  return {
    ok: held.length === 0,
    released: false,
    gates,
    manual: MANUAL_GATES.map(([id, title]) => ({ id, title, status: 'NOT VERIFIED' })),
  };
}

export function formatReport(result) {
  const lines = ['External beta release hold (offline)', '', 'Checked from the repository:'];
  for (const g of result.gates) {
    lines.push(`  ${g.status.padEnd(5)} ${g.id} — ${g.title}`);
    for (const f of g.findings) lines.push(`          [${f.code}] ${f.field} — ${f.detail}`);
    if (g.note) lines.push(`          note: ${g.note}`);
  }
  lines.push('', 'Not checkable here (cleared only by recorded evidence):');
  for (const m of result.manual) lines.push(`  ${m.status} ${m.id} — ${m.title}`);
  const held = result.gates.filter((g) => g.status === 'HELD').length;
  lines.push(
    '',
    result.ok
      ? 'RESULT: the checkable gates are clear. This is NOT a release authorization: every line under "Not checkable here" still needs recorded evidence and both founders.'
      : `RESULT: HOLD — ${held} of ${result.gates.length} checkable gate(s) held. Do not build, submit or invite outside testers.`,
  );
  return lines.join('\n');
}

const USAGE = 'usage: release-hold.mjs [--json] [--root <repository-root>] [--evidence <path-to-evidence.json>]';

export function main(argv, io = { out: console.log, err: console.error, now: () => Date.now() }) {
  const here = dirname(fileURLToPath(import.meta.url));
  let root = resolve(here, '../..');
  let evidencePath = null;
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--json') json = true;
    else if (argv[i] === '--root' && argv[i + 1]) root = resolve(argv[(i += 1)]);
    else if (argv[i] === '--evidence' && argv[i + 1]) evidencePath = resolve(argv[(i += 1)]);
    else {
      io.err(USAGE);
      return 2;
    }
  }
  const appDir = resolve(root, 'artifacts/aforce-os');
  const easPath = resolve(appDir, 'eas.json');
  let eas;
  let appFiles;
  let checklist;
  try {
    eas = JSON.parse(readFileSync(easPath, 'utf8'));
    appFiles = readdirSync(appDir);
    checklist = readFileSync(resolve(root, 'governance/BETA-RELEASE-CHECKLIST.md'), 'utf8');
  } catch {
    // A parser or file-system message can quote paths or contents; do not relay it.
    io.err('HOLD: the EAS configuration, the app folder or the release checklist could not be read.');
    return 2;
  }
  const quiet = { ...SILENT, now: io.now ?? SILENT.now };
  const preflightExit = preflightMain(['--eas', easPath], quiet);
  const pairingExit = pairingMain(
    ['--eas', easPath, '--evidence', evidencePath ?? resolve(root, 'docs/release/evidence/clerk-pairing.json')],
    quiet,
  );
  const result = evaluateReleaseHold({ preflightExit, pairingExit, eas, appFiles, checklist });
  io.out(json ? JSON.stringify(result, null, 2) : formatReport(result));
  return result.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
