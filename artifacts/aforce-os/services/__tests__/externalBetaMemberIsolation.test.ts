/**
 * EXTERNAL BETA MEMBER ISOLATION (Beta Sprint 002).
 *
 * WHAT THIS CHANGE DOES. A build whose EAS profile carries the external-beta
 * marker (`EXPO_PUBLIC_BETA_EXTERNAL=1`, on `beta-external` and inherited by
 * `beta-external-apk`) keeps each member's device data under that member's own
 * keys from the first storage call of the launch. It does not wait for the
 * feature flag, which stays `false` by default, and the flag cannot lower it.
 *
 * WHAT IT DELIBERATELY DOES NOT DO. It does not decide who the bytes already
 * under the bare (pre-isolation) keys belong to. They are marked as present
 * and left exactly where they are: not assigned, not copied, not deleted.
 *
 * WHAT IS UNCHANGED. Every build without the marker — production, internal,
 * preview, staging — resolves keys exactly as before.
 *
 * Behavioural: the real state machine and the real storage facade over an
 * in-memory backing store, booted with the environment the committed
 * `beta-external` profile resolves to. Synthetic member ids and values only;
 * no network, no device, no build.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { mem, gate } = vi.hoisted(() => ({
  mem: new Map<string, string>(),
  gate: { read: null as Promise<void> | null },
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      if (gate.read) await gate.read;
      return mem.has(k) ? (mem.get(k) as string) : null;
    },
    setItem: async (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: async (k: string) => {
      mem.delete(k);
    },
  },
}));

vi.mock('../secureStorage', () => ({
  secureKV: {
    getItem: async (k: string) => (mem.has(`sec:${k}`) ? (mem.get(`sec:${k}`) as string) : null),
    setItem: async (k: string, v: string) => {
      mem.set(`sec:${k}`, v);
    },
    removeItem: async (k: string) => {
      mem.delete(`sec:${k}`);
    },
  },
}));

// ── the committed build profiles ──────────────────────────────────────

type Profile = { extends?: string; env?: Record<string, string> };
const eas = JSON.parse(readFileSync(resolve(__dirname, '../../eas.json'), 'utf8')) as {
  build: Record<string, Profile>;
};

/** The environment a profile resolves to: `extends` walked, `env` merged by key. */
function profileEnv(name: string): Record<string, string> {
  const profile = eas.build[name];
  if (!profile) throw new Error(`no build profile named ${name}`);
  return { ...(profile.extends ? profileEnv(profile.extends) : {}), ...(profile.env ?? {}) };
}

const MARKER = 'EXPO_PUBLIC_BETA_EXTERNAL';
const EXTERNAL_BETA_PROFILES = ['beta-external', 'beta-external-apk'] as const;

// ── fixtures ──────────────────────────────────────────────────────────

const A = { status: 'AUTHENTICATED', userId: 'user_A' } as const;
const B = { status: 'AUTHENTICATED', userId: 'user_B' } as const;
const SIGNED_OUT = { status: 'ANONYMOUS' } as const;

/** The four keys named in the sprint brief, as they sit on a pre-isolation handset. */
const LEGACY: Record<string, string> = {
  '@aforce/moments': 'LEGACY-MOMENTS',
  '@aforce/calendarPrefs': 'LEGACY-CALENDAR',
  '@aforce/analytics-consent': 'LEGACY-CONSENT',
  'aforce.subscription': 'LEGACY-SUBSCRIPTION',
};
const KEYS = Object.keys(LEGACY);
const QUARANTINE = 'aforce.namespaceMigration.quarantined';

function seedLegacy() {
  for (const [k, v] of Object.entries(LEGACY)) mem.set(k, v);
}
function legacyIntact() {
  for (const [k, v] of Object.entries(LEGACY)) expect(mem.get(k), `${k} is byte-identical`).toBe(v);
}

/**
 * A cold launch of a binary built from `profile`: its public variables are in
 * the environment and every module is loaded fresh. Storage (`mem`) survives,
 * as it does on a handset. Deliberately does NOT call the test reset, so what
 * is observed is the module's real state at boot.
 */
