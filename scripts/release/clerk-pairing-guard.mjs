#!/usr/bin/env node
/**
 * External beta Clerk pairing guard — offline, read-only, fail-closed.
 *
 * The one real sign-in rule is `client Clerk instance == server Clerk
 * instance` (governance/CLERK-PAIRING-STATE.md). The client half is in the
 * committed eas.json. The server half is not in this repository at all, so
 * this guard refuses the release until a recorded run of
 * `scripts/verify-clerk-pairing.mjs` against the production server is
 * supplied as an evidence file, and then holds every external binary to it.
 *
 * It answers one question for each of the four binaries an external release
 * can produce (`beta-external` and `beta-external-apk`, on iOS and Android):
 * does the sign-in key that binary will actually carry belong to the same
 * production Clerk instance the evidenced server validates against?
 *
 * Each binary is resolved the way EAS resolves it: `extends` is walked to the
 * root, child values replace parent values, `env` is merged key by key, and
 * then the platform object (`ios` / `android`, itself merged along the chain)
 * is laid over the result. A platform value therefore wins on its platform,
 * even when it is inherited from a parent and the child sets the common one.
 *
 * It reads two JSON files. It makes no network request, starts no build and
 * writes nothing. It never prints a configuration or evidence value: findings
 * name the profile, the platform, the field and a reason code only.
 *
 * USAGE
 *   node scripts/release/clerk-pairing-guard.mjs
 *   node scripts/release/clerk-pairing-guard.mjs --json
 *   node scripts/release/clerk-pairing-guard.mjs --eas <eas.json> --evidence <evidence.json>
 *
 * EXIT CODES
 *   0  every external binary is paired with the evidenced production server
 *   1  blocked (one or more findings, including missing or invalid evidence)
 *   2  the check itself could not run (bad arguments, unreadable eas.json)
 *
 * WHAT IT CANNOT DO. It cannot confirm the evidence is true — only that it is
 * complete, self-consistent, recent, and matched by the client. See
 * docs/release/CLERK-PAIRING-CHECKLIST.md.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DEFAULT_POLICY as PREFLIGHT_POLICY,
  PROFILES,
  inspectClerkKey,
  resolveChain,
} from './beta-external-preflight.mjs';

export { PROFILES };
export const PLATFORMS = Object.freeze(['ios', 'android']);
export const EVIDENCE_SCHEMA = 'aforce.clerk-pairing-evidence.v1';
export const EVIDENCE_METHOD = 'scripts/verify-clerk-pairing.mjs';

const CLERK_KEY = 'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY';
const API_BASE = 'EXPO_PUBLIC_API_BASE';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The policy the command line uses. Tests pass their own; the command line has
 * no flag that replaces or relaxes it.
 */
export const DEFAULT_POLICY = Object.freeze({
  /** Servers an external binary may talk to — the preflight's list, not a second one. */
  trustedApiBases: PREFLIGHT_POLICY.trustedApiBases,
  /** The deployment environment the evidence must have been taken from. */
  requiredDeploymentEnvironment: 'production',
  /** Evidence older than this is a block: the server may have changed since. */
  maxEvidenceAgeDays: 14,
  /** Tolerated clock difference between the verifier's machine and this one. */
  maxFutureSkewMs: 5 * 60 * 1000,
  /**
   * Reserved and documentation hostnames (`.test`, `.example`, `example.com`,
   * ...) can never be a real Clerk instance. Only the tests turn this off.
   */
  rejectReservedHosts: true,
  /**
   * Variables that make the app sign in somewhere other than the publishable
   * key says (`app/_layout.tsx` swaps the key when staging is on and routes
   * through a proxy when one is set) or reach a different server. Their
   * PRESENCE blocks, whatever the value. Any other variable whose name
   * contains CLERK is treated the same way.
   */
  authRouteEnv: Object.freeze([
    'EXPO_PUBLIC_BETA_STAGING',
    'EXPO_PUBLIC_BETA_CLERK_PUBLISHABLE_KEY',
    'EXPO_PUBLIC_CLERK_PROXY_URL',
    'EXPO_PUBLIC_DOMAIN',
  ]),
});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '' && v === v.trim();
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
/** Field names are printed; anything that is not a plain identifier is not. */
const safeName = (k) => (/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(k) ? k : '[unprintable-name]');

const HOSTNAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;
const RESERVED_HOST = /(^|\.)(test|example|invalid|localhost|local|internal)$|(^|\.)example\.(com|net|org)$/;
const PLACEHOLDER_TEXT = /[<>{}]|^(todo|tbd|n\/a|na|none|unknown|pending|placeholder|name|\?+)$/i;
/** A secret key or signing secret with any body at all (the bare prefix is allowed). */
const SECRET_SHAPE = /sk_(test|live)_[A-Za-z0-9]|whsec_[A-Za-z0-9]/;
const PUBLISHABLE_SHAPE = /pk_(test|live)_[A-Za-z0-9]/;
const ISO_UTC = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/;

const isHost = (v) => typeof v === 'string' && v.length <= 253 && HOSTNAME.test(v);

// ---------------------------------------------------------------- evidence --

const EVIDENCE_KEYS = Object.freeze([
  'schema',
  'method',
  'verifiedAt',
  'verifiedBy',
  'founderApproval',
  'apiBase',
  'deployment',
  'server',
]);
const DEPLOYMENT_KEYS = Object.freeze(['project', 'environment', 'service', 'publicHost']);
const SERVER_KEYS = Object.freeze([
  'publishablePrefix',
  'publishableHost',
  'secretPrefix',
  'bapiStatus',
  'primaryFrontendApi',
]);

/** Strict UTC timestamp -> epoch ms, or null. Rejects dates that roll over. */
function parseUtc(value) {
  if (typeof value !== 'string') return null;
  const m = ISO_UTC.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  const ms = Date.UTC(y, mo - 1, d, h, mi, s);
  const back = new Date(ms);
  if (
    back.getUTCFullYear() !== y ||
    back.getUTCMonth() !== mo - 1 ||
    back.getUTCDate() !== d ||
    back.getUTCHours() !== h ||
    back.getUTCMinutes() !== mi ||
    back.getUTCSeconds() !== s
  ) {
    return null;
  }
  return ms;
}

/**
 * Validate a pairing evidence record. Pure: no I/O, no clock.
 *
 * @param {unknown} evidence  parsed JSON, or `undefined` when there is none
 * @param {number} now        epoch milliseconds to judge freshness against
 * @returns {{ ok: boolean, findings: Array, facts: null | { apiBase: string, instanceHost: string } }}
 */
