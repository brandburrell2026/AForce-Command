/**
 * Travel flight-change alerts and the phone that receives them
 * (Beta Sprint 004, gap G5).
 *
 * A flight-change alert is sent by the server to a push token. The token
 * belongs to the phone, not to the member, so nothing about a sign-out stops
 * it: the server kept sending member A's alerts to a phone B was now using.
 *
 * What this file does about it:
 *
 *   1. It keeps a record of every alert registration this phone has made:
 *      the device id and two digests (of the push token, and of the pairing
 *      the server uses to recognise whose registration it is). The record is written
 *      BEFORE the registration request leaves the phone, so a registration
 *      that lands late is still one the phone knows how to switch off.
 *   2. When a member leaves it stops the phone receiving remote notifications
 *      at all (this works with no network), then tells the server to stop
 *      sending. If the server cannot be reached, the request stays queued on
 *      the phone and is retried until the server acknowledges it.
 *   3. It decides whether an alert that did arrive is for the member who is
 *      signed in. Anything it cannot verify is not shown and not opened.
 *   4. (Beta Sprint 005) It tells the server which registrations this phone
 *      already knew about when a member turns alerts on, and it refuses to
 *      start while another member's request may still be on its way. Together
 *      these stop a request that arrives late from replacing the member who
 *      is using the phone now. For that, a registration that has been
 *      switched off stays on the record, marked as settled.
 *
 * The record names no member. It holds a device id and digests, and
 * says nothing about who owns any stored data. It is never used to read,
 * assign or move a member's record.
 *
 * This file imports nothing from Expo or React Native, so the rules can be
 * tested as they are. `alertBindingRuntime.ts` supplies the real phone.
 */
import { TRAVEL_ALERT_KIND, TRAVEL_ALERT_VERSION, travelAlertBindingInput } from '@workspace/api-zod';

export const TRAVEL_ALERT_BINDING_KEY = 'aforce.travel.alertBinding.v1';
/** The one-per-phone Travel device id (`intelligenceNotifications.ts`). */
export const TRAVEL_DEVICE_ID_KEY = 'aforce.travel.device.v2';

/**
 * How long after a registration attempt a release must wait before it counts
 * as final.
 *
 * A registration request can still be on its way to the server when the
 * member leaves. If the release overtakes it, the server switches off nothing
 * and then switches the alerts on. So a release acknowledged inside this
 * window is not trusted to be the last word: the record is kept and the
 * release is sent again once the window has passed. The registration request
 * itself is abandoned by the app after 15 seconds.
 */
export const REGISTRATION_SETTLE_MS = 120_000;
/** The shortest gap between two unforced attempts for the same record. */
export const RELEASE_RETRY_MS = 600_000;
/**
 * A phone has one push token at a time and the server keeps one registration
 * per token, so only the most recent few can matter. Settled entries are
 * dropped first; one still owed a release is dropped only for another.
 */
const MAX_RECORDS = 6;

/**
 * Alerts were not turned on, on purpose: either another member's request may
 * still be on its way from this phone, or the server found the phone's push
 * token registered to someone this phone could not name. Nothing was
 * registered. The caller takes the phone off remote notifications again.
 */
export class TravelAlertsRefused extends Error {
  constructor(message = 'Flight-change alerts could not be turned on for this device.') {
    super(message);
    this.name = 'TravelAlertsRefused';
  }
}

const HEX_64 = /^[a-f0-9]{64}$/;
const ID = /^[a-zA-Z0-9_-]{1,80}$/;

export interface AlertBinding {
  readonly deviceId: string;
  /** SHA-256 of the push token. What the server checks a release against. */
  readonly proof: string;
  /**
   * The digest the server computes for the member this was registered for
   * (`travelAlertBindingInput`). Not a member id, and not derivable from one
   * without the device id. The server releases only a registration it matches.
   */
  readonly binding: string;
  /** When this phone last tried to register it. */
  readonly attemptAt: number;
  /** A member left while this was registered. It is owed a release. */
  readonly releasing: boolean;
  /** When a release was last sent. */
  readonly lastSendAt?: number;
  /**
   * Nothing is owed: the server acknowledged the release for good, or the
   * member turned alerts off and the server confirmed it. Kept so that the
   * next member to turn alerts on can name this registration to the server.
   */
  readonly settled?: boolean;
}

