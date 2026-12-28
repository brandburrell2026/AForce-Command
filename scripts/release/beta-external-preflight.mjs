#!/usr/bin/env node
/**
 * External beta release preflight — offline, read-only, fail-closed.
 *
 * Resolves the `beta-external` and `beta-external-apk` EAS build profiles the
 * way EAS does (walking `extends`, child values over parent values, `env`
 * merged key by key) and refuses the release unless every resolved value is
 * one this file explicitly trusts. Anything missing, malformed, unknown or
 * inherited from a test/internal configuration is a block, never a warning.
 *
 * It reads one JSON file. It makes no network request, starts no build, and
 * writes nothing. It never prints a configuration value: findings name the
 * profile, the field and a reason code only.
 *
 * USAGE
 *   node scripts/release/beta-external-preflight.mjs            # human report
 *   node scripts/release/beta-external-preflight.mjs --json     # machine report
 *   node scripts/release/beta-external-preflight.mjs --eas <path-to-eas.json>
 *
 * EXIT CODES
 *   0  both profiles are releasable
 *   1  blocked (one or more findings)
 *   2  the check itself could not run (bad arguments, unreadable file)
 *
 * WHAT IT CANNOT SEE. Only the committed file. Values held on the EAS
 * dashboard, on the build machine, or on the server are outside it; see
 * docs/release/BETA-EXTERNAL-PREFLIGHT.md for the checks that cover those.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PROFILES = Object.freeze(['beta-external', 'beta-external-apk']);

const CAP = 'EXPO_PUBLIC_CAP_';
const CLERK_KEY = 'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY';
const API_BASE = 'EXPO_PUBLIC_API_BASE';

/**
 * The release policy the command line uses. Tests pass their own; the command
 * line has no flag that replaces or relaxes it.
 */
export const DEFAULT_POLICY = Object.freeze({
  /** The update channel both external profiles must resolve to. */
  channel: 'beta-external',
  /** Exact API bases an external binary may talk to. */
  trustedApiBases: Object.freeze(['https://aforce-command-production.up.railway.app/api']),
  /**
   * Clerk PRODUCTION instances (frontend API hosts) an external binary may
   * sign in against. EMPTY ON PURPOSE: no production instance has been
   * verified against the deployed server yet
   * (governance/CLERK-PAIRING-STATE.md). A `pk_live_` key for an instance
   * that is not listed here is blocked — a live key for the wrong application
   * is what caused the Build 63/64 black screen. Add a host only after
   * `scripts/verify-clerk-pairing.mjs` prints it for the production server.
   */
  trustedClerkHosts: Object.freeze([]),
  /** The capability variables an external build must set, exactly. */
  capabilities: Object.freeze({
    EXPO_PUBLIC_CAP_MOMENTS_FIRST: 'true',
    EXPO_PUBLIC_CAP_PREPARATION_PREVIEW: 'true',
    EXPO_PUBLIC_CAP_TRAVEL: 'true',
    EXPO_PUBLIC_CAP_APPLE_HEALTH: 'true',
    EXPO_PUBLIC_CAP_HYDROSCAN_FILM: 'true',
  }),
  /**
   * Variables an external build must set, exactly, that are not capabilities.
   * `EXPO_PUBLIC_BETA_EXTERNAL=1` is what makes the binary keep each member's
   * device data under that member's own keys from launch
   * (artifacts/aforce-os/services/userScope.ts). Without it two testers on
   * one handset read each other's saved data, so its absence is a block.
   */
  requiredEnv: Object.freeze({
    EXPO_PUBLIC_BETA_EXTERNAL: '1',
  }),
  /** Build-tooling variables that open nothing in the app. */
  allowedBuildEnv: Object.freeze(['PNPM_CONFIG_DANGEROUSLY_ALLOW_ALL_BUILDS']),
  /**
   * Variables that turn a build into an internal, demo, Social or staging
   * build. Their PRESENCE blocks, whatever the value.
   */
  forbiddenEnv: Object.freeze({
    EXPO_PUBLIC_INTERNAL_TESTFLIGHT: 'INTERNAL_OVERLAY',
    EXPO_PUBLIC_DEMO_MODE: 'DEMO_MODE',
    EXPO_PUBLIC_SOCIAL_V04: 'INTERNAL_CAPABILITY',
    EXPO_PUBLIC_BETA_STAGING: 'STAGING_BUILD',
    EXPO_PUBLIC_BETA_CLERK_PUBLISHABLE_KEY: 'STAGING_BUILD',
    EXPO_PUBLIC_CAPTURE: 'INTERNAL_CAPABILITY',
    EXPO_PUBLIC_CLERK_PROXY_URL: 'UNTRUSTED_AUTH_ROUTE',
    EXPO_PUBLIC_DOMAIN: 'UNTRUSTED_API',
  }),
  /**
   * The only properties a resolved external profile may carry at the top
   * level. Anything else (credentials source, prebuild command, legacy
   * release channel, a custom build config, ...) is blocked until reviewed.
   */
  allowedProfileKeys: Object.freeze([
    'channel',
    'env',
    'ios',
    'android',
    'distribution',
    'autoIncrement',
    'node',
    'environment',
    'developmentClient',
  ]),
  /**
   * The only properties allowed inside `ios` / `android`. EAS lets a platform
   * object repeat common properties (`env`, `channel`, `environment`,
   * `developmentClient`, ...) and the platform value WINS for that platform,
   * so a platform object could silently replace anything checked above. None
   * are allowed: every security-relevant value must sit at the top level of
   * the profile, where it is checked once for both platforms.
   */
  allowedPlatformKeys: Object.freeze({
    ios: Object.freeze(['resourceClass', 'simulator']),
    android: Object.freeze(['buildType']),
  }),
  allowedAndroidBuildTypes: Object.freeze(['apk', 'app-bundle']),
  allowedDistributions: Object.freeze(['store', 'internal']),
  /** A profile whose name starts with one of these may not be an ancestor. */
  forbiddenAncestorPrefixes: Object.freeze([
    'internal',
    'beta-staging',
    'demo',
    'preview',
    'development',
  ]),
  /** The profile every external profile must descend from. */
  requiredAncestor: 'production',
});

