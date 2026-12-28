/**
 * Regression tests for the external beta Clerk pairing guard.
 *
 *   node --test scripts/release/clerk-pairing-guard.test.mjs
 *
 * Offline and deterministic: every case is a synthetic configuration and a
 * synthetic evidence record built in memory, judged against a fixed clock.
 * The one group that reads the committed eas.json pins its current verdict.
 * Every key and host below is a fixture made from a reserved `.test` name;
 * none is, or resembles, a real credential or a real Clerk instance.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_POLICY,
  EVIDENCE_METHOD,
  EVIDENCE_SCHEMA,
  PLATFORMS,
  PROFILES,
  evaluateClerkPairing,
  formatReport,
  main,
  resolvePlatformEnv,
  validateEvidence,
} from './clerk-pairing-guard.mjs';

// Any attempt to reach the network or read the clock fails the run.
globalThis.fetch = () => {
  throw new Error('network access attempted in an offline test');
};

const pk = (mode, host) => `pk_${mode}_${Buffer.from(`${host}$`).toString('base64').replace(/=+$/, '')}`;
const HOST = 'clerk.aforce-fixture.test';
const OTHER_HOST = 'clerk.other-app.test';
const LIVE = pk('live', HOST);
const OTHER_LIVE = pk('live', OTHER_HOST);
const TEST = pk('test', 'fixture-ox-1.clerk.accounts.dev');
const API_HOST = 'api.aforce-fixture.test';
const API = `https://${API_HOST}/api`;
const OTHER_API = 'https://api.other-app.test/api';
const CLERK = 'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY';
const BASE = 'EXPO_PUBLIC_API_BASE';
const NOW = Date.UTC(2027, 0, 10, 12, 0, 0);
const TARGETS = PROFILES.flatMap((profile) => PLATFORMS.map((platform) => [profile, platform]));

/** Fixture hosts are reserved names, so the tests' policy has to admit them. */
const POLICY = Object.freeze({
  ...DEFAULT_POLICY,
  trustedApiBases: Object.freeze([API, OTHER_API]),
  rejectReservedHosts: false,
});

function goodEas() {
  return {
    build: {
      production: {
        channel: 'production',
        env: { [BASE]: API, [CLERK]: LIVE, PNPM_CONFIG_DANGEROUSLY_ALLOW_ALL_BUILDS: 'true' },
        ios: { resourceClass: 'm-medium' },
        android: { buildType: 'app-bundle' },
      },
      internal: { extends: 'production', channel: 'internal', env: { [CLERK]: TEST } },
      'beta-external': { extends: 'production', channel: 'beta-external', env: { EXPO_PUBLIC_CAP_TRAVEL: 'true' } },
      'beta-external-apk': {
        extends: 'beta-external',
        distribution: 'internal',
        android: { buildType: 'apk' },
        env: {},
      },
    },
  };
}

function goodEvidence() {
  return {
    schema: EVIDENCE_SCHEMA,
    method: EVIDENCE_METHOD,
    verifiedAt: '2027-01-08T09:30:00Z',
    verifiedBy: 'Fixture Verifier',
    founderApproval: 'Fixture Founder, 2027-01-08',
    apiBase: API,
    deployment: {
      project: 'fixture-project',
      environment: 'production',
      service: 'fixture-service',
      publicHost: API_HOST,
    },
    server: {
      publishablePrefix: 'pk_live_',
      publishableHost: HOST,
      secretPrefix: 'sk_live_',
      bapiStatus: 200,
      primaryFrontendApi: HOST,
    },
  };
}

const run = ({ eas, evidence, now = NOW, policy = POLICY } = {}) => {
  const config = goodEas();
  eas?.(config.build, config);
  const record = goodEvidence();
  // A mutator either edits the record in place (returns nothing) or replaces it.
  const replaced = evidence ? evidence(record) : undefined;
  const supplied = replaced === undefined ? record : replaced;
  return evaluateClerkPairing({ eas: config, evidence: supplied, now }, policy);
};
const target = (result, profile, platform) =>
  result.targets.find((t) => t.profile === profile && t.platform === platform);
const codes = (result, profile, platform) => target(result, profile, platform).findings.map((f) => f.code);
const evidenceCodes = (result) => result.evidence.findings.map((f) => f.code);

// ---------------------------------------------------------------- positive --
test('positive: a paired synthetic release passes all four binaries', () => {
  const result = run();
  assert.equal(result.ok, true, JSON.stringify(result.findings));
  assert.deepEqual(result.findings, []);
  assert.equal(result.evidence.ok, true);
  assert.deepEqual(result.targets.map((t) => [t.profile, t.platform, t.ok]), TARGETS.map((t) => [...t, true]));
  assert.match(formatReport(result), /RESULT: PAIRED/);
});

test('positive: the key may be set on the external profile instead of inherited', () => {
  const result = run({
    eas: (b) => {
      b.production.env[CLERK] = TEST; // production itself stays on a test key
      b['beta-external'].env[CLERK] = LIVE;
    },
  });
  assert.equal(result.ok, true, JSON.stringify(result.findings));
  assert.deepEqual(target(result, 'beta-external', 'ios').keySource, {
    profile: 'beta-external',
    section: 'env',
    inherited: false,
  });
  assert.deepEqual(target(result, 'beta-external-apk', 'android').keySource, {
    profile: 'beta-external',
    section: 'env',
    inherited: true,
  });
});

test('positive: evidence at the exact age limit is still accepted', () => {
  const at = NOW - DEFAULT_POLICY.maxEvidenceAgeDays * 24 * 60 * 60 * 1000;
  const verifiedAt = new Date(at).toISOString().replace('.000Z', 'Z');
  assert.equal(run({ evidence: (e) => void (e.verifiedAt = verifiedAt) }).ok, true);
});

