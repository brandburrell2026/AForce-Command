/**
 * Regression tests for the external beta release preflight.
 *
 *   node --test scripts/release/beta-external-preflight.test.mjs
 *
 * Offline: every case is a synthetic configuration built in memory, except the
 * one group that reads the committed eas.json to pin its current verdict.
 * Every key below is a fixture made from a reserved `.test` / example host.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_POLICY,
  PROFILES,
  evaluateBetaExternalRelease,
  formatReport,
  inspectClerkKey,
  main,
  resolveChain,
} from './beta-external-preflight.mjs';

const pk = (mode, host) => `pk_${mode}_${Buffer.from(`${host}$`).toString('base64').replace(/=+$/, '')}`;
const LIVE_HOST = 'clerk.aforce-fixture.test';
const LIVE = pk('live', LIVE_HOST);
const TEST = pk('test', 'fixture-ox-1.clerk.accounts.dev');
const API = 'https://api.aforce-fixture.test/api';
const CLERK = 'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY';
const BASE = 'EXPO_PUBLIC_API_BASE';

/** A policy with a synthetic trusted server and sign-in instance. */
const POLICY = { ...DEFAULT_POLICY, trustedApiBases: [API], trustedClerkHosts: [LIVE_HOST] };

/** A releasable synthetic configuration, shaped like the real file. */
function good() {
  return {
    build: {
      production: {
        channel: 'production',
        autoIncrement: true,
        env: { [BASE]: API, [CLERK]: LIVE, PNPM_CONFIG_DANGEROUSLY_ALLOW_ALL_BUILDS: 'true' },
        ios: { resourceClass: 'm-medium' },
        android: { buildType: 'app-bundle' },
      },
      internal: {
        extends: 'production',
        channel: 'internal',
        env: { [CLERK]: TEST, EXPO_PUBLIC_INTERNAL_TESTFLIGHT: 'true' },
      },
      'beta-external': {
        extends: 'production',
        channel: 'beta-external',
        env: { ...DEFAULT_POLICY.capabilities, ...DEFAULT_POLICY.requiredEnv },
      },
      'beta-external-apk': {
        extends: 'beta-external',
        distribution: 'internal',
        android: { buildType: 'apk' },
        env: {},
      },
    },
  };
}

const run = (mutate, policy = POLICY) => {
  const eas = good();
  mutate?.(eas.build, eas);
  return evaluateBetaExternalRelease(eas, policy);
};
const codes = (result, profile) =>
  result.profiles.find((p) => p.profile === profile).findings.map((f) => f.code);
/** `mutate` must block `profile` with `code`. */
function blocks(name, profile, code, mutate) {
  test(`${profile}: ${name} -> ${code}`, () => {
    const result = run(mutate);
    assert.equal(result.ok, false);
    assert.ok(codes(result, profile).includes(code), `got ${codes(result, profile).join(',')}`);
  });
}

// ---------------------------------------------------------------- positive --
test('positive: a clean synthetic configuration passes both profiles', () => {
  const result = run();
  assert.equal(result.ok, true);
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.profiles.map((p) => [p.profile, p.ok]), PROFILES.map((p) => [p, true]));
  assert.deepEqual(result.profiles[1].chain, ['beta-external-apk', 'beta-external', 'production']);
});

test('positive: each profile may carry its own approved key, server and channel', () => {
  const result = run((b) => {
    b.production.env[CLERK] = TEST; // production itself stays on a test key
    for (const name of PROFILES) {
      b[name].env[CLERK] = LIVE;
      b[name].env[BASE] = API;
      b[name].channel = 'beta-external';
    }
  });
  assert.equal(result.ok, true, JSON.stringify(result.findings));
});

test('positive: an intermediate approved parent is allowed', () => {
  const result = run((b) => {
    b['external-base'] = { extends: 'production', env: { [CLERK]: LIVE } };
    b['beta-external'].extends = 'external-base';
  });
  assert.equal(result.ok, true, JSON.stringify(result.findings));
});

test('positive: a clean configuration is reported as PASS', () => {
  // The command line always uses DEFAULT_POLICY, which trusts no Clerk
  // instance yet, so the pass path is asserted on the evaluator's verdict.
  assert.match(formatReport(run()), /RESULT: PASS/);
});