export function validateEvidence(evidence, now, policy = DEFAULT_POLICY) {
  const findings = [];
  const block = (code, field, detail) =>
    findings.push({ profile: null, platform: null, code, field: `evidence${field ? `.${field}` : ''}`, detail });
  const done = () => ({ ok: false, findings, facts: null });

  if (evidence === undefined) {
    block('EVIDENCE_MISSING', '', 'no server pairing evidence was supplied');
    return done();
  }
  if (!isObject(evidence)) {
    block('EVIDENCE_MALFORMED', '', 'is not a JSON object');
    return done();
  }
  // A real secret must never be in this file. Say so, print nothing, stop.
  if (SECRET_SHAPE.test(JSON.stringify(evidence))) {
    block('EVIDENCE_CONTAINS_SECRET', '', 'contains a secret-shaped value; remove it and rotate that secret');
    return done();
  }
  if (PUBLISHABLE_SHAPE.test(JSON.stringify(evidence))) {
    block('EVIDENCE_CONTAINS_KEY', '', 'contains a whole key; record the 8-character prefix only');
  }

  const section = (object, keys, prefix) => {
    for (const key of Object.keys(object)) {
      if (!keys.includes(key)) {
        block('EVIDENCE_UNKNOWN_FIELD', `${prefix}${safeName(key)}`, 'is not part of the evidence record');
      }
    }
    for (const key of keys) {
      if (!own(object, key)) block('EVIDENCE_INCOMPLETE', `${prefix}${key}`, 'is required and absent');
    }
  };
  section(evidence, EVIDENCE_KEYS, '');
  const deployment = isObject(evidence.deployment) ? evidence.deployment : null;
  const server = isObject(evidence.server) ? evidence.server : null;
  if (own(evidence, 'deployment') && !deployment) block('EVIDENCE_MALFORMED', 'deployment', 'is not an object');
  if (own(evidence, 'server') && !server) block('EVIDENCE_MALFORMED', 'server', 'is not an object');
  if (deployment) section(deployment, DEPLOYMENT_KEYS, 'deployment.');
  if (server) section(server, SERVER_KEYS, 'server.');
  if (findings.length > 0) return done();

  // From here every field exists; each is judged on its own so one run of the
  // guard reports everything that is wrong with the record.
  if (evidence.schema !== EVIDENCE_SCHEMA) block('EVIDENCE_SCHEMA', 'schema', 'is not the supported evidence schema');
  if (evidence.method !== EVIDENCE_METHOD) {
    block('EVIDENCE_METHOD', 'method', `was not produced by ${EVIDENCE_METHOD}`);
  }

  for (const [field, value] of [
    ['verifiedBy', evidence.verifiedBy],
    ['founderApproval', evidence.founderApproval],
    ['deployment.project', deployment.project],
    ['deployment.service', deployment.service],
  ]) {
    if (!isText(value)) block('EVIDENCE_MALFORMED', field, 'is empty or not text');
    else if (PLACEHOLDER_TEXT.test(value)) block('EVIDENCE_PLACEHOLDER', field, 'is still a placeholder');
  }

  // --- when ----------------------------------------------------------------
  if (typeof now !== 'number' || !Number.isFinite(now)) {
    block('EVIDENCE_CLOCK_MISSING', 'verifiedAt', 'no reference time was given, so freshness cannot be judged');
  } else {
    const at = parseUtc(evidence.verifiedAt);
    if (at === null) block('EVIDENCE_MALFORMED', 'verifiedAt', 'is not a UTC timestamp (YYYY-MM-DDTHH:MM:SSZ)');
    else if (at > now + policy.maxFutureSkewMs) {
      block('EVIDENCE_FROM_FUTURE', 'verifiedAt', 'is later than the current time');
    } else if (now - at > policy.maxEvidenceAgeDays * DAY_MS) {
      block('EVIDENCE_STALE', 'verifiedAt', `is older than ${policy.maxEvidenceAgeDays} days; verify the server again`);
    }
  }

  // --- which server --------------------------------------------------------
  if (deployment.environment !== policy.requiredDeploymentEnvironment) {
    block(
      'EVIDENCE_WRONG_DEPLOYMENT',
      'deployment.environment',
      `was not taken from the ${policy.requiredDeploymentEnvironment} deployment`,
    );
  }
  if (!isHost(deployment.publicHost)) {
    block('EVIDENCE_MALFORMED', 'deployment.publicHost', 'is not a bare lower-case hostname');
  }
  let apiBaseOk = false;
  if (!isText(evidence.apiBase)) block('EVIDENCE_MALFORMED', 'apiBase', 'is empty or not text');
  else if (!policy.trustedApiBases.includes(evidence.apiBase)) {
    block('EVIDENCE_UNTRUSTED_API', 'apiBase', 'is not an approved external-beta API base');
  } else {
    let host = null;
    try {
      const url = new URL(evidence.apiBase);
      if (url.protocol === 'https:' && url.port === '' && url.username === '' && url.password === '') {
        host = url.hostname;
      }
    } catch {
      host = null;
    }
    if (host === null) block('EVIDENCE_MALFORMED', 'apiBase', 'is not a plain https address');
    else if (host !== deployment.publicHost) {
      block(
        'EVIDENCE_SERVER_MISMATCH',
        'apiBase',
        'is not served by the deployment the verification ran against',
      );
    } else apiBaseOk = true;
  }

  // --- which Clerk instance ------------------------------------------------
  if (server.bapiStatus !== 200) {
    block('EVIDENCE_NOT_AUTHORITATIVE', 'server.bapiStatus', 'Clerk did not confirm the server secret (expected 200)');
  }
  if (server.secretPrefix === 'sk_test_') {
    block('EVIDENCE_SERVER_DEV_INSTANCE', 'server.secretPrefix', 'the server holds a development (test) secret');
  } else if (server.secretPrefix !== 'sk_live_') {
    block('EVIDENCE_MALFORMED', 'server.secretPrefix', 'is not the 8-character secret-key prefix');
  }
  if (server.publishablePrefix === 'pk_test_') {
    block('EVIDENCE_SERVER_DEV_INSTANCE', 'server.publishablePrefix', 'the server holds a development (test) key');
  } else if (server.publishablePrefix !== 'pk_live_') {
    block('EVIDENCE_MALFORMED', 'server.publishablePrefix', 'is not the 8-character publishable-key prefix');
  }
  let instanceOk = true;
  for (const field of ['primaryFrontendApi', 'publishableHost']) {
    const value = server[field];
    if (!isHost(value)) {
      block('EVIDENCE_MALFORMED', `server.${field}`, 'is not a bare lower-case hostname');
      instanceOk = false;
    } else if (value.endsWith('.accounts.dev')) {
      block('EVIDENCE_SERVER_DEV_INSTANCE', `server.${field}`, 'is a development sign-in instance');
      instanceOk = false;
    } else if (policy.rejectReservedHosts && RESERVED_HOST.test(value)) {
      block('EVIDENCE_PLACEHOLDER', `server.${field}`, 'is a reserved or documentation hostname');
      instanceOk = false;
    }
  }
  if (instanceOk && server.publishableHost !== server.primaryFrontendApi) {
    block(
      'EVIDENCE_SERVER_SELF_MISMATCH',
      'server.publishableHost',
      "the server's own publishable key and secret belong to different instances",
    );
  }

  if (findings.length > 0 || !apiBaseOk) return done();
  return {
    ok: true,
    findings,
    facts: { apiBase: evidence.apiBase, instanceHost: server.primaryFrontendApi },
  };
}