// ------------------------------------------------------- fail closed: none --
test('no evidence: every binary is blocked even when the configuration is clean', () => {
  const result = evaluateClerkPairing({ eas: goodEas(), evidence: undefined, now: NOW }, POLICY);
  assert.equal(result.ok, false);
  assert.deepEqual(evidenceCodes(result), ['EVIDENCE_MISSING']);
  for (const [profile, platform] of TARGETS) {
    assert.deepEqual(codes(result, profile, platform), ['PAIRING_UNVERIFIED']);
  }
});

test('no input at all is blocked, not thrown', () => {
  const result = evaluateClerkPairing();
  assert.equal(result.ok, false);
  assert.equal(result.targets.length, 4);
  assert.ok(result.targets.every((t) => !t.ok && t.findings[0].code === 'CONFIG_MALFORMED'));
});

for (const [label, eas] of [
  ['null', null],
  ['an array', []],
  ['no build section', {}],
  ['a build that is not an object', { build: 'beta-external' }],
]) {
  test(`configuration is ${label}: all four binaries blocked`, () => {
    const result = evaluateClerkPairing({ eas, evidence: goodEvidence(), now: NOW }, POLICY);
    assert.equal(result.ok, false);
    assert.equal(result.targets.filter((t) => t.findings.some((f) => f.code === 'CONFIG_MALFORMED')).length, 4);
  });
}

// ------------------------------------------------------ inherited test key --
test('test key inherited from production blocks every binary and names the source', () => {
  const result = run({ eas: (b) => void (b.production.env[CLERK] = TEST) });
  assert.equal(result.ok, false);
  for (const [profile, platform] of TARGETS) {
    assert.deepEqual(codes(result, profile, platform), ['CLERK_TEST_KEY']);
    const t = target(result, profile, platform);
    assert.deepEqual(t.keySource, { profile: 'production', section: 'env', inherited: true });
    assert.match(t.findings[0].detail, /^inherited from production \(env\)/);
  }
});

test('test key set on beta-external is inherited by the APK profile', () => {
  const result = run({ eas: (b) => void (b['beta-external'].env[CLERK] = TEST) });
  assert.match(target(result, 'beta-external', 'ios').findings[0].detail, /^set on this profile \(env\)/);
  assert.match(target(result, 'beta-external-apk', 'android').findings[0].detail, /^inherited from beta-external \(env\)/);
  for (const [profile, platform] of TARGETS) assert.deepEqual(codes(result, profile, platform), ['CLERK_TEST_KEY']);
});

test('test key set only on the APK profile blocks only the APK binaries', () => {
  const result = run({ eas: (b) => void (b['beta-external-apk'].env[CLERK] = TEST) });
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result, 'beta-external', 'ios'), []);
  assert.deepEqual(codes(result, 'beta-external', 'android'), []);
  assert.deepEqual(codes(result, 'beta-external-apk', 'ios'), ['CLERK_TEST_KEY']);
  assert.deepEqual(codes(result, 'beta-external-apk', 'android'), ['CLERK_TEST_KEY']);
});

test('test key inherited through an intermediate parent is traced to it', () => {
  const result = run({
    eas: (b) => {
      b['external-base'] = { extends: 'production', env: { [CLERK]: TEST } };
      b['beta-external'].extends = 'external-base';
    },
  });
  for (const [profile, platform] of TARGETS) {
    const t = target(result, profile, platform);
    assert.deepEqual(codes(result, profile, platform), ['CLERK_TEST_KEY']);
    assert.equal(t.keySource.profile, 'external-base');
    assert.equal(t.chain.at(-1), 'production');
  }
});

test('extending an internal profile inherits its test key', () => {
  const result = run({ eas: (b) => void (b['beta-external'].extends = 'internal') });
  for (const [profile, platform] of TARGETS) {
    assert.deepEqual(codes(result, profile, platform), ['CLERK_TEST_KEY']);
    assert.equal(target(result, profile, platform).keySource.profile, 'internal');
  }
});

for (const [profile, platform] of TARGETS) {
  test(`${profile}/${platform}: no key anywhere in the chain -> CLERK_KEY_MISSING`, () => {
    const result = run({ eas: (b) => void delete b.production.env[CLERK] });
    assert.deepEqual(codes(result, profile, platform), ['CLERK_KEY_MISSING']);
    assert.equal(target(result, profile, platform).keySource, null);
  });
  test(`${profile}/${platform}: live key for a development instance -> CLERK_DEV_INSTANCE`, () => {
    const result = run({
      eas: (b) => void (b.production.env[CLERK] = pk('live', 'fixture-ox-1.clerk.accounts.dev')),
    });
    assert.deepEqual(codes(result, profile, platform), ['CLERK_DEV_INSTANCE']);
  });
  for (const [label, value] of [
    ['empty', ''],
    ['a number', 7],
    ['null', null],
    ['secret-shaped', `sk_live_${'A'.repeat(24)}`],
    ['unknown mode', LIVE.replace('pk_live_', 'pk_prod_')],
    ['not base64', 'pk_live_!!!not-base64!!!'],
    ['no terminator', `pk_live_${Buffer.from(HOST).toString('base64').replace(/=+$/, '')}`],
    ['padded with spaces', ` ${LIVE} `],
  ]) {
    test(`${profile}/${platform}: key is ${label} -> CLERK_KEY_MALFORMED`, () => {
      const result = run({ eas: (b) => void (b.production.env[CLERK] = value) });
      assert.ok(codes(result, profile, platform).includes('CLERK_KEY_MALFORMED'));
      assert.equal(result.ok, false);
    });
  }
}

