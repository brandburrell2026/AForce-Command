/**
 * BETA SPRINT 004 FOLLOW-UP (G5) — Travel flight-change alerts across
 * sign-out, a change of member, a restart, lost connection and a registration
 * that finishes late.
 *
 * Synthetic and offline. The operating system, secure storage and the server
 * are stand-in objects, `fetch` is replaced, and no request leaves the
 * process. Members, tokens and ids are made up. `userScope`,
 * `userScopeCleanup`, `alertBinding` and `alertBindingRuntime` are the real
 * modules.
 */
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { travelAlertBindingInput } from '@workspace/api-zod';
import type { ScopeState } from '../userScope';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');

const h = vi.hoisted(() => ({
  mem: new Map<string, string>(),
  secure: new Map<string, string>(),
  secureOps: [] as string[],
  os: {
    /** Is the phone registered with the push service? */
    registered: false,
    /** The notification module's "register again at launch" setting. */
    autoRegister: false,
    calls: [] as string[],
    delivered: [] as Array<{ id: string; kind?: string }>,
  },
  appState: [] as Array<(state: string) => void>,
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => (h.mem.has(k) ? (h.mem.get(k) as string) : null),
    setItem: async (k: string, v: string) => void h.mem.set(k, v),
    removeItem: async (k: string) => void h.mem.delete(k),
  },
}));
vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only',
  getItemAsync: async (k: string) => {
    h.secureOps.push(`get ${k}`);
    return h.secure.has(k) ? (h.secure.get(k) as string) : null;
  },
  setItemAsync: async (k: string, v: string) => {
    h.secureOps.push(`set ${k}`);
    h.secure.set(k, v);
  },
  deleteItemAsync: async (k: string) => {
    h.secureOps.push(`delete ${k}`);
    h.secure.delete(k);
  },
}));
vi.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  AppState: {
    currentState: 'active',
    addEventListener: (_: string, fn: (state: string) => void) => {
      h.appState.push(fn);
      return { remove() {} };
    },
  },
}));
vi.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_: string, value: string) =>
    (await import('node:crypto')).createHash('sha256').update(value).digest('hex'),
}));
vi.mock('expo-notifications', () => ({
  setAutoServerRegistrationEnabledAsync: async (on: boolean) => {
    h.os.calls.push(`auto-register ${on}`);
    h.os.autoRegister = on;
  },
  unregisterForNotificationsAsync: async () => {
    h.os.calls.push('unregister');
    h.os.registered = false;
  },
  getAllScheduledNotificationsAsync: async () => [],
  cancelScheduledNotificationAsync: async () => {},
  getPresentedNotificationsAsync: async () =>
    h.os.delivered.map((n) => ({ request: { identifier: n.id, content: { data: n.kind ? { kind: n.kind } : {} } } })),
  dismissNotificationAsync: async (id: string) => {
    h.os.delivered = h.os.delivered.filter((n) => n.id !== id);
  },
}));
vi.mock('@/lib/apiBase', () => ({ API_BASE: 'https://api.synthetic.invalid/api' }));

const A: ScopeState = { status: 'AUTHENTICATED', userId: 'user_A' };
const B: ScopeState = { status: 'AUTHENTICATED', userId: 'user_B' };
const SIGNED_OUT: ScopeState = { status: 'ANONYMOUS' };
const UNKNOWN: ScopeState = { status: 'UNVERIFIABLE', reason: 'watchdog' };
const DEVICE = 'device-synthetic-1';
const TOKEN = 'ExpoPushToken[synthetic-phone-1]';
const BINDING_KEY = 'aforce.travel.alertBinding.v1';
const MINUTE = 60_000;

/** The server: one registration per token. It outlives an app "restart". */
const server = {
  online: true,
  held: new Map<string, { member: string; on: boolean }>(),
  requests: [] as Array<{ url: string; init: RequestInit }>,
  register(member: string, token = TOKEN) {
    this.held.set(sha(token), { member, on: true });
  },
  sendingTo(member: string) {
    return [...this.held.values()].some((r) => r.member === member && r.on);
  },
};
let clock = 0;