/**
 * Common build-profile properties EAS also accepts inside a platform object.
 * Used only to name the finding; anything not allow-listed is blocked anyway.
 */
const COMMON_PROFILE_KEYS = Object.freeze([
  'extends',
  'credentialsSource',
  'withoutCredentials',
  'releaseChannel',
  'prebuildCommand',
  'buildArtifactPaths',
  'cache',
  'config',
  'image',
  'resourceClass',
  'corepack',
  'pnpm',
  'yarn',
  'bun',
  'expoCli',
]);

const MAX_DEPTH = 16;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '' && v === v.trim();
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
/** Field names are printed; anything that is not a plain identifier is not. */
const safeName = (k) => (/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(k) ? k : '[unprintable-name]');

/**
 * Follow `extends` from `name` to the root.
 * Returns `{ chain }` (child first) or `{ error }` with a reason code.
 */
export function resolveChain(build, name) {
  const chain = [];
  const seen = new Set();
  let current = name;
  for (;;) {
    if (seen.has(current)) return { error: 'EXTENDS_CYCLE' };
    if (chain.length >= MAX_DEPTH) return { error: 'EXTENDS_TOO_DEEP' };
    if (!own(build, current)) {
      return { error: chain.length === 0 ? 'PROFILE_MISSING' : 'EXTENDS_MISSING_PARENT' };
    }
    const profile = build[current];
    if (!isObject(profile)) return { error: 'PROFILE_MALFORMED' };
    seen.add(current);
    chain.push(current);
    if (!own(profile, 'extends')) return { chain };
    if (!isText(profile.extends)) return { error: 'EXTENDS_MALFORMED' };
    current = profile.extends;
  }
}

/** Merge a chain root-first: child over parent, `env`/`ios`/`android` by key. */
function mergeChain(build, chain) {
  const merged = { env: {}, ios: {}, android: {} };
  const malformed = [];
  for (const name of [...chain].reverse()) {
    const profile = build[name];
    for (const [key, value] of Object.entries(profile)) {
      if (key === 'extends') continue;
      if (key === 'env' || key === 'ios' || key === 'android') {
        if (!isObject(value)) {
          malformed.push(key);
          continue;
        }
        Object.assign(merged[key], value);
      } else {
        merged[key] = value;
      }
    }
  }
  return { merged, malformed };
}

/**
 * Classify a Clerk publishable key without ever returning it.
 * `{ ok: true, mode: 'live' | 'test', host }` or `{ ok: false }`.
 */
export function inspectClerkKey(key) {
  if (typeof key !== 'string') return { ok: false };
  const match = /^pk_(test|live)_([A-Za-z0-9+/_-]+={0,2})$/.exec(key);
  if (!match) return { ok: false };
  const payload = match[2].replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Buffer.from(payload, 'base64');
  // Reject anything Buffer decoded leniently (stray bits, truncated groups).
  if (bytes.toString('base64').replace(/=+$/, '') !== payload) return { ok: false };
  const decoded = bytes.toString('utf8');
  if (!decoded.endsWith('$')) return { ok: false };
  const host = decoded.slice(0, -1);
  if (host.length > 253) return { ok: false };
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host)) {
    return { ok: false };
  }
  return { ok: true, mode: match[1], host };
}