test('a secret-shaped value anywhere in the resolved environment is blocked', () => {
  const result = run({ eas: (b) => void (b.production.env.SOME_TOKEN = `sk_live_${'B'.repeat(24)}`) });
  for (const [profile, platform] of TARGETS) assert.deepEqual(codes(result, profile, platform), ['SECRET_IN_CONFIG']);
});

// ---------------------------------------------------------------- mismatch --
test('live key for a different instance than the server -> CLERK_PAIRING_MISMATCH on all four', () => {
  const result = run({ eas: (b) => void (b.production.env[CLERK] = OTHER_LIVE) });
  assert.equal(result.ok, false);
  for (const [profile, platform] of TARGETS) {
    assert.deepEqual(codes(result, profile, platform), ['CLERK_PAIRING_MISMATCH']);
  }
});

test('server moved to another instance while the client stayed -> CLERK_PAIRING_MISMATCH', () => {
  const result = run({
    evidence: (e) => {
      e.server.primaryFrontendApi = OTHER_HOST;
      e.server.publishableHost = OTHER_HOST;
    },
  });
  assert.equal(result.evidence.ok, true);
  for (const [profile, platform] of TARGETS) {
    assert.deepEqual(codes(result, profile, platform), ['CLERK_PAIRING_MISMATCH']);
  }
});

test('client talks to a server other than the evidenced one -> SERVER_NOT_EVIDENCED', () => {
  const result = run({ eas: (b) => void (b.production.env[BASE] = OTHER_API) });
  for (const [profile, platform] of TARGETS) {
    assert.deepEqual(codes(result, profile, platform), ['SERVER_NOT_EVIDENCED']);
  }
});

test('only the APK profile mismatches: it is blocked and the release is reported as split', () => {
  const result = run({ eas: (b) => void (b['beta-external-apk'].env[CLERK] = OTHER_LIVE) });
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result, 'beta-external', 'ios'), ['RELEASE_INSTANCE_SPLIT']);
  assert.deepEqual(codes(result, 'beta-external-apk', 'android'), ['CLERK_PAIRING_MISMATCH', 'RELEASE_INSTANCE_SPLIT']);
});

test('only the APK profile points at another server -> split and not evidenced', () => {
  const result = run({ eas: (b) => void (b['beta-external-apk'].env[BASE] = OTHER_API) });
  assert.deepEqual(codes(result, 'beta-external', 'android'), ['RELEASE_SERVER_SPLIT']);
  assert.deepEqual(codes(result, 'beta-external-apk', 'ios'), ['SERVER_NOT_EVIDENCED', 'RELEASE_SERVER_SPLIT']);
});

for (const [label, value, code] of [
  ['missing', undefined, 'API_MISSING'],
  ['empty', '', 'API_MALFORMED'],
  ['not a string', 42, 'API_MALFORMED'],
]) {
  test(`API base ${label} -> ${code} on every binary`, () => {
    const result = run({
      eas: (b) => {
        if (value === undefined) delete b.production.env[BASE];
        else b.production.env[BASE] = value;
      },
    });
    for (const [profile, platform] of TARGETS) assert.deepEqual(codes(result, profile, platform), [code]);
  });
}

