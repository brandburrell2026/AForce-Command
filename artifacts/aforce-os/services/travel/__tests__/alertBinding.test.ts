/**
 * BETA SPRINT 004 FOLLOW-UP (G5) — Travel flight-change alerts when the member
 * on a phone changes.
 *
 * Synthetic and offline. The phone's storage, its notification registration
 * and the server are stand-in objects; no request is made, no notification is
 * registered, and every member, token and id here is made up. The rules under
 * test are the real ones in `alertBinding.ts`.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { travelAlertBindingInput } from '@workspace/api-zod';
import {
  REGISTRATION_SETTLE_MS,
  RELEASE_RETRY_MS,
  TRAVEL_ALERT_BINDING_KEY,
  TRAVEL_DEVICE_ID_KEY,
  TravelAlertsRefused,
  createTravelAlertBinding,
  travelAlertIsForMember,
} from '../alertBinding';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const TOKEN = 'ExpoPushToken[synthetic-phone-1]';
const OTHER_TOKEN = 'ExpoPushToken[synthetic-phone-1-rotated]';
const DEVICE = 'device-synthetic-1';
const MINUTE = 60_000;
const MEMBER_A = 'user_A';
const MEMBER_B = 'user_B';
const bindingOf = (member: string) => sha(travelAlertBindingInput(member, DEVICE));

/** One phone and the server it talks to. Both outlive an app "restart". */
function world() {
  const w = {
    stored: new Map<string, string>(),
    clock: 1_000_000,
    online: true,
    failRead: false,
    failWrite: false,
    failUnregister: false,
    /** Is the phone registered with the push service? */
    osRegistered: true,
    /** What the server holds, one registration per token: who for, and is it sending? */
    server: new Map<string, { binding: string; on: boolean }>(),
    sent: [] as Array<Record<string, unknown>>,
    order: [] as string[],
  };
  const deps = {
    storage: {
      getItem: async (key: string) => {
        if (w.failRead) throw new Error('secure storage unavailable');
        return w.stored.get(key) ?? null;
      },
      setItem: async (key: string, value: string) => {
        if (w.failWrite) throw new Error('secure storage unavailable');
        w.stored.set(key, value);
      },
      removeItem: async (key: string) => {
        if (w.failWrite) throw new Error('secure storage unavailable');
        w.stored.delete(key);
      },
    },
    digest: async (value: string) => sha(value),
    now: () => w.clock,
    unregisterPush: async () => {
      w.order.push('os-unregister');
      if (w.failUnregister) throw new Error('no notification module');
      w.osRegistered = false;
    },
    sendRelease: async (body: { deviceId: string; proof: string; binding: string }) => {
      w.order.push('server-release');
      w.sent.push({ ...body });
      if (!w.online) throw new TypeError('Network request failed');
      // The server switches off only the registration the release was made for.
      const held = w.server.get(body.proof);
      if (held && held.binding === body.binding) held.on = false;
      return true;
    },
  };
  /** A new app process on the same phone. */
  const open = () => createTravelAlertBinding(deps);
  /** The member's registration request reaching the server. */
  const serverRegisters = (token: string, member = MEMBER_A) =>
    w.server.set(sha(token), { binding: bindingOf(member), on: true });
  const sending = (token: string) => w.server.get(sha(token))?.on;
  const record = () => w.stored.get(TRAVEL_ALERT_BINDING_KEY) ?? null;
  const entries = () =>
    (record() ? JSON.parse(record()!).bindings : []) as Array<{ binding: string; releasing: boolean; settled?: boolean }>;
  /** Registrations still active or owed a release. A settled one is owed nothing. */
  const owed = () => entries().filter((b) => !b.settled);
  return { w, deps, open, serverRegisters, sending, record, entries, owed };
}

/** A registers and the request lands, some time ago. */
async function memberHasAlertsOn(t: ReturnType<typeof world>, token = TOKEN) {
  const app = t.open();
  await app.begin(MEMBER_A, DEVICE, token);
  t.serverRegisters(token);
  t.w.clock += 10 * MINUTE;
  return app;
}