// ------------------------------------------------------------- Clerk keys ---
for (const profile of PROFILES) {
  blocks('inherited test key', profile, 'CLERK_TEST_KEY', (b) => {
    b.production.env[CLERK] = TEST;
  });
  blocks('direct test key override', profile, 'CLERK_TEST_KEY', (b) => {
    b[profile].env[CLERK] = TEST;
  });
  blocks('missing key', profile, 'CLERK_KEY_MISSING', (b) => {
    delete b.production.env[CLERK];
  });
  blocks('live key for a development instance', profile, 'CLERK_DEV_INSTANCE', (b) => {
    b[profile].env[CLERK] = pk('live', 'fixture-ox-1.clerk.accounts.dev');
  });
  blocks('live key for an unapproved instance', profile, 'CLERK_UNTRUSTED_INSTANCE', (b) => {
    b[profile].env[CLERK] = pk('live', 'clerk.other-app.test');
  });
  for (const [label, value] of [
    ['empty', ''],
    ['wrong prefix', `sk_live_${'A'.repeat(24)}`],
    ['no mode', LIVE.replace('pk_live_', 'pk_')],
    ['unknown mode', LIVE.replace('pk_live_', 'pk_prod_')],
    ['not base64', 'pk_live_!!!not-base64!!!'],
    ['no terminator', `pk_live_${Buffer.from(LIVE_HOST).toString('base64').replace(/=+$/, '')}`],
    ['not a hostname', pk('live', 'not a host')],
    ['bare label', pk('live', 'localhost')],
    ['padded with space', ` ${LIVE}`],
    ['trailing junk', `${LIVE}.x`],
    ['not a string', 42],
    ['null', null],
  ]) {
    blocks(`malformed key (${label})`, profile, 'CLERK_KEY_MALFORMED', (b) => {
      b[profile].env[CLERK] = value;
    });
  }
}

test('beta-external-apk: a direct test key blocks the APK only', () => {
  const result = run((b) => {
    b['beta-external-apk'].env[CLERK] = TEST;
  });
  assert.deepEqual(codes(result, 'beta-external'), []);
  assert.deepEqual(codes(result, 'beta-external-apk'), ['CLERK_TEST_KEY']);
  assert.match(result.profiles[1].findings[0].detail, /^sets /);
});

test('an inherited test key is reported as inherited', () => {
  const result = run((b) => {
    b.production.env[CLERK] = TEST;
  });
  for (const p of result.profiles) assert.match(p.findings[0].detail, /^inherits /);
});

test('a live key in the child overrides an inherited test key', () => {
  const result = run((b) => {
    b.production.env[CLERK] = TEST;
    b['beta-external'].env[CLERK] = LIVE;
  });
  assert.equal(result.ok, true); // the APK inherits the override through beta-external
});

test('the default policy trusts no Clerk instance, so any live key is blocked', () => {
  const result = run(null, { ...DEFAULT_POLICY, trustedApiBases: [API] });
  for (const profile of PROFILES) assert.deepEqual(codes(result, profile), ['CLERK_UNTRUSTED_INSTANCE']);
});

test('inspectClerkKey never returns the key', () => {
  assert.deepEqual(inspectClerkKey(LIVE), { ok: true, mode: 'live', host: LIVE_HOST });
  assert.deepEqual(inspectClerkKey(TEST).mode, 'test');
});