// ------------------------------------------------------ platform overrides --
for (const platform of PLATFORMS) {
  const otherPlatform = platform === 'ios' ? 'android' : 'ios';

  test(`${platform}.env test key on beta-external blocks ${platform} only, on both profiles`, () => {
    const result = run({ eas: (b) => void (b['beta-external'][platform] = { env: { [CLERK]: TEST } }) });
    assert.equal(result.ok, false);
    for (const profile of PROFILES) {
      assert.deepEqual(codes(result, profile, platform), ['PLATFORM_AUTH_OVERRIDE', 'CLERK_TEST_KEY']);
      assert.equal(target(result, profile, platform).keySource.section, `${platform}.env`);
      assert.deepEqual(codes(result, profile, otherPlatform), []);
      assert.equal(target(result, profile, otherPlatform).keySource.section, 'env');
    }
  });

  test(`${platform}.env test key inherited from production beats a live key set on the child`, () => {
    const result = run({
      eas: (b) => {
        b.production[platform].env = { [CLERK]: TEST };
        for (const profile of PROFILES) b[profile].env[CLERK] = LIVE;
      },
    });
    for (const profile of PROFILES) {
      assert.deepEqual(codes(result, profile, platform), ['PLATFORM_AUTH_OVERRIDE', 'CLERK_TEST_KEY']);
      assert.deepEqual(target(result, profile, platform).keySource, {
        profile: 'production',
        section: `${platform}.env`,
        inherited: true,
      });
      assert.deepEqual(codes(result, profile, otherPlatform), []);
    }
  });

  test(`${platform}.env on the APK profile overrides the one inherited from beta-external`, () => {
    const result = run({
      eas: (b) => {
        b['beta-external'][platform] = { env: { [CLERK]: TEST } };
        b['beta-external-apk'][platform] = { ...b['beta-external-apk'][platform], env: { [CLERK]: OTHER_LIVE } };
      },
    });
    assert.deepEqual(codes(result, 'beta-external', platform), ['PLATFORM_AUTH_OVERRIDE', 'CLERK_TEST_KEY']);
    assert.deepEqual(codes(result, 'beta-external-apk', platform), [
      'PLATFORM_AUTH_OVERRIDE',
      'CLERK_PAIRING_MISMATCH',
      'RELEASE_INSTANCE_SPLIT',
    ]);
    assert.equal(target(result, 'beta-external-apk', platform).keySource.profile, 'beta-external-apk');
  });

  test(`${platform}.env live key for another instance -> mismatch on ${platform} only`, () => {
    const result = run({ eas: (b) => void (b['beta-external'][platform] = { env: { [CLERK]: OTHER_LIVE } }) });
    for (const profile of PROFILES) {
      assert.deepEqual(codes(result, profile, platform), [
        'PLATFORM_AUTH_OVERRIDE',
        'CLERK_PAIRING_MISMATCH',
        'RELEASE_INSTANCE_SPLIT',
      ]);
      assert.deepEqual(codes(result, profile, otherPlatform), ['RELEASE_INSTANCE_SPLIT']);
    }
  });

  test(`${platform}.env restating the correct key is still blocked`, () => {
    const result = run({ eas: (b) => void (b['beta-external'][platform] = { env: { [CLERK]: LIVE } }) });
    assert.equal(result.ok, false);
    for (const profile of PROFILES) {
      assert.deepEqual(codes(result, profile, platform), ['PLATFORM_AUTH_OVERRIDE']);
      assert.deepEqual(codes(result, profile, otherPlatform), []);
    }
  });

  test(`${platform}.env API base override -> other server on ${platform} only`, () => {
    const result = run({ eas: (b) => void (b['beta-external'][platform] = { env: { [BASE]: OTHER_API } }) });
    for (const profile of PROFILES) {
      assert.deepEqual(codes(result, profile, platform), [
        'PLATFORM_AUTH_OVERRIDE',
        'SERVER_NOT_EVIDENCED',
        'RELEASE_SERVER_SPLIT',
      ]);
      assert.deepEqual(codes(result, profile, otherPlatform), ['RELEASE_SERVER_SPLIT']);
    }
  });

  for (const [name, value] of [
    ['EXPO_PUBLIC_BETA_STAGING', '1'],
    ['EXPO_PUBLIC_BETA_STAGING', '0'],
    ['EXPO_PUBLIC_BETA_CLERK_PUBLISHABLE_KEY', TEST],
    ['EXPO_PUBLIC_CLERK_PROXY_URL', 'https://proxy.aforce-fixture.test'],
    ['EXPO_PUBLIC_DOMAIN', 'other-app.test'],
    ['EXPO_PUBLIC_CLERK_SOMETHING_NEW', 'x'],
  ]) {
    test(`${platform}.env ${name}=${value === TEST ? '<test key>' : value} reroutes ${platform} only`, () => {
      const result = run({ eas: (b) => void (b['beta-external-apk'][platform] = { env: { [name]: value } }) });
      assert.equal(result.ok, false);
      assert.deepEqual(codes(result, 'beta-external-apk', platform), ['PLATFORM_AUTH_OVERRIDE', 'AUTH_ROUTE_OVERRIDE']);
      assert.deepEqual(codes(result, 'beta-external-apk', otherPlatform), []);
      assert.deepEqual(codes(result, 'beta-external', platform), []);
    });
  }

  for (const [label, value, field] of [
    ['a string', 'apk', platform],
    ['an array', [], platform],
    ['null', null, platform],
  ]) {
    test(`${platform} section is ${label} -> SECTION_MALFORMED on ${platform} only`, () => {
      const result = run({ eas: (b) => void (b['beta-external'][platform] = value) });
      for (const profile of PROFILES) {
        const t = target(result, profile, platform);
        assert.deepEqual(t.findings.map((f) => [f.code, f.field]), [['SECTION_MALFORMED', field]]);
        assert.deepEqual(codes(result, profile, otherPlatform), []);
      }
    });
  }

  test(`${platform}.env is not an object -> SECTION_MALFORMED`, () => {
    const result = run({ eas: (b) => void (b['beta-external'][platform] = { env: 'x' }) });
    assert.deepEqual(target(result, 'beta-external', platform).findings.map((f) => f.field), [`${platform}.env`]);
  });

  test(`${platform}.env carrying a non-auth variable is not this guard's finding`, () => {
    const result = run({ eas: (b) => void (b['beta-external'][platform] = { env: { SOME_BUILD_FLAG: '1' } }) });
    assert.equal(result.ok, true, JSON.stringify(result.findings));
  });
}

test('resolvePlatformEnv: platform value wins, whichever level sets it', () => {
  const build = {
    root: { env: { A: 'root', B: 'root' }, ios: { env: { A: 'root-ios' } } },
    child: { extends: 'root', env: { A: 'child', B: 'child' }, android: { env: { B: 'child-android' } } },
  };
  const value = (platform, key) => resolvePlatformEnv(build, ['child', 'root'], platform).env.get(key);
  assert.deepEqual(value('ios', 'A'), { value: 'root-ios', profile: 'root', section: 'ios.env' });
  assert.deepEqual(value('ios', 'B'), { value: 'child', profile: 'child', section: 'env' });
  assert.deepEqual(value('android', 'A'), { value: 'child', profile: 'child', section: 'env' });
  assert.deepEqual(value('android', 'B'), { value: 'child-android', profile: 'child', section: 'android.env' });
});

// ------------------------------------------- common auth-route variables ---
for (const name of [...DEFAULT_POLICY.authRouteEnv, 'CLERK_ANYTHING']) {
  test(`${name} inherited from production -> AUTH_ROUTE_OVERRIDE on every binary`, () => {
    const result = run({ eas: (b) => void (b.production.env[name] = 'x') });
    for (const [profile, platform] of TARGETS) {
      assert.deepEqual(codes(result, profile, platform), ['AUTH_ROUTE_OVERRIDE']);
    }
  });
}