/** A cold start: every module is new, the phone and the server are not. */
async function launch(build: 'external-beta' | 'store') {
  vi.resetModules();
  h.appState.length = 0;
  if (build === 'external-beta') process.env.EXPO_PUBLIC_BETA_EXTERNAL = '1';
  else delete process.env.EXPO_PUBLIC_BETA_EXTERNAL;
  const userScope = await import('../userScope');
  const cleanup = await import('../userScopeCleanup');
  userScope.__resetUserScopeForTests();
  cleanup.__resetUserScopeCleanupForTests();
  // Only the steps this suite is not about are stood in for. The notification
  // sweep and the Travel alert release are the real ones.
  cleanup.__setDeviceCleanupDepsForTests({
    secureStore: async () => ({ deleteItemAsync: async () => {} }),
    endLiveActivity: async () => 0,
    clearHealthDiagnostics: async () => {},
  });
  cleanup.wireUserScopeCleanup();
  const runtime = await import('../travel/alertBindingRuntime');
  const settle = async () => {
    await userScope.scopeCleanupSettled();
    await cleanup.memberCleanupSettled();
  };
  const answer = async (s: ScopeState) => {
    userScope.resolveScope(s);
    await settle();
  };
  /** The member taps "enable flight-change alerts" and it completes. */
  const memberEnablesAlerts = async (member: string) => {
    await runtime.enableTravelAlerts(
      member,
      async () => {
        h.os.registered = true;
        h.os.autoRegister = true; // what fetching a push token does
        return { deviceId: DEVICE, token: TOKEN, enabled: true, consent: true as const };
      },
      async () => server.register(member),
    );
    clock += 10 * MINUTE; // well past the registration settle window
  };
  return { userScope, cleanup, runtime, answer, settle, memberEnablesAlerts };
}

const releases = () => server.requests.filter((r) => r.url.endsWith('/travel/intelligence/device/release'));
type Recorded = { binding: string; releasing: boolean; settled?: boolean };
const recorded = () =>
  h.secure.has(BINDING_KEY) ? (JSON.parse(h.secure.get(BINDING_KEY) as string).bindings as Recorded[]) : [];
/** Registrations still active or owed a release. A settled one is owed nothing. */
const queued = () => recorded().filter((b) => !b.settled);

beforeEach(() => {
  h.mem.clear();
  h.secure.clear();
  h.secureOps.length = 0;
  h.os.registered = false;
  h.os.autoRegister = false;
  h.os.calls.length = 0;
  h.os.delivered = [];
  server.online = true;
  server.held.clear();
  server.requests.length = 0;
  clock = 1_700_000_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => clock);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      server.requests.push({ url, init });
      if (!server.online) throw new TypeError('Network request failed');
      const body = JSON.parse(String(init.body)) as { deviceId: string; proof: string; binding: string };
      const held = server.held.get(body.proof);
      if (held && sha(travelAlertBindingInput(held.member, body.deviceId)) === body.binding) held.on = false;
      return new Response(JSON.stringify({ released: true }), { status: 200 });
    }),
  );
});
afterEach(() => {
  delete process.env.EXPO_PUBLIC_BETA_EXTERNAL;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a member leaves a phone on which they enabled flight-change alerts', () => {
  it('sign-out: the phone stops receiving, the server stops sending, and the request names no member', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    await app.memberEnablesAlerts('user_A');
    expect(server.sendingTo('user_A')).toBe(true);
    h.os.calls.length = 0; // the first launch of a build sweeps once (gap G8)

    await app.answer(SIGNED_OUT);

    expect(h.os.registered, 'the phone is off remote notifications').toBe(false);
    expect(h.os.autoRegister, 'and will not register itself again at the next launch').toBe(false);
    expect(h.os.calls, 'in that order').toEqual(['auto-register false', 'unregister']);
    expect(server.sendingTo('user_A')).toBe(false);
    expect(queued()).toEqual([]);

    const [request] = releases();
    expect(releases()).toHaveLength(1);
    const headers = request.init.headers as Record<string, string>;
    expect(Object.keys(headers), 'no session is sent: there is none').toEqual(['Content-Type']);
    const body = JSON.parse(String(request.init.body));
    expect(Object.keys(body).sort()).toEqual(['binding', 'deviceId', 'proof']);
    const wire = `${request.url} ${String(request.init.body)}`;
    for (const personal of ['user_A', sha('user_A'), TOKEN]) expect(wire).not.toContain(personal);
    // MUTATION: leave `releaseMemberTravelAlerts()` out of the pipeline → the
    // phone stays registered and the server keeps sending.
  });

  it('A is replaced by B with no sign-out in between', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    await app.memberEnablesAlerts('user_A');
    await app.answer(B);
    expect(h.os.registered).toBe(false);
    expect(server.sendingTo('user_A')).toBe(false);
  });

  it('the app is closed as A and reopened as B', async () => {
    const first = await launch('external-beta');
    await first.answer(A);
    await first.memberEnablesAlerts('user_A');

    const second = await launch('external-beta');
    await second.answer(B);

    expect(h.os.registered).toBe(false);
    expect(server.sendingTo('user_A')).toBe(false);
  });

  it('the app is closed as A and reopened signed out', async () => {
    const first = await launch('external-beta');
    await first.answer(A);
    await first.memberEnablesAlerts('user_A');

    const second = await launch('external-beta');
    await second.answer(SIGNED_OUT);
    await second.settle();

    expect(h.os.registered).toBe(false);
    expect(server.sendingTo('user_A')).toBe(false);
  });

  it('store build (flag off): a departure in this session releases too', async () => {
    const app = await launch('store');
    await app.answer(A);
    await app.memberEnablesAlerts('user_A');
    await app.answer(SIGNED_OUT);
    expect(h.os.registered).toBe(false);
    expect(server.sendingTo('user_A')).toBe(false);
  });

  it('an alert already on the Lock Screen is taken down; another app-level notification is not', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    h.os.delivered = [
      { id: 'os-generated-1', kind: 'travel.status.v2' },
      { id: 'os-generated-2', kind: 'something.else' },
      { id: 'os-generated-3' },
    ];
    await app.answer(SIGNED_OUT);
    expect(h.os.delivered.map((n) => n.id)).toEqual(['os-generated-2', 'os-generated-3']);
  });
});