// ------------------------------------------- internal capabilities/overlay --
for (const profile of PROFILES) {
  for (const [key, code] of Object.entries(DEFAULT_POLICY.forbiddenEnv)) {
    for (const value of ['true', 'false', '']) {
      blocks(`${key}=${JSON.stringify(value)} set directly`, profile, code, (b) => {
        b[profile].env[key] = value;
      });
    }
  }
  blocks('internal overlay inherited from production', profile, 'INTERNAL_OVERLAY', (b) => {
    b.production.env.EXPO_PUBLIC_INTERNAL_TESTFLIGHT = 'true';
  });
  blocks('unapproved capability', profile, 'UNAPPROVED_CAPABILITY', (b) => {
    b[profile].env.EXPO_PUBLIC_CAP_DEVELOPER_TAB = 'true';
  });
  blocks('unknown public variable', profile, 'UNKNOWN_ENV', (b) => {
    b[profile].env.EXPO_PUBLIC_SOMETHING_NEW = '1';
  });
  blocks('unknown build variable', profile, 'UNKNOWN_ENV', (b) => {
    b[profile].env.SOME_TOOL_FLAG = '1';
  });
  blocks('approved capability missing', profile, 'CAPABILITY_MISSING', (b) => {
    delete b['beta-external'].env.EXPO_PUBLIC_CAP_TRAVEL;
  });
  blocks('approved capability switched off', profile, 'CAPABILITY_VALUE', (b) => {
    b[profile].env.EXPO_PUBLIC_CAP_TRAVEL = 'false';
  });
  // Beta Sprint 002: the marker that makes the binary keep each member's
  // device data under that member's own keys. Missing or altered is a block.
  blocks('member-isolation marker missing', profile, 'REQUIRED_ENV_MISSING', (b) => {
    delete b['beta-external'].env.EXPO_PUBLIC_BETA_EXTERNAL;
  });
  for (const value of ['true', '0', '']) {
    blocks(`member-isolation marker set to ${JSON.stringify(value)}`, profile, 'REQUIRED_ENV_VALUE', (b) => {
      b[profile].env.EXPO_PUBLIC_BETA_EXTERNAL = value;
    });
  }
  blocks('capability value not a string', profile, 'ENV_VALUE_MALFORMED', (b) => {
    b[profile].env.EXPO_PUBLIC_CAP_TRAVEL = true;
  });
  blocks('secret-shaped value', profile, 'SECRET_IN_CONFIG', (b) => {
    b[profile].env.PNPM_CONFIG_DANGEROUSLY_ALLOW_ALL_BUILDS = `sk_live_${'Z'.repeat(24)}`;
  });
  blocks('extends an internal profile', profile, 'UNSAFE_ANCESTOR', (b) => {
    b[profile].extends = 'internal';
  });
  blocks('extends an internal profile', profile, 'INTERNAL_OVERLAY', (b) => {
    b[profile].extends = 'internal';
  });
  blocks('does not descend from production', profile, 'MISSING_REQUIRED_ANCESTOR', (b) => {
    b.standalone = { channel: 'beta-external', env: { ...b.production.env, ...DEFAULT_POLICY.capabilities } };
    b[profile].extends = 'standalone';
  });
  blocks('development client', profile, 'DEV_CLIENT', (b) => {
    b[profile].developmentClient = true;
  });
  blocks('simulator build', profile, 'SIMULATOR_BUILD', (b) => {
    b[profile].ios = { simulator: true };
  });
  blocks('non-production EAS environment', profile, 'UNTRUSTED_EAS_ENVIRONMENT', (b) => {
    b[profile].environment = 'preview';
  });
}