test('a sign-in key parked in an unrelated variable is blocked', () => {
  const result = run({ eas: (b) => void (b['beta-external'].env.EXPO_PUBLIC_SPARE = TEST) });
  for (const [profile, platform] of TARGETS) {
    assert.deepEqual(codes(result, profile, platform), ['STRAY_PUBLISHABLE_KEY']);
  }
});

// ------------------------------------------------------------ profile chain --
for (const [label, code, mutate] of [
  ['missing profile', 'PROFILE_MISSING', (b) => void delete b['beta-external-apk']],
  ['missing parent', 'EXTENDS_MISSING_PARENT', (b) => void (b['beta-external-apk'].extends = 'nope')],
  ['extends loop', 'EXTENDS_CYCLE', (b) => void (b['beta-external'].extends = 'beta-external-apk')],
  ['profile is not an object', 'PROFILE_MALFORMED', (b) => void (b['beta-external-apk'] = 'x')],
  ['extends is not a name', 'EXTENDS_MALFORMED', (b) => void (b['beta-external-apk'].extends = 3)],
  ['common env is not an object', 'SECTION_MALFORMED', (b) => void (b['beta-external-apk'].env = [])],
]) {
  test(`chain: ${label} -> ${code} on both platforms of the APK profile`, () => {
    const result = run({ eas: mutate });
    assert.equal(result.ok, false);
    for (const platform of PLATFORMS) assert.ok(codes(result, 'beta-external-apk', platform).includes(code));
  });
}

test('a profile named like an Object.prototype member is not resolved from the prototype', () => {
  const result = run({ eas: (b) => void (b['beta-external'].extends = 'constructor') });
  assert.ok(codes(result, 'beta-external', 'ios').includes('EXTENDS_MISSING_PARENT'));
});

// ------------------------------------------------------- evidence: invalid --
/** `mutate` must make the evidence unacceptable with `code`, and block every binary. */
function rejects(name, code, mutate, { now, policy } = {}) {
  test(`evidence: ${name} -> ${code}`, () => {
    const result = run({ evidence: mutate, now, policy });
    assert.equal(result.ok, false);
    assert.equal(result.evidence.ok, false);
    assert.ok(evidenceCodes(result).includes(code), `got ${evidenceCodes(result).join(',')}`);
    for (const [profile, platform] of TARGETS) {
      assert.deepEqual(codes(result, profile, platform), ['PAIRING_UNVERIFIED']);
    }
  });
}

for (const [label, value] of [
  ['null', null],
  ['a string', 'verified'],
  ['an array', [goodEvidence()]],
  ['true', true],
]) {
  rejects(`is ${label}`, 'EVIDENCE_MALFORMED', () => value);
}
rejects('is an empty object', 'EVIDENCE_INCOMPLETE', () => ({}));
for (const field of ['schema', 'method', 'verifiedAt', 'verifiedBy', 'founderApproval', 'apiBase', 'deployment', 'server']) {
  rejects(`${field} absent`, 'EVIDENCE_INCOMPLETE', (e) => void delete e[field]);
}
for (const field of ['project', 'environment', 'service', 'publicHost']) {
  rejects(`deployment.${field} absent`, 'EVIDENCE_INCOMPLETE', (e) => void delete e.deployment[field]);
}
for (const field of ['publishablePrefix', 'publishableHost', 'secretPrefix', 'bapiStatus', 'primaryFrontendApi']) {
  rejects(`server.${field} absent`, 'EVIDENCE_INCOMPLETE', (e) => void delete e.server[field]);
}
rejects('unknown top-level field', 'EVIDENCE_UNKNOWN_FIELD', (e) => void (e.override = true));
rejects('unknown server field', 'EVIDENCE_UNKNOWN_FIELD', (e) => void (e.server.trusted = true));
rejects('unknown deployment field', 'EVIDENCE_UNKNOWN_FIELD', (e) => void (e.deployment.note = 'x'));
rejects('deployment is not an object', 'EVIDENCE_MALFORMED', (e) => void (e.deployment = 'production'));
rejects('server is not an object', 'EVIDENCE_MALFORMED', (e) => void (e.server = [HOST]));
rejects('wrong schema', 'EVIDENCE_SCHEMA', (e) => void (e.schema = 'aforce.clerk-pairing-evidence.v0'));
rejects('produced another way', 'EVIDENCE_METHOD', (e) => void (e.method = 'read from the dashboard'));
rejects('verifier is blank', 'EVIDENCE_MALFORMED', (e) => void (e.verifiedBy = '  '));
rejects('verifier is a placeholder', 'EVIDENCE_PLACEHOLDER', (e) => void (e.verifiedBy = '<name>'));
rejects('approval is a placeholder', 'EVIDENCE_PLACEHOLDER', (e) => void (e.founderApproval = 'TBD'));
rejects('approval is not text', 'EVIDENCE_MALFORMED', (e) => void (e.founderApproval = true));
rejects('project is a placeholder', 'EVIDENCE_PLACEHOLDER', (e) => void (e.deployment.project = 'unknown'));