// ----------------------------------------------------------------- targets --

/**
 * Resolve the environment one platform of one profile is built with, keeping
 * where each value came from. `chain` is child first, as `resolveChain` gives it.
 */
export function resolvePlatformEnv(build, chain, platform) {
  const common = new Map();
  const override = new Map();
  const malformed = [];
  const put = (target, env, profile, section) => {
    for (const [key, value] of Object.entries(env)) target.set(key, { value, profile, section });
  };
  for (const profile of [...chain].reverse()) {
    const node = build[profile];
    if (own(node, 'env')) {
      if (isObject(node.env)) put(common, node.env, profile, 'env');
      else malformed.push('env');
    }
    if (own(node, platform)) {
      const section = node[platform];
      if (!isObject(section)) malformed.push(platform);
      else if (own(section, 'env')) {
        if (isObject(section.env)) put(override, section.env, profile, `${platform}.env`);
        else malformed.push(`${platform}.env`);
      }
    }
  }
  return { env: new Map([...common, ...override]), override, malformed: [...new Set(malformed)] };
}

function checkTarget(build, name, platform, evidence, policy) {
  const findings = [];
  const block = (code, field, detail) => findings.push({ profile: name, platform, code, field, detail });
  const fail = (extra = {}) => ({ profile: name, platform, ok: false, chain: null, keySource: null, ...extra, findings });

  const walked = resolveChain(build, name);
  if (walked.error) {
    block(walked.error, 'extends', 'the profile chain could not be resolved');
    return fail();
  }
  const { chain } = walked;
  const { env, override, malformed } = resolvePlatformEnv(build, chain, platform);
  for (const field of malformed) block('SECTION_MALFORMED', field, 'is not an object somewhere in the chain');

  const isRoute = (key) => policy.authRouteEnv.includes(key) || (/clerk/i.test(key) && key !== CLERK_KEY);
  const decidesAuth = (key) => key === CLERK_KEY || key === API_BASE || isRoute(key);
  const whence = (entry) =>
    `${entry.profile === name ? 'set on this profile' : `inherited from ${safeName(entry.profile)}`} (${entry.section})`;

  // --- platform overrides --------------------------------------------------
  // Whatever a platform section says about sign-in or the server, it says it
  // for one platform only. Blocked even when the value restates the common one.
  for (const [key, entry] of override) {
    if (decidesAuth(key)) {
      block(
        'PLATFORM_AUTH_OVERRIDE',
        `${platform}.env.${safeName(key)}`,
        `${whence(entry)}: decides sign-in or the server for ${platform} only`,
      );
    }
  }

  // --- everything the binary carries ---------------------------------------
  for (const [key, entry] of env) {
    const field = `env.${safeName(key)}`;
    if (isRoute(key)) {
      block('AUTH_ROUTE_OVERRIDE', field, `${whence(entry)}: reroutes sign-in or the server away from the checked key`);
    }
    if (typeof entry.value !== 'string') continue;
    if (SECRET_SHAPE.test(entry.value)) block('SECRET_IN_CONFIG', field, `${whence(entry)}: looks like a secret key`);
    else if (key !== CLERK_KEY && !isRoute(key) && PUBLISHABLE_SHAPE.test(entry.value)) {
      block('STRAY_PUBLISHABLE_KEY', field, `${whence(entry)}: a sign-in key in a variable the app does not read it from`);
    }
  }

  // --- server --------------------------------------------------------------
  const base = env.get(API_BASE);
  if (!base) block('API_MISSING', `env.${API_BASE}`, 'no API base resolves');
  else if (!isText(base.value)) block('API_MALFORMED', `env.${API_BASE}`, `${whence(base)}: empty or not a string`);

  // --- sign-in key ---------------------------------------------------------
  const entry = env.get(CLERK_KEY);
  let host = null;
  let keySource = null;
  if (!entry) block('CLERK_KEY_MISSING', `env.${CLERK_KEY}`, 'no sign-in key resolves from the committed file');
  else {
    keySource = { profile: safeName(entry.profile), section: entry.section, inherited: entry.profile !== name };
    const key = inspectClerkKey(entry.value);
    if (!key.ok) {
      block('CLERK_KEY_MALFORMED', `env.${CLERK_KEY}`, `${whence(entry)}: not a well-formed publishable key`);
    } else if (key.mode !== 'live') {
      block('CLERK_TEST_KEY', `env.${CLERK_KEY}`, `${whence(entry)}: a development (test) sign-in key`);
    } else if (key.host.endsWith('.accounts.dev')) {
      block('CLERK_DEV_INSTANCE', `env.${CLERK_KEY}`, `${whence(entry)}: points at a development sign-in instance`);
    } else host = key.host;
  }

  // --- pairing -------------------------------------------------------------
  if (!evidence.ok) {
    block('PAIRING_UNVERIFIED', 'pairing', 'no valid server evidence, so the pairing cannot be confirmed');
  } else {
    if (base && isText(base.value) && base.value !== evidence.facts.apiBase) {
      block('SERVER_NOT_EVIDENCED', `env.${API_BASE}`, `${whence(base)}: not the server the evidence was taken from`);
    }
    if (host !== null && host !== evidence.facts.instanceHost) {
      block(
        'CLERK_PAIRING_MISMATCH',
        `env.${CLERK_KEY}`,
        `${whence(entry)}: a live key for a different instance than the server validates against`,
      );
    }
  }

  return {
    profile: name,
    platform,
    ok: findings.length === 0,
    chain: chain.map(safeName),
    keySource,
    findings,
    // Not part of the report: used below to compare platforms, then dropped.
    instance: host,
    apiBase: base && isText(base.value) ? base.value : null,
  };
}