// ------------------------------------------------ platform-level overrides --
// EAS lets `ios` / `android` repeat common properties, and the platform value
// wins on that platform. Each of these would otherwise slip past the checks.
const PLATFORM_OVERRIDES = [
  ['internal overlay in env', { env: { EXPO_PUBLIC_INTERNAL_TESTFLIGHT: 'true' } }],
  ['test sign-in key in env', { env: { [CLERK]: TEST } }],
  ['untrusted API in env', { env: { [BASE]: 'https://elsewhere.test/api' } }],
  ['empty env', { env: {} }],
  ['env not an object', { env: 'x' }],
  ['channel', { channel: 'internal' }],
  ['the approved channel, restated', { channel: 'beta-external' }],
  ['environment', { environment: 'preview' }],
  ['environment production', { environment: 'production' }],
  ['developmentClient', { developmentClient: true }],
  ['developmentClient false', { developmentClient: false }],
  ['distribution', { distribution: 'internal' }],
  ['autoIncrement', { autoIncrement: false }],
  ['node', { node: '18.0.0' }],
  ['legacy releaseChannel', { releaseChannel: 'internal' }],
  ['credentialsSource', { credentialsSource: 'local' }],
  ['withoutCredentials', { withoutCredentials: true }],
  ['prebuildCommand', { prebuildCommand: 'prebuild --clean' }],
  ['custom build config', { config: 'internal.yml' }],
  ['image', { image: 'latest' }],
  ['extends', { extends: 'internal' }],
];
const PLATFORM_SOURCES = [
  ['set on the profile', (b, profile) => b[profile]],
  ['inherited from production', (b) => b.production],
];
for (const profile of PROFILES) {
  for (const platform of ['ios', 'android']) {
    for (const [where, target] of PLATFORM_SOURCES) {
      for (const [label, patch] of PLATFORM_OVERRIDES) {
        blocks(`${platform} ${label}, ${where}`, profile, 'PLATFORM_OVERRIDE', (b) => {
          const p = target(b, profile);
          p[platform] = { ...(p[platform] ?? {}), ...patch };
        });
      }
      blocks(`${platform} unknown property, ${where}`, profile, 'UNKNOWN_PLATFORM_KEY', (b) => {
        const p = target(b, profile);
        p[platform] = { ...(p[platform] ?? {}), somethingNew: true };
      });
      blocks(`${platform} section not an object, ${where}`, profile, 'SECTION_MALFORMED', (b) => {
        target(b, profile)[platform] = 'apk';
      });
    }
  }
  blocks('ios property on android', profile, 'UNKNOWN_PLATFORM_KEY', (b) => {
    b[profile].android = { simulator: false };
  });
  blocks('android property on ios', profile, 'UNKNOWN_PLATFORM_KEY', (b) => {
    b[profile].ios = { buildType: 'apk' };
  });
  blocks('unapproved Android build type', profile, 'ANDROID_BUILD_TYPE', (b) => {
    b[profile].android = { buildType: 'development-build' };
  });
  for (const [label, patch] of [
    ['legacy releaseChannel', { releaseChannel: 'internal' }],
    ['credentialsSource', { credentialsSource: 'local' }],
    ['withoutCredentials', { withoutCredentials: true }],
    ['prebuildCommand', { prebuildCommand: 'prebuild --clean' }],
    ['custom build config', { config: 'internal.yml' }],
    ['unknown property', { somethingNew: 1 }],
  ]) {
    blocks(`top-level ${label}`, profile, 'UNKNOWN_PROFILE_KEY', (b) => Object.assign(b[profile], patch));
    blocks(`top-level ${label} inherited`, profile, 'UNKNOWN_PROFILE_KEY', (b) =>
      Object.assign(b.production, patch),
    );
  }
  blocks('unknown distribution', profile, 'DISTRIBUTION_MALFORMED', (b) => {
    b[profile].distribution = 'simulator';
  });
}

test('the two reported bypasses are blocked', () => {
  const overlay = run((b) => {
    b.production.ios.env = { EXPO_PUBLIC_INTERNAL_TESTFLIGHT: 'true' };
  });
  for (const profile of PROFILES) assert.deepEqual(codes(overlay, profile), ['PLATFORM_OVERRIDE']);
  const key = run((b) => {
    b['beta-external-apk'].android.env = { [CLERK]: TEST };
  });
  assert.deepEqual(codes(key, 'beta-external'), []);
  assert.deepEqual(codes(key, 'beta-external-apk'), ['PLATFORM_OVERRIDE']);
});

test('positive: the platform settings in use today stay allowed', () => {
  const result = run((b) => {
    b.production.ios = { resourceClass: 'm-medium', simulator: false };
    b.production.android = { buildType: 'app-bundle' };
    b['beta-external-apk'].android = { buildType: 'apk' };
    b['beta-external-apk'].distribution = 'internal';
    b.production.node = '22.13.0';
    b.production.autoIncrement = true;
    b['beta-external'].environment = 'production';
    b['beta-external'].developmentClient = false;
  });
  assert.equal(result.ok, true, JSON.stringify(result.findings));
});

for (const prefix of DEFAULT_POLICY.forbiddenAncestorPrefixes) {
  blocks(`ancestor named ${prefix}-x between it and production`, 'beta-external', 'UNSAFE_ANCESTOR', (b) => {
    b[`${prefix}-x`] = { extends: 'production' };
    b['beta-external'].extends = `${prefix}-x`;
  });
}