// when
rejects('older than the age limit', 'EVIDENCE_STALE', (e) => void (e.verifiedAt = '2026-12-27T11:59:59Z'));
rejects('from the future', 'EVIDENCE_FROM_FUTURE', (e) => void (e.verifiedAt = '2027-01-10T12:05:01Z'));
for (const value of ['2027-01-08', '2027-01-08T09:30:00+00:00', '2027-01-08 09:30:00Z', '2027-02-30T09:30:00Z', '2027-01-08T24:00:00Z', 1799400600000, '']) {
  rejects(`verifiedAt is ${JSON.stringify(value)}`, 'EVIDENCE_MALFORMED', (e) => void (e.verifiedAt = value));
}
for (const now of [undefined, null, NaN, Infinity, '2027-01-10']) {
  test(`evidence: reference time is ${String(now)} -> EVIDENCE_CLOCK_MISSING`, () => {
    const result = evaluateClerkPairing({ eas: goodEas(), evidence: goodEvidence(), now }, POLICY);
    assert.equal(result.ok, false);
    assert.deepEqual(evidenceCodes(result), ['EVIDENCE_CLOCK_MISSING']);
  });
}

// which server
rejects('taken from staging', 'EVIDENCE_WRONG_DEPLOYMENT', (e) => void (e.deployment.environment = 'staging'));
rejects('API base not approved', 'EVIDENCE_UNTRUSTED_API', (e) => void (e.apiBase = 'https://api.unlisted.test/api'));
rejects('API base served by another deployment', 'EVIDENCE_SERVER_MISMATCH', (e) => void (e.apiBase = OTHER_API));
rejects('public host is a URL', 'EVIDENCE_MALFORMED', (e) => void (e.deployment.publicHost = `https://${API_HOST}`));
rejects('API base is not text', 'EVIDENCE_MALFORMED', (e) => void (e.apiBase = [API]));
rejects(
  'API base is not https',
  'EVIDENCE_MALFORMED',
  (e) => void (e.apiBase = `http://${API_HOST}/api`),
  { policy: { ...POLICY, trustedApiBases: [`http://${API_HOST}/api`] } },
);

// which instance
rejects('Clerk rejected the secret', 'EVIDENCE_NOT_AUTHORITATIVE', (e) => void (e.server.bapiStatus = 401));
rejects('status recorded as text', 'EVIDENCE_NOT_AUTHORITATIVE', (e) => void (e.server.bapiStatus = '200'));
rejects('server holds a test secret', 'EVIDENCE_SERVER_DEV_INSTANCE', (e) => void (e.server.secretPrefix = 'sk_test_'));
rejects('server holds a test publishable key', 'EVIDENCE_SERVER_DEV_INSTANCE', (e) => void (e.server.publishablePrefix = 'pk_test_'));
rejects('secret prefix is something else', 'EVIDENCE_MALFORMED', (e) => void (e.server.secretPrefix = 'sk_live'));
rejects('publishable prefix is something else', 'EVIDENCE_MALFORMED', (e) => void (e.server.publishablePrefix = 'live'));
rejects('server instance is a development instance', 'EVIDENCE_SERVER_DEV_INSTANCE', (e) => {
  e.server.primaryFrontendApi = 'fixture-ox-1.clerk.accounts.dev';
  e.server.publishableHost = 'fixture-ox-1.clerk.accounts.dev';
});
rejects('server key and secret are for different instances', 'EVIDENCE_SERVER_SELF_MISMATCH', (e) => {
  e.server.publishableHost = OTHER_HOST;
});
for (const value of [`https://${HOST}`, HOST.toUpperCase(), `${HOST}/`, 'clerk', '', null]) {
  rejects(`instance host is ${JSON.stringify(value)}`, 'EVIDENCE_MALFORMED', (e) => void (e.server.primaryFrontendApi = value));
}

// secrets
rejects('carries a whole secret key', 'EVIDENCE_CONTAINS_SECRET', (e) => void (e.server.secretPrefix = `sk_live_${'C'.repeat(24)}`));
rejects('carries a secret in a note', 'EVIDENCE_CONTAINS_SECRET', (e) => void (e.verifiedBy = `ran with sk_test_${'D'.repeat(8)}`));
rejects('carries a webhook secret', 'EVIDENCE_CONTAINS_SECRET', (e) => void (e.deployment.service = `whsec_${'E'.repeat(8)}`));
rejects('carries a whole publishable key', 'EVIDENCE_CONTAINS_KEY', (e) => void (e.server.publishablePrefix = LIVE));

test('evidence: a secret is the only thing reported, and it is never echoed', () => {
  const secret = `sk_live_${'F'.repeat(24)}`;
  const result = run({ evidence: (e) => void (e.server.secretPrefix = secret) });
  assert.deepEqual(evidenceCodes(result), ['EVIDENCE_CONTAINS_SECRET']);
  assert.equal(JSON.stringify(result).includes(secret), false);
  assert.equal(formatReport(result).includes('FFFF'), false);
});

test('evidence: every problem in a complete record is reported in one run', () => {
  const result = run({
    evidence: (e) => {
      e.schema = 'x';
      e.method = 'x';
      e.verifiedAt = '2020-01-01T00:00:00Z';
      e.deployment.environment = 'staging';
      e.server.bapiStatus = 403;
      e.server.secretPrefix = 'sk_test_';
    },
  });
  assert.deepEqual(evidenceCodes(result), [
    'EVIDENCE_SCHEMA',
    'EVIDENCE_METHOD',
    'EVIDENCE_STALE',
    'EVIDENCE_WRONG_DEPLOYMENT',
    'EVIDENCE_NOT_AUTHORITATIVE',
    'EVIDENCE_SERVER_DEV_INSTANCE',
  ]);
});

// ------------------------------------------- the command line's own policy --
test('default policy: fixture (reserved) hosts are refused as evidence', () => {
  const policy = { ...DEFAULT_POLICY, trustedApiBases: [API] };
  const checked = validateEvidence(goodEvidence(), NOW, policy);
  assert.equal(checked.ok, false);
  assert.deepEqual(checked.findings.map((f) => [f.code, f.field]), [
    ['EVIDENCE_PLACEHOLDER', 'evidence.server.primaryFrontendApi'],
    ['EVIDENCE_PLACEHOLDER', 'evidence.server.publishableHost'],
  ]);
});