/**
 * Evaluate the pairing of every external binary. Pure: no I/O, no clock.
 *
 * @param {{ eas: unknown, evidence: unknown, now: number }} input
 *   `evidence` is the parsed evidence record, or `undefined` when there is none.
 *   `now` is epoch milliseconds; the function never reads the clock itself.
 */
export function evaluateClerkPairing({ eas, evidence, now } = {}, policy = DEFAULT_POLICY) {
  const checkedEvidence = validateEvidence(evidence, now, policy);
  const result = {
    ok: false,
    evidence: { ok: checkedEvidence.ok, findings: checkedEvidence.findings },
    targets: [],
    findings: [...checkedEvidence.findings],
  };
  const pairs = PROFILES.flatMap((profile) => PLATFORMS.map((platform) => [profile, platform]));

  if (!isObject(eas) || !isObject(eas.build)) {
    for (const [profile, platform] of pairs) {
      const finding = { profile, platform, code: 'CONFIG_MALFORMED', field: 'build', detail: 'the file has no build section' };
      result.targets.push({ profile, platform, ok: false, chain: null, keySource: null, findings: [finding] });
      result.findings.push(finding);
    }
    return result;
  }

  const checked = pairs.map(([profile, platform]) => checkTarget(eas.build, profile, platform, checkedEvidence, policy));

  // One release, one sign-in instance and one server. A release whose binaries
  // disagree cannot all be paired with the same server, evidence or not.
  const instances = new Set(checked.map((t) => t.instance).filter((v) => v));
  const servers = new Set(checked.map((t) => t.apiBase).filter((v) => v));
  for (const target of checked) {
    const block = (code, field, detail) => {
      target.findings.push({ profile: target.profile, platform: target.platform, code, field, detail });
      target.ok = false;
    };
    if (instances.size > 1 && target.instance) {
      block('RELEASE_INSTANCE_SPLIT', `env.${CLERK_KEY}`, 'the external binaries do not all use the same sign-in instance');
    }
    if (servers.size > 1 && target.apiBase) {
      block('RELEASE_SERVER_SPLIT', `env.${API_BASE}`, 'the external binaries do not all talk to the same server');
    }
    const { instance, apiBase, ...report } = target;
    result.targets.push(report);
    result.findings.push(...report.findings);
  }

  result.ok = checkedEvidence.ok && result.targets.length === pairs.length && result.findings.length === 0;
  return result;
}