// ------------------------------------------------------ channel and server --
for (const profile of PROFILES) {
  for (const channel of ['production', 'internal', 'beta-staging-20261125', 'Beta-External', 'beta-external ']) {
    const code = channel.trim() === channel ? 'WRONG_CHANNEL' : 'CHANNEL_MALFORMED';
    blocks(`direct channel override ${JSON.stringify(channel)}`, profile, code, (b) => {
      b[profile].channel = channel;
    });
  }
  blocks('channel not a string', profile, 'CHANNEL_MALFORMED', (b) => {
    b[profile].channel = 7;
  });
  blocks('empty channel', profile, 'CHANNEL_MALFORMED', (b) => {
    b[profile].channel = '';
  });
  for (const api of [
    'https://aforce-command-candidate-staging.up.railway.app/api',
    'http://api.aforce-fixture.test/api',
    'https://api.aforce-fixture.test/api/',
    'https://api.aforce-fixture.test',
    'https://api.aforce-fixture.test.evil.test/api',
    'https://user@api.aforce-fixture.test/api',
  ]) {
    blocks(`direct API override ${api}`, profile, 'UNTRUSTED_API', (b) => {
      b[profile].env[BASE] = api;
    });
  }
  blocks('untrusted API inherited', profile, 'UNTRUSTED_API', (b) => {
    b.production.env[BASE] = 'https://elsewhere.test/api';
  });
  blocks('API missing', profile, 'API_MISSING', (b) => {
    delete b.production.env[BASE];
  });
  blocks('API empty', profile, 'API_MALFORMED', (b) => {
    b[profile].env[BASE] = '';
  });
}

test('beta-external: no channel anywhere in the chain -> CHANNEL_MISSING for both', () => {
  const result = run((b) => {
    delete b.production.channel;
    delete b['beta-external'].channel;
  });
  for (const profile of PROFILES) assert.ok(codes(result, profile).includes('CHANNEL_MISSING'));
});

test('falling back to the inherited production channel is the wrong channel', () => {
  const result = run((b) => {
    delete b['beta-external'].channel;
  });
  for (const profile of PROFILES) assert.deepEqual(codes(result, profile), ['WRONG_CHANNEL']);
});

// --------------------------------------------- missing values and cycles ----
test('missing profiles are blocked individually', () => {
  const result = run((b) => {
    delete b['beta-external-apk'];
  });
  assert.deepEqual(codes(result, 'beta-external'), []);
  assert.deepEqual(codes(result, 'beta-external-apk'), ['PROFILE_MISSING']);
  assert.equal(result.ok, false);
});

blocks('self cycle', 'beta-external', 'EXTENDS_CYCLE', (b) => {
  b['beta-external'].extends = 'beta-external';
});
blocks('two-profile cycle', 'beta-external-apk', 'EXTENDS_CYCLE', (b) => {
  b['beta-external'].extends = 'beta-external-apk';
});
blocks('cycle above the profile', 'beta-external-apk', 'EXTENDS_CYCLE', (b) => {
  b.production.extends = 'beta-external';
});
blocks('missing parent', 'beta-external', 'EXTENDS_MISSING_PARENT', (b) => {
  b['beta-external'].extends = 'gone';
});
blocks('parent missing higher up', 'beta-external-apk', 'EXTENDS_MISSING_PARENT', (b) => {
  delete b.production;
});
blocks('inherited name that only exists on the prototype', 'beta-external', 'EXTENDS_MISSING_PARENT', (b) => {
  b['beta-external'].extends = 'constructor';
});
for (const value of ['', ' production', 7, null, ['production'], {}]) {
  blocks(`extends ${JSON.stringify(value)}`, 'beta-external', 'EXTENDS_MALFORMED', (b) => {
    b['beta-external'].extends = value;
  });
}
blocks('profile is not an object', 'beta-external', 'PROFILE_MALFORMED', (b) => {
  b['beta-external'] = 'production';
});
blocks('parent is an array', 'beta-external', 'PROFILE_MALFORMED', (b) => {
  b.production = [];
});
blocks('env is not an object', 'beta-external', 'SECTION_MALFORMED', (b) => {
  b['beta-external'].env = 'EXPO_PUBLIC_CAP_TRAVEL=true';
});
blocks('parent env is null', 'beta-external-apk', 'SECTION_MALFORMED', (b) => {
  b.production.env = null;
});

test('an over-long extends chain is blocked', () => {
  const result = run((b) => {
    let parent = 'production';
    for (let i = 0; i < 20; i += 1) {
      b[`hop-${i}`] = { extends: parent };
      parent = `hop-${i}`;
    }
    b['beta-external'].extends = parent;
  });
  assert.deepEqual(codes(result, 'beta-external'), ['EXTENDS_TOO_DEEP']);
});

test('resolveChain returns child first', () => {
  assert.deepEqual(resolveChain(good().build, 'beta-external-apk'), {
    chain: ['beta-external-apk', 'beta-external', 'production'],
  });
});