for (const host of ['clerk.example.com', 'clerk.example.org', 'clerk.aforce.example', 'clerk.aforce.invalid', 'clerk.aforce.localhost', 'clerk.aforce.local', 'clerk.aforce.internal']) {
  test(`default policy: ${host} is a placeholder, not an instance`, () => {
    const evidence = goodEvidence();
    evidence.server.primaryFrontendApi = host;
    evidence.server.publishableHost = host;
    const checked = validateEvidence(evidence, NOW, { ...DEFAULT_POLICY, trustedApiBases: [API] });
    assert.ok(checked.findings.every((f) => f.code === 'EVIDENCE_PLACEHOLDER'));
    assert.equal(checked.findings.length, 2);
  });
}

test('default policy: fixture evidence fails because its server is not an approved one', () => {
  const checked = validateEvidence(goodEvidence(), NOW);
  assert.equal(checked.ok, false);
  assert.ok(checked.findings.some((f) => f.code === 'EVIDENCE_UNTRUSTED_API'));
});

test('default policy: trusts no server of its own and no sign-in instance at all', () => {
  // The server list is the release preflight's; the guard has no instance
  // allow-list — the instance comes from the evidence or not at all.
  assert.ok(Object.isFrozen(DEFAULT_POLICY));
  assert.equal(DEFAULT_POLICY.rejectReservedHosts, true);
  assert.equal(DEFAULT_POLICY.requiredDeploymentEnvironment, 'production');
  assert.equal('trustedClerkHosts' in DEFAULT_POLICY, false);
  assert.equal(JSON.stringify(DEFAULT_POLICY).includes('clerk.'), false);
});

// ------------------------------------------------- determinism and purity ---
test('deterministic: the same inputs give the same result, with no clock and no randomness', () => {
  const realNow = Date.now;
  const realRandom = Math.random;
  Date.now = () => {
    throw new Error('the evaluator read the clock');
  };
  Math.random = () => {
    throw new Error('the evaluator used randomness');
  };
  try {
    const mutate = (b) => void (b['beta-external'].ios = { env: { [CLERK]: TEST } });
    const first = run({ eas: mutate });
    const second = run({ eas: mutate });
    assert.deepEqual(first, second);
    assert.equal(JSON.stringify(first), JSON.stringify(second));
    assert.equal(formatReport(first), formatReport(second));
    assert.deepEqual(run(), run());
  } finally {
    Date.now = realNow;
    Math.random = realRandom;
  }
});

test('pure: inputs are not modified', () => {
  const freeze = (o) => {
    for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v);
    return Object.freeze(o);
  };
  const eas = freeze(goodEas());
  const evidence = freeze(goodEvidence());
  assert.equal(evaluateClerkPairing({ eas, evidence, now: NOW }, POLICY).ok, true);
});