describe('a member leaves: their flight-change alerts stop reaching this phone', () => {
  it('online: the phone is taken off remote notifications first, then the server is told, and nothing is left queued', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);

    const report = await app.releaseForDeparture();

    expect(t.w.order).toEqual(['os-unregister', 'server-release']);
    expect(t.w.osRegistered).toBe(false);
    expect(t.sending(TOKEN), 'the server no longer sends').toBe(false);
    expect(report).toEqual({ osUnregistered: true, pending: 0, unreadable: false, retryInMs: null });
    expect(t.owed(), 'nothing is owed').toEqual([]);
    expect(t.entries(), 'kept, settled, so the next member can name it').toMatchObject([
      { binding: bindingOf(MEMBER_A), releasing: false, settled: true },
    ]);
    expect(t.entries()[0]).not.toHaveProperty('lastSendAt');
    // MUTATION: drop the `unregisterPush` call → osRegistered stays true.
  });

  it('offline: the phone still stops receiving, and the release is kept until the server acknowledges it', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    t.w.online = false;

    const report = await app.releaseForDeparture();

    expect(t.w.osRegistered, 'needs no network').toBe(false);
    expect(report.pending).toBe(1);
    expect(t.sending(TOKEN), 'the server has not heard yet').toBe(true);
    expect(JSON.parse(t.record()!).bindings[0].releasing).toBe(true);

    // The app is closed and reopened, still offline, by someone else.
    const later = t.open();
    t.w.clock += RELEASE_RETRY_MS;
    expect((await later.flush()).pending).toBe(1);

    // The connection returns.
    t.w.online = true;
    t.w.clock += RELEASE_RETRY_MS;
    expect((await later.flush()).pending).toBe(0);
    expect(t.sending(TOKEN)).toBe(false);
    expect(t.owed()).toEqual([]);
    // MUTATION: delete the record when the send fails → `later.flush()` has
    // nothing to send and the server keeps sending.
  });

  it('the release is on the phone before anything is sent, so closing the app mid-send loses nothing', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    let recordAtSend: string | null = null;
    t.deps.sendRelease = async () => {
      recordAtSend = t.record();
      throw new Error('app closed');
    };
    await app.releaseForDeparture();
    expect(JSON.parse(recordAtSend!).bindings[0].releasing).toBe(true);
  });

  it('an unanswered release is not sent on every screen, and is sent again after the retry interval', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    t.w.online = false;
    await app.releaseForDeparture();
    const before = t.w.sent.length;

    await app.flush();
    await app.flush();
    expect(t.w.sent.length, 'not due yet').toBe(before);
    const { retryInMs } = await app.flush();
    expect(retryInMs).toBe(RELEASE_RETRY_MS);

    t.w.clock += RELEASE_RETRY_MS;
    await app.flush();
    expect(t.w.sent.length).toBe(before + 1);
  });

  it('never throws and still tells the server when the phone cannot be unregistered', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    t.w.failUnregister = true;
    const report = await app.releaseForDeparture();
    expect(report.osUnregistered, 'reported, not hidden').toBe(false);
    expect(t.sending(TOKEN)).toBe(false);
  });

  it('never throws when secure storage is unavailable, and still takes the phone off remote notifications', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    t.w.failRead = true;
    t.w.failWrite = true;
    const report = await app.releaseForDeparture();
    expect(t.w.osRegistered).toBe(false);
    expect(report).toMatchObject({ osUnregistered: true, unreadable: true });
    await expect(app.flush()).resolves.toEqual({ pending: 0, retryInMs: null });
  });

  it('a damaged record is dropped and reported, not trusted', async () => {
    const t = world();
    t.w.stored.set(TRAVEL_ALERT_BINDING_KEY, '{"v":1,"bindings":[{"deviceId":"x","proof":"not-a-digest"}]}');
    const report = await t.open().releaseForDeparture();
    expect(report.unreadable).toBe(true);
    expect(t.record()).toBe(null);
    expect(t.w.sent).toEqual([]);
  });

  it('with no registration on the phone it contacts nobody', async () => {
    const t = world();
    const report = await t.open().releaseForDeparture();
    expect(t.w.sent).toEqual([]);
    expect(report.pending).toBe(0);
    expect(t.w.osRegistered, 'still taken off remote notifications').toBe(false);
  });
});