function checkProfile(build, name, policy) {
  const findings = [];
  const block = (code, field, detail) => findings.push({ profile: name, code, field, detail });

  const walked = resolveChain(build, name);
  if (walked.error) {
    const detail = {
      PROFILE_MISSING: 'the profile is not defined',
      PROFILE_MALFORMED: 'a profile in the chain is not an object',
      EXTENDS_CYCLE: 'the extends chain loops back on itself',
      EXTENDS_TOO_DEEP: `the extends chain is longer than ${MAX_DEPTH}`,
      EXTENDS_MISSING_PARENT: 'the chain extends a profile that is not defined',
      EXTENDS_MALFORMED: 'an extends value is not a profile name',
    }[walked.error];
    block(walked.error, 'extends', detail);
    return { findings, chain: null };
  }
  const { chain } = walked;

  for (const ancestor of chain.slice(1)) {
    if (policy.forbiddenAncestorPrefixes.some((prefix) => ancestor.startsWith(prefix))) {
      block('UNSAFE_ANCESTOR', 'extends', 'inherits from an internal, staging, demo or dev profile');
    }
  }
  if (!chain.slice(1).includes(policy.requiredAncestor)) {
    block('MISSING_REQUIRED_ANCESTOR', 'extends', `does not descend from ${policy.requiredAncestor}`);
  }

  const { merged, malformed } = mergeChain(build, chain);
  for (const key of malformed) block('SECTION_MALFORMED', key, 'is not an object somewhere in the chain');

  // --- profile and platform shape ------------------------------------------
  for (const key of Object.keys(merged)) {
    if (!policy.allowedProfileKeys.includes(key)) {
      block('UNKNOWN_PROFILE_KEY', safeName(key), 'is not an approved build-profile property');
    }
  }
  for (const platform of ['ios', 'android']) {
    for (const key of Object.keys(merged[platform])) {
      if (policy.allowedPlatformKeys[platform].includes(key)) continue;
      const common = policy.allowedProfileKeys.includes(key) || COMMON_PROFILE_KEYS.includes(key);
      block(
        common ? 'PLATFORM_OVERRIDE' : 'UNKNOWN_PLATFORM_KEY',
        `${platform}.${safeName(key)}`,
        common
          ? `would replace the checked value on ${platform} builds`
          : `is not an approved ${platform} property`,
      );
    }
  }
  if (own(merged.android, 'buildType') && !policy.allowedAndroidBuildTypes.includes(merged.android.buildType)) {
    block('ANDROID_BUILD_TYPE', 'android.buildType', 'is not an approved Android build type');
  }
  if (own(merged, 'distribution') && !policy.allowedDistributions.includes(merged.distribution)) {
    block('DISTRIBUTION_MALFORMED', 'distribution', 'is not an approved distribution');
  }

  // --- update channel ------------------------------------------------------
  if (!own(merged, 'channel')) block('CHANNEL_MISSING', 'channel', 'no update channel resolves');
  else if (!isText(merged.channel)) block('CHANNEL_MALFORMED', 'channel', 'is not a channel name');
  else if (merged.channel !== policy.channel) {
    block('WRONG_CHANNEL', 'channel', `does not resolve to the ${policy.channel} channel`);
  }

  // --- build shape ---------------------------------------------------------
  if (own(merged, 'developmentClient') && merged.developmentClient !== false) {
    block('DEV_CLIENT', 'developmentClient', 'a development client is not a release binary');
  }
  if (own(merged.ios, 'simulator') && merged.ios.simulator !== false) {
    block('SIMULATOR_BUILD', 'ios.simulator', 'a simulator build is not a release binary');
  }
  // An EAS environment pulls dashboard variables this check cannot read.
  if (own(merged, 'environment') && merged.environment !== 'production') {
    block('UNTRUSTED_EAS_ENVIRONMENT', 'environment', 'draws variables from a non-production EAS environment');
  }

  // --- environment variables ----------------------------------------------
  const env = merged.env;
  const allowed = new Set([
    API_BASE,
    CLERK_KEY,
    ...Object.keys(policy.capabilities),
    ...Object.keys(policy.requiredEnv ?? {}),
    ...policy.allowedBuildEnv,
  ]);
  for (const [key, value] of Object.entries(env)) {
    const field = `env.${safeName(key)}`;
    if (typeof value !== 'string') block('ENV_VALUE_MALFORMED', field, 'is not a string');
    else if (/sk_(test|live)_/.test(value)) block('SECRET_IN_CONFIG', field, 'looks like a secret key');
    if (own(policy.forbiddenEnv, key)) {
      block(policy.forbiddenEnv[key], field, 'must not be present in an external build');
    } else if (key.startsWith(CAP) && !own(policy.capabilities, key)) {
      block('UNAPPROVED_CAPABILITY', field, 'is not an approved external capability');
    } else if (!allowed.has(key)) {
      block('UNKNOWN_ENV', field, 'is not on the external-build allow-list');
    }
  }
  for (const [key, expected] of Object.entries(policy.capabilities)) {
    if (!own(env, key)) block('CAPABILITY_MISSING', `env.${key}`, 'an approved capability is not set');
    else if (env[key] !== expected) {
      block('CAPABILITY_VALUE', `env.${key}`, 'does not have its approved value');
    }
  }
  for (const [key, expected] of Object.entries(policy.requiredEnv ?? {})) {
    if (!own(env, key)) block('REQUIRED_ENV_MISSING', `env.${key}`, 'a required external-build marker is not set');
    else if (env[key] !== expected) {
      block('REQUIRED_ENV_VALUE', `env.${key}`, 'does not have its required value');
    }
  }

  // --- API base ------------------------------------------------------------
  if (!own(env, API_BASE)) block('API_MISSING', `env.${API_BASE}`, 'no API base resolves');
  else if (!isText(env[API_BASE])) block('API_MALFORMED', `env.${API_BASE}`, 'is empty or not a string');
  else if (!policy.trustedApiBases.includes(env[API_BASE])) {
    block('UNTRUSTED_API', `env.${API_BASE}`, 'is not an approved external-beta API base');
  }

  // --- Clerk publishable key ----------------------------------------------
  if (!own(env, CLERK_KEY)) block('CLERK_KEY_MISSING', `env.${CLERK_KEY}`, 'no sign-in key resolves');
  else {
    const key = inspectClerkKey(env[CLERK_KEY]);
    if (!key.ok) block('CLERK_KEY_MALFORMED', `env.${CLERK_KEY}`, 'is not a well-formed publishable key');
    else if (key.mode !== 'live') {
      const direct = isObject(build[name].env) && own(build[name].env, CLERK_KEY);
      block(
        'CLERK_TEST_KEY',
        `env.${CLERK_KEY}`,
        `${direct ? 'sets' : 'inherits'} a development (test) sign-in key`,
      );
    } else if (key.host.endsWith('.accounts.dev')) {
      block('CLERK_DEV_INSTANCE', `env.${CLERK_KEY}`, 'points at a development sign-in instance');
    } else if (!policy.trustedClerkHosts.includes(key.host)) {
      block('CLERK_UNTRUSTED_INSTANCE', `env.${CLERK_KEY}`, 'is a live key for an instance that is not approved');
    }
  }

  return { findings, chain: chain.map(safeName) };
}