test('offline: the guard imports nothing that can reach a network or run a process', () => {
  const source = readFileSync(fileURLToPath(new URL('./clerk-pairing-guard.mjs', import.meta.url)), 'utf8');
  const imports = [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(imports, ['./beta-external-preflight.mjs', 'node:fs', 'node:path', 'node:url']);
  assert.equal(/\bfetch\s*\(|import\s*\(|require\s*\(|writeFile|appendFile|process\.env/.test(source), false);
});

// ---------------------------------------------------------------- redaction --
test('redaction: no key, host, server or evidence value appears in any output', () => {
  const outputs = [];
  for (const scenario of [
    {},
    { eas: (b) => void (b.production.env[CLERK] = TEST) },
    { eas: (b) => void (b['beta-external'].android = { env: { [CLERK]: OTHER_LIVE, [BASE]: OTHER_API } }) },
    { eas: (b) => void (b['beta-external'].env['bad name with spaces'] = TEST) },
    { evidence: (e) => void (e.server.publishableHost = OTHER_HOST) },
    { evidence: (e) => void (e['weird field!'] = HOST) },
  ]) {
    const result = run(scenario);
    outputs.push(formatReport(result), JSON.stringify(result));
  }
  const text = outputs.join('\n');
  for (const value of [LIVE, OTHER_LIVE, TEST, HOST, OTHER_HOST, API, OTHER_API, API_HOST, 'accounts.dev', 'Fixture Verifier', 'fixture-project', 'bad name with spaces', 'weird field!']) {
    assert.equal(text.includes(value), false, `output leaked ${value}`);
  }
  assert.equal(/pk_(test|live)_|sk_(test|live)_/.test(text), false);
  assert.match(text, /\[unprintable-name\]/);
});

// ------------------------------------------------------------- command line --
const REAL_EAS = fileURLToPath(new URL('../../artifacts/aforce-os/eas.json', import.meta.url));
const DEFAULT_EVIDENCE = fileURLToPath(new URL('../../docs/release/evidence/clerk-pairing.json', import.meta.url));

function cli(args, now = NOW) {
  const lines = [];
  const code = main(args, { out: (s) => lines.push(s), err: (s) => lines.push(s), now: () => now });
  return { code, text: lines.join('\n') };
}

function withFiles(files, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'clerk-pairing-guard-'));
  try {
    const paths = {};
    for (const [name, content] of Object.entries(files)) {
      paths[name] = join(dir, name);
      writeFileSync(paths[name], typeof content === 'string' ? content : JSON.stringify(content));
    }
    paths.dir = dir;
    return fn(paths);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('command line: unknown or incomplete arguments exit 2', () => {
  assert.equal(cli(['--force']).code, 2);
  assert.equal(cli(['--eas']).code, 2);
  assert.equal(cli(['--evidence']).code, 2);
  assert.equal(cli(['--policy', 'x']).code, 2);
});

test('command line: an unreadable or invalid eas.json exits 2 without quoting it', () => {
  withFiles({ 'eas.json': `{ "build": ${LIVE}` }, (p) => {
    const bad = cli(['--eas', p['eas.json']]);
    assert.equal(bad.code, 2);
    assert.equal(bad.text.includes('pk_live_'), false);
    assert.equal(cli(['--eas', join(p.dir, 'absent.json')]).code, 2);
  });
});

test('command line: a missing evidence file is a block (exit 1), not a tool failure', () => {
  withFiles({ 'eas.json': goodEas() }, (p) => {
    const { code, text } = cli(['--eas', p['eas.json'], '--evidence', join(p.dir, 'absent.json')]);
    assert.equal(code, 1);
    assert.match(text, /\[EVIDENCE_MISSING\]/);
    assert.match(text, /RESULT: BLOCKED/);
  });
});

for (const [label, content] of [
  ['not JSON', '{ not json'],
  ['empty', ''],
  ['JSON null', 'null'],
]) {
  test(`command line: an evidence file that is ${label} is a block (exit 1)`, () => {
    withFiles({ 'eas.json': goodEas(), 'evidence.json': content }, (p) => {
      const { code, text } = cli(['--eas', p['eas.json'], '--evidence', p['evidence.json']]);
      assert.equal(code, 1);
      assert.match(text, /\[EVIDENCE_MALFORMED\]/);
    });
  });
}

test('command line: fixture evidence cannot pass, because the command line has no policy flag', () => {
  withFiles({ 'eas.json': goodEas(), 'evidence.json': goodEvidence() }, (p) => {
    const { code, text } = cli(['--eas', p['eas.json'], '--evidence', p['evidence.json']]);
    assert.equal(code, 1);
    assert.match(text, /server evidence: NOT ACCEPTED/);
    assert.match(text, /\[EVIDENCE_UNTRUSTED_API\]/);
  });
});

test('command line: --json emits the same verdict as a parseable report', () => {
  withFiles({ 'eas.json': goodEas() }, (p) => {
    const { code, text } = cli(['--json', '--eas', p['eas.json'], '--evidence', join(p.dir, 'absent.json')]);
    assert.equal(code, 1);
    const parsed = JSON.parse(text);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.targets.length, 4);
    assert.equal(parsed.evidence.ok, false);
  });
});

// ------------------------------------------------ the committed repository --
test('CURRENT STATE: no pairing evidence is committed', () => {
  // When this fails, evidence has been added. That is a release decision:
  // follow docs/release/CLERK-PAIRING-CHECKLIST.md, then replace the three
  // CURRENT STATE tests with an assertion that the committed files pass.
  assert.equal(existsSync(DEFAULT_EVIDENCE), false);
});

test('CURRENT STATE: the committed eas.json is BLOCKED on all four external binaries', () => {
  const eas = JSON.parse(readFileSync(REAL_EAS, 'utf8'));
  const result = evaluateClerkPairing({ eas, evidence: undefined, now: NOW });
  assert.equal(result.ok, false);
  assert.deepEqual(evidenceCodes(result), ['EVIDENCE_MISSING']);
  for (const [profile, platform] of TARGETS) {
    assert.deepEqual(codes(result, profile, platform), ['CLERK_TEST_KEY', 'PAIRING_UNVERIFIED']);
    assert.deepEqual(target(result, profile, platform).keySource, {
      profile: 'production',
      section: 'env',
      inherited: true,
    });
  }
});

test('CURRENT STATE: the committed eas.json stays BLOCKED even against acceptable synthetic evidence', () => {
  // Evidence alone cannot unblock a client that still inherits a test key.
  const eas = JSON.parse(readFileSync(REAL_EAS, 'utf8'));
  const realBase = DEFAULT_POLICY.trustedApiBases[0];
  const evidence = goodEvidence();
  evidence.apiBase = realBase;
  evidence.deployment.publicHost = new URL(realBase).hostname;
  const result = evaluateClerkPairing({ eas, evidence, now: NOW }, { ...DEFAULT_POLICY, rejectReservedHosts: false });
  assert.equal(result.evidence.ok, true);
  assert.equal(result.ok, false);
  for (const [profile, platform] of TARGETS) assert.deepEqual(codes(result, profile, platform), ['CLERK_TEST_KEY']);
});

test('CURRENT STATE: the command line exits 1 and redacts the committed values', () => {
  const plain = cli([], Date.UTC(2026, 11, 28));
  const json = cli(['--json'], Date.UTC(2026, 11, 28));
  assert.equal(plain.code, 1);
  assert.equal(json.code, 1);
  for (const [profile, platform] of TARGETS) {
    assert.ok(plain.text.includes(`${profile} / ${platform}: BLOCKED`));
  }
  assert.match(plain.text, /server evidence: NOT ACCEPTED/);
  assert.match(plain.text, /RESULT: BLOCKED/);
  const text = `${plain.text}\n${json.text}`;
  const env = JSON.parse(readFileSync(REAL_EAS, 'utf8')).build.production.env;
  assert.equal(text.includes(env[CLERK]), false);
  assert.equal(/pk_(test|live)_/.test(text), false);
  assert.equal(text.includes('railway.app'), false);
  assert.equal(text.includes('accounts.dev'), false);
  assert.equal(JSON.parse(json.text).ok, false);
});