describe('what must not release anything', () => {
  it('the same member reopening the app keeps their alerts', async () => {
    const first = await launch('external-beta');
    await first.answer(A);
    await first.memberEnablesAlerts('user_A');

    const second = await launch('external-beta');
    await second.answer(A);

    expect(h.os.registered).toBe(true);
    expect(server.sendingTo('user_A')).toBe(true);
    expect(releases()).toEqual([]);
  });

  it('a transport failure is not a departure', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    await app.memberEnablesAlerts('user_A');
    await app.answer(UNKNOWN);
    await app.answer(A);
    expect(h.os.registered).toBe(true);
    expect(server.sendingTo('user_A')).toBe(true);
  });

  it('store build (flag off): signing in reads and writes nothing for this', async () => {
    const app = await launch('store');
    h.secureOps.length = 0;
    await app.answer(A);
    await app.answer(A);
    expect(h.secureOps).toEqual([]);
    expect(h.os.calls).toEqual([]);
  });

  it('a member with no alerts leaves: nobody is contacted and nothing is written', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    h.secureOps.length = 0;
    await app.answer(SIGNED_OUT);
    expect(server.requests).toEqual([]);
    expect(h.secureOps.filter((op) => !op.startsWith('get '))).toEqual([]);
  });
});

describe('the phone is offline when the member leaves', () => {
  it('the phone stops receiving at once; the server is told when the connection returns', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    await app.memberEnablesAlerts('user_A');
    server.online = false;

    await app.answer(SIGNED_OUT);
    await app.answer(B); // the next person signs in, still offline

    expect(h.os.registered, 'needs no network').toBe(false);
    expect(server.sendingTo('user_A'), 'the server has not heard').toBe(true);
    expect(queued()).toMatchObject([{ releasing: true }]);

    // Closed, reopened later by B, connection back.
    const later = await launch('external-beta');
    server.online = true;
    clock += 30 * MINUTE;
    later.runtime.startTravelAlertReleaseRetry();
    await later.runtime.travelAlerts.read();

    expect(server.sendingTo('user_A')).toBe(false);
    expect(queued()).toEqual([]);
    // MUTATION: drop the queue when the send fails → the server sends A's
    // alerts for as long as A's trips last.
  });

  it('it is retried when the app comes forward, without a restart', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    await app.memberEnablesAlerts('user_A');
    app.runtime.startTravelAlertReleaseRetry();
    server.online = false;
    await app.answer(SIGNED_OUT);

    server.online = true;
    clock += 30 * MINUTE;
    for (const listener of h.appState) listener('active');
    await app.runtime.travelAlerts.read();

    expect(server.sendingTo('user_A')).toBe(false);
  });
});