/** What `begin` hands back for the registration request. */
export interface AlertRegistrationTicket {
  readonly proof: string;
  /** The other registrations on this phone's record when the request was written. */
  readonly replaces: readonly string[];
}

export interface AlertBindingDeps {
  readonly storage: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
  };
  /** Lower-case hex SHA-256. */
  digest(value: string): Promise<string>;
  now(): number;
  /** Stops the operating system delivering remote notifications to this app. */
  unregisterPush(): Promise<void>;
  /** Resolves true only when the server acknowledged the release. */
  sendRelease(body: { deviceId: string; proof: string; binding: string }): Promise<boolean>;
}

export interface ReleaseReport {
  /** The phone itself no longer receives remote notifications. */
  readonly osUnregistered: boolean;
  /** Releases the server has not yet finally acknowledged. */
  readonly pending: number;
  /** The record could not be read, so the server could not be told. */
  readonly unreadable: boolean;
  /** How long until a queued release is next worth sending; null if none. */
  readonly retryInMs: number | null;
}

function parse(raw: string | null): AlertBinding[] {
  if (raw === null) return [];
  const value = JSON.parse(raw) as { v?: unknown; bindings?: unknown };
  if (value === null || typeof value !== 'object' || value.v !== 1 || !Array.isArray(value.bindings)) {
    throw new Error('unreadable');
  }
  return value.bindings.map((entry: unknown) => {
    const b = entry as Partial<AlertBinding>;
    if (
      typeof b?.deviceId !== 'string' ||
      !ID.test(b.deviceId) ||
      typeof b.proof !== 'string' ||
      !HEX_64.test(b.proof) ||
      typeof b.binding !== 'string' ||
      !HEX_64.test(b.binding) ||
      typeof b.attemptAt !== 'number' ||
      typeof b.releasing !== 'boolean' ||
      (b.settled !== undefined && typeof b.settled !== 'boolean') ||
      (b.settled === true && b.releasing)
    ) {
      throw new Error('unreadable');
    }
    return {
      deviceId: b.deviceId,
      proof: b.proof,
      binding: b.binding,
      attemptAt: b.attemptAt,
      releasing: b.releasing,
      ...(typeof b.lastSendAt === 'number' ? { lastSendAt: b.lastSendAt } : {}),
      ...(b.settled === true ? { settled: true } : {}),
    };
  });
}