describe('a registration that is still on its way when the member leaves', () => {
  it('a release acknowledged before the registration could have landed is sent again, and that one switches it off', async () => {
    const t = world();
    const app = t.open();
    await app.begin(MEMBER_A, DEVICE, TOKEN); // the request has left the phone, not arrived

    // The member signs out. The release reaches the server FIRST: nothing to
    // switch off.
    const first = await app.releaseForDeparture();
    expect(first.pending, 'an early acknowledgement is not the last word').toBe(1);
    expect(first.retryInMs).toBe(REGISTRATION_SETTLE_MS);

    // Now the delayed registration lands.
    t.serverRegisters(TOKEN);
    expect(t.sending(TOKEN)).toBe(true);

    // Not before the window closes.
    t.w.clock += REGISTRATION_SETTLE_MS - 1;
    expect((await app.flush()).pending).toBe(1);
    expect(t.sending(TOKEN)).toBe(true);

    t.w.clock += 1;
    expect((await app.flush()).pending).toBe(0);
    expect(t.sending(TOKEN), 'the late registration is switched off').toBe(false);
    expect(t.owed()).toEqual([]);
    // MUTATION: treat the first acknowledgement as final → the record is
    // deleted, the late registration stays on, and A's alerts reach B.
  });

  it('the registration is recorded before it is sent, so it can be released even if the app is closed before the answer', async () => {
    const t = world();
    await t.open().begin(MEMBER_A, DEVICE, TOKEN);
    t.serverRegisters(TOKEN);
    t.w.clock += 10 * MINUTE;
    // A new process: nothing in memory says a registration was made.
    await t.open().releaseForDeparture();
    expect(t.sending(TOKEN)).toBe(false);
  });

  it('a registration that cannot be recorded is not made', async () => {
    const t = world();
    t.w.failWrite = true;
    await expect(t.open().begin(MEMBER_A, DEVICE, TOKEN)).rejects.toThrow();
  });
});

describe('the next member on the same phone', () => {
  it('A’s release, sent after B has turned alerts on, does not switch B’s alerts off', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    t.w.online = false;
    await app.releaseForDeparture(); // A leaves offline; A's release is queued
    t.w.online = true;

    // B signs in and enables alerts. Same phone, same push token. The server
    // keeps one registration per token, so this replaces A's.
    await app.begin(MEMBER_B, DEVICE, TOKEN);
    t.serverRegisters(TOKEN, MEMBER_B);
    t.w.clock += RELEASE_RETRY_MS + REGISTRATION_SETTLE_MS;

    expect((await app.flush()).pending).toBe(0);
    expect(t.w.sent.at(-1), 'A’s release was still sent').toMatchObject({ binding: bindingOf(MEMBER_A) });
    expect(t.sending(TOKEN), 'B still receives B’s alerts').toBe(true);
    expect(t.owed(), 'B’s registration is still active').toMatchObject([{ binding: bindingOf(MEMBER_B), releasing: false }]);
    // MUTATION: send the release without the binding, or have the server
    // ignore it → B's alerts stop.
  });

  it('and B’s own departure then switches B’s off', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    await app.releaseForDeparture();
    await app.begin(MEMBER_B, DEVICE, TOKEN);
    t.serverRegisters(TOKEN, MEMBER_B);
    t.w.clock += 10 * MINUTE;
    await app.releaseForDeparture();
    expect(t.sending(TOKEN)).toBe(false);
    expect(t.owed()).toEqual([]);
  });

  it('a queued release for a different token is still sent after B registers', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    t.w.online = false;
    await app.releaseForDeparture();
    t.w.online = true;
    t.w.clock += REGISTRATION_SETTLE_MS;
    await app.begin(MEMBER_B, DEVICE, OTHER_TOKEN);
    t.serverRegisters(OTHER_TOKEN, MEMBER_B);
    t.w.clock += RELEASE_RETRY_MS;
    await app.flush();
    expect(t.sending(TOKEN)).toBe(false);
    expect(t.sending(OTHER_TOKEN)).toBe(true);
  });

  it('a member who turns alerts off themselves leaves nothing to release', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    await app.disabled(MEMBER_A, DEVICE);
    expect(t.owed()).toEqual([]);
    const report = await app.releaseForDeparture();
    expect(t.w.sent, 'a settled registration is not released again').toEqual([]);
    expect(report.pending).toBe(0);
  });

  it('one member turning alerts off does not settle another member’s registration', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    await app.disabled(MEMBER_B, DEVICE);
    expect(t.owed()).toMatchObject([{ binding: bindingOf(MEMBER_A), releasing: false }]);
    // MUTATION: settle by device id alone, as before → A's registration is
    // never released when A leaves.
  });
});