describe('the member leaves while the registration is still in progress', () => {
  it('while the push token is being fetched: no registration is sent, and the phone is taken off again', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    let tokenArrives!: () => void;
    const post = vi.fn(async () => server.register('user_A'));

    const enabling = app.runtime.enableTravelAlerts(
      'user_A',
      () =>
        new Promise<{ deviceId: string; token: string }>((resolve) => {
          tokenArrives = () => {
            h.os.registered = true; // fetching a token registers the phone
            h.os.autoRegister = true;
            resolve({ deviceId: DEVICE, token: TOKEN });
          };
        }),
      post,
    );
    await app.answer(SIGNED_OUT); // the sweep runs first, finds nothing
    tokenArrives(); // …and then the token turns up

    await expect(enabling).rejects.toThrow('Account changed.');
    expect(post).not.toHaveBeenCalled();
    expect(h.os.registered, 'the late token did not leave the phone registered').toBe(false);
    expect(h.os.autoRegister).toBe(false);
    expect(queued()).toEqual([]);
    // MUTATION: check the member only before fetching the token → the
    // registration is sent for a member who has gone.
  });

  it('while the request is on its way: it is released, and released again once it can have landed', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    let requestLands!: () => void;

    const enabling = app.runtime.enableTravelAlerts(
      'user_A',
      async () => {
        h.os.registered = true;
        h.os.autoRegister = true;
        return { deviceId: DEVICE, token: TOKEN };
      },
      () =>
        new Promise<void>((resolve) => {
          requestLands = () => {
            server.register('user_A');
            resolve();
          };
        }),
    );
    await vi.waitFor(() => expect(queued()).toHaveLength(1)); // recorded before it is sent

    await app.answer(SIGNED_OUT); // the release overtakes the registration
    expect(releases()).toHaveLength(1);
    expect(queued(), 'kept: the registration may still land').toMatchObject([{ releasing: true }]);

    // The registration lands after the release. Nothing has switched it off.
    requestLands();
    expect(server.sendingTo('user_A'), 'the late registration is on').toBe(true);

    // When the request settles the app sees the member has gone, and
    // releases again straight away.
    await enabling;
    expect(h.os.registered).toBe(false);
    expect(releases()).toHaveLength(2);
    expect(server.sendingTo('user_A'), 'and now it is off').toBe(false);

    // Still inside the settle window, so it is not yet treated as final: one
    // more release is owed once nothing can still be on its way.
    expect(queued()).toMatchObject([{ releasing: true }]);
    clock += 3 * MINUTE;
    await app.runtime.retryQueuedTravelAlertReleases();
    expect(releases()).toHaveLength(3);
    expect(queued()).toEqual([]);
    // MUTATION: do not re-check the member after the request settles → only
    // the first release is sent, before the registration existed, and A's
    // alerts stay on until the settle-window retry.
  });

  it('A is replaced by B during the token fetch: B does not inherit A’s request', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    let tokenArrives!: () => void;
    const post = vi.fn(async () => {});
    const enabling = app.runtime.enableTravelAlerts(
      'user_A',
      () =>
        new Promise<{ deviceId: string; token: string }>((resolve) => {
          tokenArrives = () => resolve({ deviceId: DEVICE, token: TOKEN });
        }),
      post,
    );
    await app.answer(B);
    tokenArrives();
    await expect(enabling).rejects.toThrow();
    expect(post).not.toHaveBeenCalled();
  });

  it('a member who signed out and straight back in is asked to try again rather than registered blind', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    let tokenArrives!: () => void;
    const post = vi.fn(async () => {});
    const enabling = app.runtime.enableTravelAlerts(
      'user_A',
      () =>
        new Promise<{ deviceId: string; token: string }>((resolve) => {
          tokenArrives = () => resolve({ deviceId: DEVICE, token: TOKEN });
        }),
      post,
    );
    await app.answer(SIGNED_OUT);
    await app.answer(A);
    tokenArrives();
    await expect(enabling).rejects.toThrow();
    expect(post).not.toHaveBeenCalled();
  });

  it('nobody signed in cannot start a registration at all', async () => {
    const app = await launch('external-beta');
    await app.answer(SIGNED_OUT);
    const getRegistration = vi.fn();
    await expect(app.runtime.enableTravelAlerts('user_A', getRegistration, vi.fn())).rejects.toThrow('Sign in again.');
    expect(getRegistration).not.toHaveBeenCalled();
  });
});

describe('an alert that arrives while the app is open', () => {
  const alertFor = (member: string) => ({
    kind: 'travel.status.v2',
    v: 4,
    binding: sha(travelAlertBindingInput(member, DEVICE)),
  });

  it('is for the member signed in, or it is not shown', async () => {
    const app = await launch('external-beta');
    h.secure.set('aforce.travel.device.v2', DEVICE);
    expect(await app.runtime.isTravelAlertForMember(alertFor('user_A'), 'user_A')).toBe(true);
    expect(await app.runtime.isTravelAlertForMember(alertFor('user_A'), 'user_B')).toBe(false);
    expect(await app.runtime.isTravelAlertForMember(alertFor('user_A'), null)).toBe(false);
  });

  it('checking an alert never creates a device id on a phone that has none', async () => {
    const app = await launch('external-beta');
    expect(await app.runtime.isTravelAlertForMember(alertFor('user_A'), 'user_A')).toBe(false);
    expect(h.secure.has('aforce.travel.device.v2')).toBe(false);
  });
});