/** Human-readable report. Names, fields and reason codes only. */
export function formatReport(result) {
  const lines = ['External beta Clerk pairing guard (offline)', ''];
  lines.push(`server evidence: ${result.evidence.ok ? 'ACCEPTED' : 'NOT ACCEPTED'}`);
  for (const f of result.evidence.findings) lines.push(`  [${f.code}] ${f.field} — ${f.detail}`);
  for (const t of result.targets) {
    lines.push('', `${t.profile} / ${t.platform}: ${t.ok ? 'PAIRED' : 'BLOCKED'}`);
    if (t.chain) lines.push(`  resolves through: ${t.chain.join(' -> ')}`);
    if (t.keySource) {
      lines.push(
        `  sign-in key from: ${t.keySource.profile} (${t.keySource.section})${t.keySource.inherited ? ' — inherited' : ''}`,
      );
    }
    for (const f of t.findings) lines.push(`  [${f.code}] ${f.field} — ${f.detail}`);
  }
  lines.push(
    '',
    result.ok
      ? 'RESULT: PAIRED — every external binary matches the evidenced production server. The release preflight must also pass.'
      : `RESULT: BLOCKED — ${result.findings.length} finding(s). Do not build or distribute.`,
  );
  return lines.join('\n');
}

const USAGE = 'usage: clerk-pairing-guard.mjs [--json] [--eas <path-to-eas.json>] [--evidence <path-to-evidence.json>]';

export function main(argv, io = { out: console.log, err: console.error, now: () => Date.now() }) {
  const here = dirname(fileURLToPath(import.meta.url));
  let easPath = resolve(here, '../../artifacts/aforce-os/eas.json');
  let evidencePath = resolve(here, '../../docs/release/evidence/clerk-pairing.json');
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--json') json = true;
    else if (argv[i] === '--eas' && argv[i + 1]) easPath = resolve(argv[(i += 1)]);
    else if (argv[i] === '--evidence' && argv[i + 1]) evidencePath = resolve(argv[(i += 1)]);
    else {
      io.err(USAGE);
      return 2;
    }
  }
  let eas;
  try {
    eas = JSON.parse(readFileSync(easPath, 'utf8'));
  } catch {
    // The parser's message can quote file contents; do not relay it.
    io.err('BLOCKED: the EAS configuration could not be read or is not valid JSON.');
    return 2;
  }
  // No evidence file is the expected state until the server is verified: it is
  // a block, not a tool failure. An unreadable one is reported as malformed.
  let evidence;
  let raw = null;
  try {
    raw = readFileSync(evidencePath, 'utf8');
  } catch {
    raw = null;
  }
  if (raw !== null) {
    try {
      evidence = JSON.parse(raw);
    } catch {
      evidence = null;
    }
  }
  const result = evaluateClerkPairing({ eas, evidence, now: io.now ? io.now() : Date.now() });
  io.out(json ? JSON.stringify(result, null, 2) : formatReport(result));
  return result.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