describe('what leaves the phone and what stays on it', () => {
  it('the release names a device and two digests: no member, no token, nothing else', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    await app.releaseForDeparture();
    expect(t.w.sent).toEqual([{ deviceId: DEVICE, proof: sha(TOKEN), binding: bindingOf(MEMBER_A) }]);
    expect(JSON.stringify(t.w.sent)).not.toContain(MEMBER_A);
    expect(JSON.stringify(t.w.sent)).not.toContain(sha(MEMBER_A));
    expect(JSON.stringify(t.w.sent)).not.toContain(TOKEN);
  });

  it('the record on the phone holds no member and no push token', async () => {
    const t = world();
    await t.open().begin(MEMBER_A, DEVICE, TOKEN);
    const raw = t.record()!;
    expect(Object.keys(JSON.parse(raw).bindings[0]).sort()).toEqual(['attemptAt', 'binding', 'deviceId', 'proof', 'releasing']);
    await t.open().disabled(MEMBER_A, DEVICE);
    expect(Object.keys(JSON.parse(t.record()!).bindings[0]).sort(), 'settled').toEqual([
      'attemptAt',
      'binding',
      'deviceId',
      'proof',
      'releasing',
      'settled',
    ]);
    expect(t.record()).not.toMatch(/user_|owner|member/i);
    expect(raw).not.toContain(TOKEN);
    expect(raw).not.toMatch(/user_|owner|member/i);
    expect(raw, 'not a bare digest of the member id either').not.toContain(sha(MEMBER_A));
  });
});

describe('an alert that arrives anyway is shown only to the member it is for', () => {
  const reader = (deviceId: string | null, fail = false) => ({
    storage: {
      getItem: async (key: string) => {
        if (fail) throw new Error('secure storage unavailable');
        return key === TRAVEL_DEVICE_ID_KEY ? deviceId : null;
      },
    },
    digest: async (value: string) => sha(value),
  });
  const alertFor = (member: string, deviceId = DEVICE) => ({
    kind: 'travel.status.v2',
    v: 4,
    binding: sha(travelAlertBindingInput(member, deviceId)),
  });

  it('A’s alert: yes for A, no for B, no with nobody signed in', async () => {
    const data = alertFor('user_A');
    expect(await travelAlertIsForMember(data, 'user_A', reader(DEVICE))).toBe(true);
    expect(await travelAlertIsForMember(data, 'user_B', reader(DEVICE))).toBe(false);
    expect(await travelAlertIsForMember(data, null, reader(DEVICE))).toBe(false);
    // MUTATION: compare against a digest of the device id alone → B sees it.
  });

  it('anything it cannot verify is a no', async () => {
    const data = alertFor('user_A');
    // The format the server used before: a digest of the member id.
    const legacy = { kind: 'travel.status.v2', ownerHash: sha('user_A'), tripId: 'trip-1', legId: 'leg-1' };
    expect(await travelAlertIsForMember(legacy, 'user_A', reader(DEVICE))).toBe(false);
    expect(await travelAlertIsForMember({ ...data, v: 2 }, 'user_A', reader(DEVICE))).toBe(false);
    // The unreleased version 3, which also carried a flight digest and an id.
    const v3 = { ...data, v: 3, ref: 'f'.repeat(64), eventId: 'event-1' };
    expect(await travelAlertIsForMember(v3, 'user_A', reader(DEVICE))).toBe(false);
    expect(await travelAlertIsForMember({ ...data, binding: 7 }, 'user_A', reader(DEVICE))).toBe(false);
    expect(await travelAlertIsForMember(null, 'user_A', reader(DEVICE))).toBe(false);
    expect(await travelAlertIsForMember(data, 'user_A', reader(null)), 'this phone never registered').toBe(false);
    expect(await travelAlertIsForMember(data, 'user_A', reader(DEVICE, true)), 'storage failed').toBe(false);
    expect(await travelAlertIsForMember(alertFor('user_A', 'another-phone'), 'user_A', reader(DEVICE))).toBe(false);
  });
});