describe('Beta Sprint 005: a request to turn alerts on that arrives late', () => {
  const bindingOf = (member: string) => sha(travelAlertBindingInput(member, DEVICE));
  const registration = async () => {
    h.os.registered = true; // fetching a push token registers the phone
    h.os.autoRegister = true;
    return { deviceId: DEVICE, token: TOKEN, enabled: true, consent: true as const };
  };

  it('B’s request names A’s registration; A’s own request named nobody', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    const posted: Array<{ replaces: readonly string[] }> = [];
    await app.runtime.enableTravelAlerts('user_A', registration, async (r) => void posted.push(r));
    clock += 10 * MINUTE;
    await app.answer(B);
    await app.runtime.enableTravelAlerts('user_B', registration, async (r) => void posted.push(r));

    expect(posted[0].replaces, 'written before B existed on this phone').toEqual([]);
    expect(posted[1].replaces).toEqual([bindingOf('user_A')]);
    expect(JSON.stringify(posted)).not.toContain('user_A');
    // MUTATION: send no `replaces` → the server refuses B, who is using the phone.
  });

  it('after A’s release is acknowledged for good, A stays on record so B can still name them', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    await app.memberEnablesAlerts('user_A');
    await app.answer(SIGNED_OUT);
    expect(queued(), 'nothing is owed').toEqual([]);
    expect(recorded()).toMatchObject([{ binding: bindingOf('user_A'), settled: true }]);

    await app.answer(B);
    let named: readonly string[] = [];
    await app.runtime.enableTravelAlerts('user_B', registration, async (r) => void (named = r.replaces));
    expect(named).toEqual([bindingOf('user_A')]);
    // MUTATION: delete the record on the final acknowledgement → `named` is
    // empty and the server, still holding A's switched-off row, refuses B.
  });

  it('B cannot start while A’s request may still be on its way; the phone goes back off remote notifications', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    // A's request leaves the phone and is not answered before A is replaced.
    void app.runtime.enableTravelAlerts('user_A', registration, () => new Promise(() => {})).catch(() => undefined);
    await vi.waitFor(() => expect(recorded()).toHaveLength(1));
    clock += 30_000;
    await app.answer(B);
    h.os.calls.length = 0;

    const post = vi.fn(async () => {});
    await expect(app.runtime.enableTravelAlerts('user_B', registration, post)).rejects.toThrow('Try again in two minutes');
    expect(post, 'nothing was sent for B').not.toHaveBeenCalled();
    expect(h.os.registered, 'fetching B’s token put the phone back on; it is taken off again').toBe(false);
    expect(h.os.calls).toEqual(['auto-register false', 'unregister']);
    expect(recorded().map((b) => b.binding), 'and B is not on record').toEqual([bindingOf('user_A')]);

    clock += 2 * MINUTE;
    await app.runtime.enableTravelAlerts('user_B', registration, post);
    expect(post).toHaveBeenCalledTimes(1);
    // MUTATION: drop the wait → B registers, A's delayed request (which
    // names nobody, or names B from an earlier session) can land after it.
  });

  it('the server refuses: the phone is taken off remote notifications and the member is told', async () => {
    const app = await launch('external-beta');
    await app.answer(B);
    const { TravelAlertsRefused } = await import('../travel/alertBinding');
    h.os.calls.length = 0;

    await expect(
      app.runtime.enableTravelAlerts('user_B', registration, async () => {
        throw new TravelAlertsRefused();
      }),
    ).rejects.toThrow('could not be turned on');

    expect(h.os.registered, 'whoever holds the registration must not have alerts shown here').toBe(false);
    expect(h.os.autoRegister).toBe(false);
    expect(server.requests, 'and B’s departure release is not sent early').toEqual([]);
    // MUTATION: leave the phone registered → the holder's alerts reach the
    // Lock Screen while B is using the phone.
  });

  it('any other failure leaves the phone as it was, so a member who already has alerts keeps them', async () => {
    const app = await launch('external-beta');
    await app.answer(A);
    await app.memberEnablesAlerts('user_A');
    h.os.calls.length = 0;
    await expect(
      app.runtime.enableTravelAlerts('user_A', registration, async () => {
        throw new Error('Travel service unavailable.');
      }),
    ).rejects.toThrow('unavailable');
    expect(h.os.registered).toBe(true);
    expect(h.os.calls).toEqual([]);
  });
});