for (const eas of [null, undefined, 'x', [], {}, { build: null }, { build: [] }, { build: 'x' }]) {
  test(`malformed file ${JSON.stringify(eas)} blocks both profiles`, () => {
    const result = evaluateBetaExternalRelease(eas, POLICY);
    assert.equal(result.ok, false);
    assert.deepEqual(result.profiles.map((p) => p.findings[0].code), ['CONFIG_MALFORMED', 'CONFIG_MALFORMED']);
  });
}

test('an empty build section is two missing profiles, never a pass', () => {
  const result = evaluateBetaExternalRelease({ build: {} }, POLICY);
  assert.equal(result.ok, false);
  assert.equal(result.findings.length, 2);
});

// ------------------------------------------------------------- redaction ----
test('reports never contain a configuration value', () => {
  const planted = {
    key: pk('test', 'planted-instance.clerk.accounts.dev'),
    live: pk('live', 'clerk.planted-app.test'),
    api: 'https://planted-server.test/api?token=PLANTEDTOKEN',
    secret: `sk_live_${'P'.repeat(30)}`,
    channel: 'planted-channel',
    odd: 'PLANTED\u001b[31mNAME',
  };
  const result = run((b) => {
    b.production.env[CLERK] = planted.key;
    b['beta-external'].env[BASE] = planted.api;
    b['beta-external'].channel = planted.channel;
    b['beta-external'].env.EXPO_PUBLIC_BETA_CLERK_PUBLISHABLE_KEY = planted.secret;
    b['beta-external'].env[planted.odd] = planted.secret;
    b['beta-external-apk'].env[CLERK] = planted.live;
  });
  assert.equal(result.ok, false);
  const text = `${formatReport(result)}\n${JSON.stringify(result)}`;
  for (const needle of [
    planted.key,
    planted.live,
    'planted-instance',
    'planted-app',
    'planted-server',
    'PLANTEDTOKEN',
    planted.secret,
    planted.channel,
    'PLANTED',
    'pk_test_',
    'pk_live_',
    'sk_live_',
  ]) {
    assert.equal(text.includes(needle), false, `report leaked ${needle.slice(0, 12)}`);
  }
  assert.match(text, /\[unprintable-name\]/);
});

test('an unreadable or invalid file exits 2 without echoing its contents', () => {
  const out = [];
  const io = { out: (s) => out.push(s), err: (s) => out.push(s) };
  assert.equal(main(['--eas', '/nonexistent/eas.json'], io), 2);
  assert.equal(main(['--eas', fileURLToPath(import.meta.url)], io), 2);
  assert.equal(main(['--bogus'], io), 2);
  assert.equal(main(['--eas'], io), 2);
  assert.equal(out.join('\n').includes('pk_'), false);
});

// ----------------------------------------- the committed configuration ------
const REAL = fileURLToPath(new URL('../../artifacts/aforce-os/eas.json', import.meta.url));

test('CURRENT STATE: the committed eas.json is BLOCKED for both external profiles', () => {
  const raw = readFileSync(REAL, 'utf8');
  const result = evaluateBetaExternalRelease(JSON.parse(raw));
  assert.equal(result.ok, false);
  // Blocked for exactly one reason each: the test sign-in key inherited from
  // `production`. When this assertion fails, the configuration has changed —
  // read docs/release/BETA-EXTERNAL-PREFLIGHT.md ("Transition") before
  // touching this test.
  assert.deepEqual(codes(result, 'beta-external'), ['CLERK_TEST_KEY']);
  assert.deepEqual(codes(result, 'beta-external-apk'), ['CLERK_TEST_KEY']);
  for (const p of result.profiles) assert.match(p.findings[0].detail, /^inherits /);
});

test('CURRENT STATE: the command line exits 1 and redacts the committed values', () => {
  const lines = [];
  const io = { out: (s) => lines.push(s), err: (s) => lines.push(s) };
  assert.equal(main([], io), 1);
  assert.equal(main(['--json'], io), 1);
  const text = lines.join('\n');
  assert.match(text, /beta-external: BLOCKED/);
  assert.match(text, /beta-external-apk: BLOCKED/);
  assert.match(text, /RESULT: BLOCKED/);
  const env = JSON.parse(readFileSync(REAL, 'utf8')).build.production.env;
  assert.equal(text.includes(env[CLERK]), false);
  assert.equal(/pk_(test|live)_/.test(text), false);
  assert.equal(text.includes('railway.app'), false);
  assert.equal(JSON.parse(lines[1]).ok, false);
});