export function createTravelAlertBinding(deps: AlertBindingDeps) {
  /** One change to the record finishes before the next one starts. */
  let chain: Promise<unknown> = Promise.resolve();
  const inOrder = <T,>(work: () => Promise<T>): Promise<T> => {
    const run = chain.then(work, work);
    chain = run.catch(() => undefined);
    return run;
  };
  const load = async () => parse(await deps.storage.getItem(TRAVEL_ALERT_BINDING_KEY));
  const save = async (bindings: readonly AlertBinding[]) => {
    if (bindings.length === 0) await deps.storage.removeItem(TRAVEL_ALERT_BINDING_KEY);
    else await deps.storage.setItem(TRAVEL_ALERT_BINDING_KEY, JSON.stringify({ v: 1, bindings }));
  };

  /** When a queued release is next worth sending. */
  const dueAt = (b: AlertBinding): number => {
    if (b.lastSendAt === undefined) return 0;
    // Acknowledged or not, a send inside the settle window is repeated as
    // soon as the window closes; after that, at the retry interval.
    const settled = b.attemptAt + REGISTRATION_SETTLE_MS;
    return b.lastSendAt < settled ? settled : b.lastSendAt + RELEASE_RETRY_MS;
  };
  const retryIn = (bindings: readonly AlertBinding[]): number | null => {
    const waits = bindings.filter((b) => b.releasing).map((b) => Math.max(0, dueAt(b) - deps.now()));
    return waits.length ? Math.min(...waits) : null;
  };

  const wire = (b: AlertBinding) => ({ deviceId: b.deviceId, proof: b.proof, binding: b.binding });
  const settle = (b: AlertBinding): AlertBinding => ({
    deviceId: b.deviceId,
    proof: b.proof,
    binding: b.binding,
    attemptAt: b.attemptAt,
    releasing: false,
    settled: true,
  });
  /** Keeps the newest, giving up settled entries before ones still owed a release. */
  const bounded = (bindings: readonly AlertBinding[]): AlertBinding[] => {
    const kept = [...bindings];
    while (kept.length > MAX_RECORDS) {
      const settled = kept.findIndex((b) => b.settled);
      kept.splice(settled >= 0 ? settled : 0, 1);
    }
    return kept;
  };

  async function send(force: boolean): Promise<{ pending: number; retryInMs: number | null }> {
    const bindings = await load();
    const kept: AlertBinding[] = [];
    for (const binding of bindings) {
      if (!binding.releasing) {
        kept.push(binding);
        continue;
      }
      const sentAt = deps.now();
      if (!force && sentAt < dueAt(binding)) {
        kept.push(binding);
        continue;
      }
      let acknowledged = false;
      try {
        acknowledged = await deps.sendRelease(wire(binding));
      } catch {
        acknowledged = false;
      }
      // Final only when it was sent after the settle window: nothing this
      // phone asked for can still be on its way to switch the alerts on.
      if (acknowledged && sentAt >= binding.attemptAt + REGISTRATION_SETTLE_MS) {
        kept.push(settle(binding));
        continue;
      }
      kept.push({ ...binding, lastSendAt: sentAt });
    }
    await save(kept);
    return { pending: kept.filter((b) => b.releasing).length, retryInMs: retryIn(kept) };
  }

  return {
    /**
     * Call before the registration request is sent. Throws if the record
     * cannot be written: a registration this phone could not later switch off
     * is not made.
     *
     * A release already queued for another member on the same token is kept
     * and still sent. The server holds one registration per token and
     * releases it only for the member it belongs to, so that release cannot
     * switch this member's alerts off.
     *
     * Beta Sprint 005. Two more rules, both about a request that lands late:
     *
     *   - It refuses (`TravelAlertsRefused`) while another member's request
     *     from this phone is younger than the settle window. That request may
     *     still be on its way, and it names the registrations the phone knew
     *     then. If this member registered first, the late one could name them
     *     and replace them. Waiting lets it land first.
     *   - It returns `replaces`: every other registration on the record, as
     *     it stands at this moment. The server replaces another member's
     *     registration only if it is on that list.
     */
    begin(member: string, deviceId: string, token: string): Promise<AlertRegistrationTicket> {
      return inOrder(async () => {
        if (!member || !ID.test(deviceId)) throw new Error('Alerts could not be enabled on this device.');
        const proof = await deps.digest(token);
        const binding = await deps.digest(travelAlertBindingInput(member, deviceId));
        if (!HEX_64.test(proof) || !HEX_64.test(binding)) {
          throw new Error('Alerts could not be enabled on this device.');
        }
        let bindings: AlertBinding[];
        try {
          bindings = await load();
        } catch {
          bindings = []; // a damaged record is replaced by a good one
        }
        const now = deps.now();
        const others = bindings.filter((b) => b.binding !== binding);
        // A clock that has been moved is not evidence the window has passed.
        if (others.some((b) => Math.abs(now - b.attemptAt) < REGISTRATION_SETTLE_MS)) {
          throw new TravelAlertsRefused(
            'Alerts were changed on this device a moment ago. Try again in two minutes.',
          );
        }
        const next = bounded([
          ...bindings.filter((b) => b.proof !== proof || b.binding !== binding),
          { deviceId, proof, binding, attemptAt: now, releasing: false },
        ]);
        await save(next);
        return { proof, replaces: [...new Set(next.filter((b) => b.binding !== binding).map((b) => b.binding))] };
      });
    },

    /**
     * The member turned alerts off and the server confirmed it. Their
     * registration is marked settled, not removed: the server still holds the
     * row, switched off, and the next member needs to be able to name it.
     * Another member's entry is left exactly as it is.
     */
    disabled(member: string, deviceId: string): Promise<void> {
      return inOrder(async () => {
        try {
          const binding = await deps.digest(travelAlertBindingInput(member, deviceId));
          const bindings = await load();
          await save(bindings.map((b) => (b.binding === binding && !b.releasing ? settle(b) : b)));
        } catch {
          // Left as it is: a record that stays is released at the next departure.
        }
      });
    },

    /**
     * A member has left this phone. Never throws.
     *
     * Order matters. The phone is taken off remote notifications first,
     * because that needs no network and no record. Then every registration is
     * marked as owed a release, durably, before anything is sent, so closing
     * the app or losing the connection here loses nothing.
     */
    async releaseForDeparture(): Promise<ReleaseReport> {
      let osUnregistered = false;
      try {
        await deps.unregisterPush();
        osUnregistered = true;
      } catch {
        // Reported, not hidden. The server release below still runs.
      }
      return inOrder(async () => {
        let bindings: AlertBinding[];
        try {
          bindings = await load();
        } catch {
          // Unreadable: there is nothing to send, and it must not be trusted
          // later. Dropped, and reported.
          await deps.storage.removeItem(TRAVEL_ALERT_BINDING_KEY).catch(() => undefined);
          return { osUnregistered, pending: 0, unreadable: true, retryInMs: null };
        }
        // A settled entry is owed nothing and is not sent again.
        const owed = bindings.filter((b) => !b.settled);
        if (owed.length === 0) return { osUnregistered, pending: 0, unreadable: false, retryInMs: null };
        try {
          await save(bindings.map((b) => (b.settled ? b : { ...b, releasing: true })));
        } catch {
          // Could not be marked. Send now anyway; an unmarked record is
          // marked again at the next departure.
          let pending = 0;
          for (const b of owed) {
            const ok = await deps.sendRelease(wire(b)).catch(() => false);
            if (!ok) pending += 1;
          }
          return { osUnregistered, pending, unreadable: false, retryInMs: null };
        }
        try {
          return { osUnregistered, unreadable: false, ...(await send(true)) };
        } catch {
          return { osUnregistered, pending: owed.length, unreadable: false, retryInMs: 0 };
        }
      });
    },

    /** Sends whatever is queued and due. Never throws. */
    flush(): Promise<{ pending: number; retryInMs: number | null }> {
      return inOrder(async () => {
        try {
          return await send(false);
        } catch {
          return { pending: 0, retryInMs: null };
        }
      });
    },

    /** TEST/OBSERVABILITY ONLY. */
    async read(): Promise<readonly AlertBinding[]> {
      await chain;
      return load();
    },
  };
}

export type TravelAlertBinding = ReturnType<typeof createTravelAlertBinding>;

type Reader = Pick<AlertBindingDeps, 'digest'> & { storage: Pick<AlertBindingDeps['storage'], 'getItem'> };

/**
 * Is this flight-change alert for the member signed in on this phone?
 *
 * True only when the alert carries the digest this phone computes for that
 * member. No member, no device id, any other version of the payload, an
 * unreadable store or any error is "no": the alert is not shown and not opened.
 */
export async function travelAlertIsForMember(
  data: unknown,
  member: string | null | undefined,
  deps: Reader,
): Promise<boolean> {
  try {
    const d = data as { kind?: unknown; v?: unknown; binding?: unknown } | null;
    if (!member || !d || d.kind !== TRAVEL_ALERT_KIND || d.v !== TRAVEL_ALERT_VERSION) return false;
    if (typeof d.binding !== 'string' || !HEX_64.test(d.binding)) return false;
    // Read only. An alert must never be the thing that creates a device id.
    const deviceId = await deps.storage.getItem(TRAVEL_DEVICE_ID_KEY);
    if (!deviceId) return false;
    return d.binding === (await deps.digest(travelAlertBindingInput(member, deviceId)));
  } catch {
    return false;
  }
}
