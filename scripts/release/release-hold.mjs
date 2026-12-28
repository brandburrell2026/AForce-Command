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
 *   - an EAS submit route named for an external profile;
 *   - the member-isolation marker on a profile that is not external.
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

function gate(id, title, held) {
  return { id, title, status: held.length === 0 ? 'CLEAR' : 'HELD', findings: held };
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
  return held;
}

export function checkSubmitRoutes(eas) {
  const held = [];
  const submit = isObject(eas) ? eas.submit : undefined;
  if (submit === undefined) return held;
  if (!isObject(submit)) {
    return [{ code: 'SUBMIT_MALFORMED', field: 'submit', detail: 'the submit section is not an object' }];
  }
  for (const name of Object.keys(submit)) {
    if (PROFILES.includes(name) || /external/i.test(name)) {
      held.push({ code: 'EXTERNAL_SUBMIT_ROUTE', field: `submit.${name}`, detail: 'a store submission route for the external beta exists before release is authorized' });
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

/** Unticked boxes in the beta release checklist (M64: the checklist must pass). */
export function openChecklistBoxes(markdown) {
  return markdown.split('\n').filter((line) => /^\s*- \[ \]/.test(line)).length;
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
  const open = openChecklistBoxes(checklist);
  const gates = [
    gate('PREFLIGHT', 'External beta release preflight exits 0', exitFinding('PREFLIGHT_BLOCKED', preflightExit, 'beta-external-preflight')),
    gate('CLERK_PAIRING', 'Clerk pairing guard exits 0 with accepted server evidence', exitFinding('PAIRING_BLOCKED', pairingExit, 'clerk-pairing-guard')),
    gate('ENV_FILES', 'No environment file in the app folder', checkEnvFiles(appFiles)),
    gate('SUBMIT_ROUTE', 'No store submission route for the external beta', checkSubmitRoutes(eas)),
    gate('ISOLATION_MARKER', 'Only the external beta sets the member-isolation marker', checkMarker(eas)),
    gate(
      'CHECKLIST',
      'Beta release checklist has no open box',
      open === 0 ? [] : [{ code: 'CHECKLIST_OPEN', field: 'governance/BETA-RELEASE-CHECKLIST.md', detail: `${open} box(es) are not ticked` }],
    ),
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