describe('Beta Sprint 005: a request to turn alerts on that arrives late', () => {
  it('the request names every other registration this phone knows, and nothing it does not', async () => {
    const t = world();
    const app = t.open();
    const first = await app.begin(MEMBER_A, DEVICE, TOKEN);
    expect(first).toEqual({ proof: sha(TOKEN), replaces: [] });

    t.serverRegisters(TOKEN);
    t.w.clock += 10 * MINUTE;
    await app.releaseForDeparture();
    const second = await app.begin(MEMBER_B, DEVICE, TOKEN);
    expect(second.replaces, 'A, switched off but still holding the token on the server').toEqual([bindingOf(MEMBER_A)]);

    t.w.clock += 10 * MINUTE;
    const again = await app.begin(MEMBER_B, DEVICE, TOKEN);
    expect(again.replaces, 'never the member’s own').toEqual([bindingOf(MEMBER_A)]);
    // MUTATION: build `replaces` from the record after a later member has
    // been added → a delayed request can name whoever registered after it.
  });

  it('a registration still owed a release is named too', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    t.w.online = false;
    await app.releaseForDeparture();
    const { replaces } = await app.begin(MEMBER_B, DEVICE, TOKEN);
    expect(replaces).toEqual([bindingOf(MEMBER_A)]);
    expect(t.entries().find((b) => b.binding === bindingOf(MEMBER_A))?.releasing, 'and is still owed').toBe(true);
  });

  it('it refuses to start while another member’s request may still be on its way, and records nothing', async () => {
    const t = world();
    const app = t.open();
    await app.begin(MEMBER_A, DEVICE, TOKEN); // sent, not yet arrived
    await app.releaseForDeparture(); // A leaves
    const before = t.record();

    t.w.clock += REGISTRATION_SETTLE_MS - 1;
    await expect(app.begin(MEMBER_B, DEVICE, TOKEN)).rejects.toBeInstanceOf(TravelAlertsRefused);
    expect(t.record(), 'B was not recorded').toBe(before);

    t.w.clock += 1;
    await expect(app.begin(MEMBER_B, DEVICE, TOKEN)).resolves.toMatchObject({ replaces: [bindingOf(MEMBER_A)] });
    // MUTATION: remove the wait → B registers inside the window; A's request,
    // which named B from an earlier session, lands afterwards and replaces B.
  });

  it('a clock that has been moved back is not taken as proof the window has passed', async () => {
    const t = world();
    const app = t.open();
    await app.begin(MEMBER_A, DEVICE, TOKEN);
    t.w.clock -= 60_000;
    await expect(app.begin(MEMBER_B, DEVICE, TOKEN)).rejects.toBeInstanceOf(TravelAlertsRefused);
  });

  it('the same member is never made to wait for their own request', async () => {
    const t = world();
    const app = t.open();
    await app.begin(MEMBER_A, DEVICE, TOKEN);
    await expect(app.begin(MEMBER_A, DEVICE, TOKEN)).resolves.toMatchObject({ replaces: [] });
    expect(t.entries()).toHaveLength(1);
  });

  it('settled entries make room first; one still owed a release is never dropped for them', async () => {
    const t = world();
    const app = await memberHasAlertsOn(t);
    t.w.online = false;
    await app.releaseForDeparture(); // A is owed a release and cannot be reached
    for (let i = 0; i < 8; i += 1) {
      const member = `user_${i}`;
      await app.begin(member, DEVICE, TOKEN);
      await app.disabled(member, DEVICE);
      t.w.clock += 10 * MINUTE;
    }
    expect(t.entries().length).toBeLessThanOrEqual(6);
    expect(t.entries().find((b) => b.binding === bindingOf(MEMBER_A))?.releasing).toBe(true);
    // MUTATION: keep the newest six regardless → A's release is lost and the
    // server is never told.
  });

  it('a record written before this change is still read', async () => {
    const t = world();
    t.w.stored.set(
      TRAVEL_ALERT_BINDING_KEY,
      JSON.stringify({
        v: 1,
        bindings: [{ deviceId: DEVICE, proof: sha(TOKEN), binding: bindingOf(MEMBER_A), attemptAt: 1, releasing: true, lastSendAt: 2 }],
      }),
    );
    t.serverRegisters(TOKEN);
    expect((await t.open().flush()).pending).toBe(0);
    expect(t.sending(TOKEN)).toBe(false);
  });

  it('a record that says settled and owed at once is damaged, not trusted', async () => {
    const t = world();
    t.w.stored.set(
      TRAVEL_ALERT_BINDING_KEY,
      JSON.stringify({
        v: 1,
        bindings: [{ deviceId: DEVICE, proof: sha(TOKEN), binding: bindingOf(MEMBER_A), attemptAt: 1, releasing: true, settled: true }],
      }),
    );
    expect((await t.open().releaseForDeparture()).unreadable).toBe(true);
  });
});