/**
 * Evaluate both external profiles. Pure: no I/O.
 * @returns {{ ok: boolean, profiles: Array<{ profile, ok, chain, findings }>, findings: Array }}
 */
export function evaluateBetaExternalRelease(eas, policy = DEFAULT_POLICY) {
  const result = { ok: false, profiles: [], findings: [] };
  if (!isObject(eas) || !isObject(eas.build)) {
    for (const profile of PROFILES) {
      const finding = {
        profile,
        code: 'CONFIG_MALFORMED',
        field: 'build',
        detail: 'the file has no build section',
      };
      result.profiles.push({ profile, ok: false, chain: null, findings: [finding] });
      result.findings.push(finding);
    }
    return result;
  }
  for (const profile of PROFILES) {
    const { findings, chain } = checkProfile(eas.build, profile, policy);
    result.profiles.push({ profile, ok: findings.length === 0, chain, findings });
    result.findings.push(...findings);
  }
  result.ok = result.profiles.length === PROFILES.length && result.findings.length === 0;
  return result;
}

/** Human-readable report. Contains names, fields and reason codes only. */
export function formatReport(result) {
  const lines = ['External beta release preflight (offline)'];
  for (const p of result.profiles) {
    lines.push('', `${p.profile}: ${p.ok ? 'PASS' : 'BLOCKED'}`);
    if (p.chain) lines.push(`  resolves through: ${p.chain.join(' -> ')}`);
    for (const f of p.findings) lines.push(`  [${f.code}] ${f.field} — ${f.detail}`);
  }
  lines.push(
    '',
    result.ok
      ? 'RESULT: PASS — the committed profiles are releasable. Server checks still apply.'
      : `RESULT: BLOCKED — ${result.findings.length} finding(s). Do not build or distribute.`,
  );
  return lines.join('\n');
}

export function main(argv, io = { out: console.log, err: console.error }) {
  const here = dirname(fileURLToPath(import.meta.url));
  let easPath = resolve(here, '../../artifacts/aforce-os/eas.json');
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--json') json = true;
    else if (argv[i] === '--eas' && argv[i + 1]) easPath = resolve(argv[(i += 1)]);
    else {
      io.err('usage: beta-external-preflight.mjs [--json] [--eas <path-to-eas.json>]');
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
  const result = evaluateBetaExternalRelease(eas);
  io.out(json ? JSON.stringify(result, null, 2) : formatReport(result));
  return result.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