async function launch(profile: string, env: Record<string, string> = profileEnv(profile)) {
  vi.unstubAllEnvs();
  vi.stubEnv(MARKER, undefined as unknown as string);
  for (const [k, v] of Object.entries(env)) {
    if (k.startsWith('EXPO_PUBLIC_')) vi.stubEnv(k, v);
  }
  vi.resetModules();
  const userScope = await import('../userScope');
  const { scopedStorage, scopedSecureKV } = await import('../scopedStorage');
  return { userScope, scopedStorage, scopedSecureKV };
}

/** Sign in and let the bounded legacy check finish. */
async function signIn(
  userScope: Awaited<ReturnType<typeof launch>>['userScope'],
  who: typeof A | typeof B,
) {
  userScope.resolveScope(who);
  await userScope.migrationSettled();
}

beforeEach(() => {
  mem.clear();
  gate.read = null;
});
afterEach(() => {
  vi.unstubAllEnvs();
});

// ── which builds are affected ─────────────────────────────────────────

describe('the marker is on the external beta profiles and nowhere else', () => {
  it.each(EXTERNAL_BETA_PROFILES)('%s resolves the marker', (name) => {
    expect(profileEnv(name)[MARKER]).toBe('1');
  });

  it('uses a static Expo public environment read for bundle substitution', () => {
    const source = readFileSync(resolve(__dirname, '../userScope.ts'), 'utf8');
    expect(source).toMatch(/return\s+process\.env\.EXPO_PUBLIC_BETA_EXTERNAL\s*===\s*['"]1['"]/);
  });

  it('every other profile resolves no marker', () => {
    const others = Object.keys(eas.build).filter(
      (n) => !(EXTERNAL_BETA_PROFILES as readonly string[]).includes(n),
    );
    expect(others).toContain('production');
    for (const name of others) expect(profileEnv(name)[MARKER], name).toBeUndefined();
  });

  it('is set in exactly one place, so it cannot drift between the two', () => {
    const setters = Object.entries(eas.build)
      .filter(([, p]) => p.env && MARKER in p.env)
      .map(([n]) => n);
    expect(setters).toEqual(['beta-external']);
  });

  it('the default flag is still off', async () => {
    const { DEFAULT_FLAGS } = await import('../../featureFlags/flags');
    expect(DEFAULT_FLAGS.per_user_storage_isolation_enabled).toBe(false);
  });
});

describe('a build without the marker is unchanged', () => {
  it('production: isolation is off at boot and keys are the bare keys, as before', async () => {
    seedLegacy();
    const { userScope, scopedStorage } = await launch('production');
    expect(userScope.memberIsolationEnforcedByBuild()).toBe(false);
    expect(userScope.isScopeIsolationEnabled()).toBe(false);
    expect(userScope.resolveNamespace()).toEqual({ kind: 'legacy-global' });
    await signIn(userScope, A);
    for (const k of KEYS) expect(await scopedStorage.getItem(k)).toBe(LEGACY[k]);
    await scopedStorage.setItem('@aforce/moments', 'NEW');
    expect(mem.get('@aforce/moments')).toBe('NEW');
    expect([...mem.keys()].filter((k) => k.includes('user_A') || k === QUARANTINE)).toEqual([]);
  });

  it('production: the flag still turns isolation on and off', async () => {
    const { userScope } = await launch('production');
    userScope.setScopeIsolationEnabled(true);
    expect(userScope.isScopeIsolationEnabled()).toBe(true);
    userScope.setScopeIsolationEnabled(false);
    expect(userScope.isScopeIsolationEnabled()).toBe(false);
  });

  it.each(['true', '0', '', 'yes', ' 1'])('a marker value of %j is not the marker', async (value) => {
    const { userScope } = await launch('production', { [MARKER]: value });
    expect(userScope.memberIsolationEnforcedByBuild()).toBe(false);
    expect(userScope.isScopeIsolationEnabled()).toBe(false);
  });
});

// ── enforcement at boot ───────────────────────────────────────────────

describe.each(EXTERNAL_BETA_PROFILES)('%s: isolation is enforced from boot', (profile) => {
  it('is on at module load, before the flag is read and before Clerk answers', async () => {
    const { userScope } = await launch(profile);
    expect(userScope.memberIsolationEnforcedByBuild()).toBe(true);
    expect(userScope.isScopeIsolationEnabled()).toBe(true);
    expect(userScope.getScopeState()).toEqual({ status: 'UNRESOLVED' });
    expect(userScope.resolveNamespace(), 'never the bare key').toEqual({ kind: 'pending' });
    // MUTATION: initialise `isolationEnabled` to false → `legacy-global` here.
  });

  it('the flag reporting its default (false) cannot turn it off', async () => {
    const { userScope } = await launch(profile);
    const resets = { n: 0 };
    userScope.subscribeUserScope(() => (resets.n += 1));
    await signIn(userScope, A);
    const generation = userScope.getUserScopeGeneration();
    const resetsAfterSignIn = resets.n;

    userScope.setScopeIsolationEnabled(false); // what ClerkAuthBridge does on mount
    expect(userScope.isScopeIsolationEnabled()).toBe(true);
    expect(userScope.resolveNamespace()).toEqual({ kind: 'member', suffix: 'user_A' });
    expect(userScope.getUserScopeGeneration(), 'no boundary was crossed').toBe(generation);
    expect(resets.n).toBe(resetsAfterSignIn);

    userScope.setScopeIsolationEnabled(true);
    userScope.setScopeIsolationEnabled(false);
    expect(userScope.isScopeIsolationEnabled()).toBe(true);
    // MUTATION: drop `|| enforcedByBuild` → isolation switches off here.
  });

  it('the test reset keeps the enforcement, so no suite can accidentally undo it', async () => {
    const { userScope } = await launch(profile);
    userScope.__resetUserScopeForTests();
    expect(userScope.isScopeIsolationEnabled()).toBe(true);
  });

  it.each(KEYS)('a read of %s issued before Clerk answers waits, then reads the member’s own key', async (key) => {
    seedLegacy();
    const { userScope, scopedStorage } = await launch(profile);
    userScope.beginScopeResolution();

    const early = scopedStorage.getItem(key); // nobody is known yet
    await signIn(userScope, A);

    expect(await early, 'the legacy bytes are not served to the member').toBeNull();
    legacyIntact();
  });

  it('if identity never resolves, reads and writes fail; nothing falls back to a bare key', async () => {
    seedLegacy();
    const { userScope, scopedStorage } = await launch(profile);
    userScope.__setScopeWatchdogMsForTests(5);
    userScope.beginScopeResolution();
    const before = JSON.stringify([...mem.entries()].sort());

    for (const key of KEYS) {
      await expect(scopedStorage.getItem(key)).rejects.toBeInstanceOf(userScope.ScopeUnavailableError);
      await expect(scopedStorage.setItem(key, 'X')).rejects.toBeInstanceOf(userScope.ScopeUnavailableError);
    }
    expect(JSON.stringify([...mem.entries()].sort()), 'storage is untouched').toBe(before);
  });

  it('signed out: reads are empty and writes are dropped', async () => {
    seedLegacy();
    const { userScope, scopedStorage } = await launch(profile);
    userScope.resolveScope(SIGNED_OUT);
    const before = JSON.stringify([...mem.entries()].sort());
    for (const key of KEYS) {
      expect(await scopedStorage.getItem(key)).toBeNull();
      await scopedStorage.setItem(key, 'ANON');
      await scopedStorage.removeItem(key);
    }
    expect(JSON.stringify([...mem.entries()].sort())).toBe(before);
  });
});

// ── legacy bytes are quarantined, not claimed ─────────────────────────

describe('beta-external: bare legacy bytes are quarantined in place', () => {
  it.each(KEYS)('%s: not readable, not assigned, not copied, not deleted', async (key) => {
    mem.set(key, LEGACY[key] as string);
    const { userScope, scopedStorage } = await launch('beta-external');
    await signIn(userScope, A);

    expect(await scopedStorage.getItem(key)).toBeNull();
    expect(mem.get(key), 'the bare bytes are exactly as they were').toBe(LEGACY[key]);
    expect(mem.has(`${key}:user_A`), 'no copy under the member').toBe(false);
    expect(mem.get(QUARANTINE), 'presence is recorded').toBe('1');
    expect([...mem.keys()].sort(), 'the marker is the only new key').toEqual([QUARANTINE, key].sort());
    expect(
      [...mem.entries()].filter(([k, v]) => k !== key && /user_A/.test(k + v)),
      'nothing on disk names the member',
    ).toEqual([]);
    // MUTATION: copy the bare value to `${key}:user_A` on first sign-in → the
    // read returns the legacy bytes and a `:user_A` key appears.
  });

  it('a member’s own write, overwrite and delete never touch the bare bytes', async () => {
    seedLegacy();
    const { userScope, scopedStorage } = await launch('beta-external');
    await signIn(userScope, A);

    for (const key of KEYS) {
      await scopedStorage.setItem(key, `A:${key}`);
      expect(await scopedStorage.getItem(key)).toBe(`A:${key}`);
      expect(mem.get(`${key}:user_A`)).toBe(`A:${key}`);
    }
    legacyIntact();
    for (const key of KEYS) {
      await scopedStorage.removeItem(key);
      expect(await scopedStorage.getItem(key), 'deleting does not reveal the legacy bytes').toBeNull();
    }
    legacyIntact();
  });

  it('a handset with no legacy bytes gets no quarantine marker', async () => {
    const { userScope, scopedStorage } = await launch('beta-external');
    await signIn(userScope, A);
    expect(await scopedStorage.getItem('@aforce/moments')).toBeNull();
    expect([...mem.keys()]).toEqual([]);
  });

  it('the secure store is scoped too and never reads through its bare key', async () => {
    mem.set('sec:aforce.profile', 'LEGACY-PROFILE');
    const { userScope, scopedSecureKV } = await launch('beta-external');
    await signIn(userScope, A);
    expect(await scopedSecureKV.getItem('aforce.profile')).toBeNull();
    await scopedSecureKV.setItem('aforce.profile', 'A-PROFILE');
    expect(mem.get('sec:aforce.profile.user_A')).toBe('A-PROFILE');
    expect(mem.get('sec:aforce.profile')).toBe('LEGACY-PROFILE');
    userScope.resolveScope(B);
    await userScope.migrationSettled();
    expect(await scopedSecureKV.getItem('aforce.profile')).toBeNull();
  });
});

// ── A → B on one handset ──────────────────────────────────────────────

describe('beta-external: A then B on one handset', () => {
  it('A → restart → B → restart → A → restart → B: each sees only their own data', async () => {
    seedLegacy();

    // Launch 1 — A saves.
    let app = await launch('beta-external');
    await signIn(app.userScope, A);
    for (const key of KEYS) await app.scopedStorage.setItem(key, `A:${key}`);

    // Launch 2 — the app was closed; B is the one signed in when it reopens.
    app = await launch('beta-external');
    expect(app.userScope.resolveNamespace(), 'nothing is known yet').toEqual({ kind: 'pending' });
    const early = KEYS.map((key) => app.scopedStorage.getItem(key)); // before Clerk answers
    await signIn(app.userScope, B);
    for (const value of await Promise.all(early)) expect(value, 'B gets none of A’s data').toBeNull();
    for (const key of KEYS) {
      expect(await app.scopedStorage.getItem(key)).toBeNull();
      await app.scopedStorage.setItem(key, `B:${key}`);
    }

    // Launch 3 — A again.
    app = await launch('beta-external');
    await signIn(app.userScope, A);
    for (const key of KEYS) expect(await app.scopedStorage.getItem(key)).toBe(`A:${key}`);

    // Launch 4 — B again.
    app = await launch('beta-external');
    await signIn(app.userScope, B);
    for (const key of KEYS) expect(await app.scopedStorage.getItem(key)).toBe(`B:${key}`);

    legacyIntact();
    expect([...mem.keys()].sort()).toEqual(
      [QUARANTINE, ...KEYS, ...KEYS.map((k) => `${k}:user_A`), ...KEYS.map((k) => `${k}:user_B`)].sort(),
    );
    // MUTATION: resolve keys to the bare key in this build → launch 2 reads
    // `A:…` (or the legacy bytes) for B.
  });

  it('A → sign out → B without a restart', async () => {
    seedLegacy();
    const { userScope, scopedStorage } = await launch('beta-external');
    const resets = { n: 0 };
    userScope.subscribeUserScope(() => (resets.n += 1));

    await signIn(userScope, A);
    for (const key of KEYS) await scopedStorage.setItem(key, `A:${key}`);

    userScope.resolveScope(SIGNED_OUT);
    for (const key of KEYS) expect(await scopedStorage.getItem(key), 'signed out').toBeNull();

    await signIn(userScope, B);
    for (const key of KEYS) expect(await scopedStorage.getItem(key), 'B').toBeNull();
    await scopedStorage.setItem('@aforce/moments', 'B-MOMENTS');

    expect(resets.n, 'stores were told to drop memory at sign-in, sign-out and sign-in').toBe(3);
    expect(mem.get('@aforce/moments:user_A')).toBe('A:@aforce/moments');
    expect(mem.get('@aforce/moments:user_B')).toBe('B-MOMENTS');
    legacyIntact();
  });

  it('A → B directly: a read A started is refused rather than handed to B', async () => {
    const { userScope, scopedStorage } = await launch('beta-external');
    await signIn(userScope, A);
    await scopedStorage.setItem('@aforce/moments', 'A-MOMENTS');

    let release!: () => void;
    gate.read = new Promise<void>((r) => (release = r));
    const inFlight = scopedStorage.getItem('@aforce/moments');
    const refused = expect(inFlight).rejects.toBeInstanceOf(userScope.ScopeChangedError);
    await Promise.resolve(); // the read reaches native storage
    await Promise.resolve();

    userScope.resolveScope(B); // the account changes while the read is in flight
    gate.read = null;
    release();
    await refused;
    await userScope.migrationSettled();
    expect(await scopedStorage.getItem('@aforce/moments')).toBeNull();
  });

  /**
   * REGRESSION (found by this sprint). The facade used to bind the key when a
   * read was issued but capture the scope one microtask later, after
   * `await resolveKey`. An account change in the SAME synchronous block that
   * issued the read left the key bound to A and the capture taken under B, so
   * the stale-read check compared B with B and returned A's value. The key
   * and the capture are now taken in one synchronous step.
   */
  it('A → B in the same tick as a read: the read is refused, not answered with A’s value', async () => {
    const { userScope, scopedStorage } = await launch('beta-external');
    await signIn(userScope, A);
    await scopedStorage.setItem('@aforce/moments', 'A-MOMENTS');

    const sameTick = scopedStorage.getItem('@aforce/moments');
    userScope.resolveScope(B); // no await between the read and the change

    await expect(sameTick).rejects.toBeInstanceOf(userScope.ScopeChangedError);
    await userScope.migrationSettled();
    expect(await scopedStorage.getItem('@aforce/moments'), 'B has nothing').toBeNull();
    expect(mem.get('@aforce/moments:user_A'), 'A’s data is untouched').toBe('A-MOMENTS');
    // MUTATION: capture the scope after `await` in `scopedStorage.getItem` →
    // the read resolves 'A-MOMENTS'.
  });

  it('same-tick sign-out: the read is refused', async () => {
    const { userScope, scopedStorage } = await launch('beta-external');
    await signIn(userScope, A);
    await scopedStorage.setItem('aforce.subscription', 'A-SUB');
    const sameTick = scopedStorage.getItem('aforce.subscription');
    userScope.resolveScope(SIGNED_OUT);
    await expect(sameTick).rejects.toBeInstanceOf(userScope.ScopeChangedError);
  });

  it('same-tick change on the secure store: the read is refused', async () => {
    const { userScope, scopedSecureKV } = await launch('beta-external');
    await signIn(userScope, A);
    await scopedSecureKV.setItem('aforce.profile', 'A-PROFILE');
    const sameTick = scopedSecureKV.getItem('aforce.profile');
    userScope.resolveScope(B);
    await expect(sameTick).rejects.toBeInstanceOf(userScope.ScopeChangedError);
  });

  it('the fix does not refuse an honest read: issued before Clerk answers, served once A is known', async () => {
    const { userScope, scopedStorage } = await launch('beta-external');
    await signIn(userScope, A);
    await scopedStorage.setItem('@aforce/moments', 'A-MOMENTS');

    const app = await launch('beta-external'); // restart; identity unknown again
    const early = app.scopedStorage.getItem('@aforce/moments');
    await signIn(app.userScope, A);
    expect(await early).toBe('A-MOMENTS');
  });

  it('a build without the marker: a read issued in the same tick a member leaves is refused too', async () => {
    mem.set('@aforce/moments', 'SHARED');
    const { userScope, scopedStorage } = await launch('production');
    await signIn(userScope, A);
    expect(await scopedStorage.getItem('@aforce/moments'), 'unchanged flag-off behaviour').toBe('SHARED');

    const sameTick = scopedStorage.getItem('@aforce/moments');
    userScope.resolveScope(B); // a departure is a boundary even with the flag off
    await expect(sameTick).rejects.toBeInstanceOf(userScope.ScopeChangedError);
    expect(mem.get('@aforce/moments')).toBe('SHARED');
  });
});
