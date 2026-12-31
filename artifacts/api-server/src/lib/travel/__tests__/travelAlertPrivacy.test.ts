/**
 * BETA SPRINT 004 FOLLOW-UP (G5) — whose phone a Travel alert goes to, and
 * what the alert carries.
 *
 * Synthetic and offline: an in-process PostgreSQL (PGlite) loaded with the
 * real migration, and a stand-in for the push service. Nothing is sent
 * anywhere. Members, tokens and trips are made up.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  flightIdentity,
  travelAlertBindingInput,
  type TravelSnapshot,
  type TravelTrip,
} from "@workspace/api-zod";
import { TravelAlertsHeld, TravelRepository } from "../repository";
import { travelCrypto } from "../crypto";
import { monitorTravel } from "../monitor";

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const db = new PGlite();
const query = async (sql: string, params?: unknown[]) => {
  const r = await db.query(sql, params);
  return { ...r, rowCount: r.affectedRows ?? r.rows.length };
};
const repo = new TravelRepository({
  query,
  connect: async () => ({ query, release() {} }),
} as never);

const KEY = "a".repeat(64);
const crypto = travelCrypto(KEY);
const A = "user_SyntheticMemberA";
const B = "user_SyntheticMemberB";
const PHONE = "phone-synthetic";
const TOKEN = "ExpoPushToken[synthetic]";
const HASH = sha(TOKEN);
const bindingFor = (member: string) =>
  sha(travelAlertBindingInput(member, PHONE));

const trip: TravelTrip = {
  id: "trip-synthetic",
  title: "New York to LA",
  createdAt: new Date().toISOString(),
  completedAt: null,
  legs: [
    {
      id: "leg-synthetic",
      flight: {
        flightNumber: "AA123",
        origin: "JFK",
        destination: "LAX",
        departureDate: new Date().toISOString().slice(0, 10),
      },
      departureAt: new Date(Date.now() + 3600000).toISOString(),
      arrivalAt: new Date(Date.now() + 18000000).toISOString(),
      originTimeZone: "America/New_York",
      destinationTimeZone: "America/Los_Angeles",
    },
  ],
};
const report = (
  change: Partial<TravelSnapshot["flight"]> = {},
  ageMs = 0,
): TravelSnapshot => ({
  version: 2,
  provider: "flightaware",
  availability: "available",
  fetchedAt: new Date(Date.now() - ageMs).toISOString(),
  flight: {
    ...trip.legs[0].flight,
    status: "scheduled",
    scheduledDeparture: trip.legs[0].departureAt,
    estimatedDeparture: trip.legs[0].departureAt,
    departureGate: "A1",
    departureTerminal: "1",
    scheduledArrival: trip.legs[0].arrivalAt,
    estimatedArrival: trip.legs[0].arrivalAt,
    actualArrival: null,
    actualDeparture: null,
    originTimeZone: "America/New_York",
    destinationTimeZone: "America/Los_Angeles",
    ...change,
  },
});
const devices = async () =>
  (
    await query(
      "SELECT user_id,device_id,token_ciphertext,token_hash,enabled FROM aforce_travel_devices ORDER BY user_id",
    )
  ).rows as Array<Record<string, unknown>>;
const alertStates = async () =>
  (await query("SELECT state FROM aforce_travel_alerts")).rows.map(
    (r) => (r as { state: string }).state,
  );

/** A member with a trip, alerts on for this phone, and one alert queued. */
async function memberWithQueuedAlert(member: string, replaces: string[] = []) {
  await repo.replace(member, 0, [trip]);
  await repo.device(member, PHONE, crypto.encrypt(TOKEN), HASH, true, replaces);
  // Keep the monitor from re-checking the provider in these tests.
  await db.exec(
    "UPDATE aforce_travel_accounts SET next_check_at=now()+interval '1 day'",
  );
  const identity = flightIdentity(trip.legs[0]);
  await repo.observe(member, trip.legs[0].id, identity, report({}, 1000));
  await repo.observe(
    member,
    trip.legs[0].id,
    identity,
    report({ departureGate: "B2" }),
  );
}
/** One monitor pass. Returns everything it handed to the push service. */
async function monitorPass(members: string[]) {
  const sent: any[] = [];
  await monitorTravel(repo, new Set(members), KEY, async (path, body) => {
    if (path === "send") sent.push(body);
    return { status: "ok", id: "ticket-synthetic" };
  });
  return sent;
}

beforeAll(async () => {
  await db.exec(
    await readFile(
      new URL(
        "../../../../../../lib/db/migrations/20261029_travel_intelligence.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
});
beforeEach(async () => {
  await db.exec("TRUNCATE aforce_travel_accounts CASCADE");
});
afterAll(() => db.close());

describe("what a flight-change alert carries through the push services", () => {
  it("exactly three fields: no member, digest of the member, trip, leg, digest of either, or id of the alert", async () => {
    await memberWithQueuedAlert(A);
    const [sent] = await monitorPass([A]);

    expect(Object.keys(sent).sort()).toEqual([
      "body",
      "data",
      "sound",
      "title",
      "to",
    ]);
    expect(Object.keys(sent.data).sort()).toEqual(["binding", "kind", "v"]);
    expect(sent.data).toMatchObject({ kind: "travel.status.v2", v: 4 });
    const alertRow = (
      await query("SELECT id,event_key FROM aforce_travel_alerts")
    ).rows[0] as { id: string; event_key: string };
    const wire = JSON.stringify({ ...sent, to: undefined });
    for (const secret of [
      A,
      sha(A), // what `ownerHash` used to be
      trip.id,
      trip.legs[0].id,
      PHONE,
      "JFK",
      "LAX",
      "AA123",
      "B2",
      trip.title,
      // Beta Sprint 005: the server's own id for this alert, and anything
      // that stays the same from one alert about a flight to the next.
      alertRow.id,
      alertRow.event_key,
      sha(`aforce-travel-alert-ref-v3:${PHONE}:${trip.id}:${trip.legs[0].id}`),
    ])
      expect(wire, `must not contain ${secret}`).not.toContain(secret);
    for (const gone of ["ownerHash", "tripId", "legId", "ref", "eventId"])
      expect(sent.data).not.toHaveProperty(gone);
    expect(sent.title).toBe("AForce Travel");
    expect(sent.body).toBe(
      "Travel update available. Open AForce to review your journey.",
    );
    // MUTATION: put `ownerHash: travelDigest(job.user_id)` or
    // `eventId: job.id` back → the strict schema in monitor.ts rejects the
    // send and this alert is never sent.
  });

  it("two alerts about the same flight share nothing but the member's digest", async () => {
    await memberWithQueuedAlert(A);
    const [first] = await monitorPass([A]);
    await db.exec("UPDATE aforce_travel_devices SET last_sent_at=NULL");
    await repo.observe(
      A,
      trip.legs[0].id,
      flightIdentity(trip.legs[0]),
      report({ departureGate: "C3" }, -1000),
    );
    const [second] = await monitorPass([A]);
    expect(second, "a second alert was sent").toBeTruthy();
    expect(second.data).toEqual(first.data);
    expect(first.data).toEqual({
      kind: "travel.status.v2",
      v: 4,
      binding: bindingFor(A),
    });
  });

  it("the digest is the one the phone recomputes", async () => {
    await memberWithQueuedAlert(A);
    const [sent] = await monitorPass([A]);
    expect(sent.data.binding).toBe(bindingFor(A));
    expect(sent.data.binding).not.toBe(bindingFor(B));
  });
});

describe("a phone releases its registration with nobody signed in", () => {
  it("the queued alert is never sent, and the member's trips and account are untouched", async () => {
    await memberWithQueuedAlert(A);
    const before = await repo.get(A);

    await repo.releaseDevice(PHONE, HASH, bindingFor(A));

    expect(await monitorPass([A]), "nothing reaches the phone").toEqual([]);
    expect(await alertStates()).toEqual(["superseded"]);
    expect(await devices()).toMatchObject([{ user_id: A, enabled: false }]);
    const after = await repo.get(A);
    expect(after.trips).toEqual(before.trips);
    expect(after.revision).toBe(before.revision);
    expect(after.observations).toEqual(before.observations);
    // MUTATION: skip the release → `monitorPass` sends one alert.
  });

  it("a later change to the flight queues nothing for a released phone", async () => {
    await memberWithQueuedAlert(A);
    await repo.releaseDevice(PHONE, HASH, bindingFor(A));
    await repo.observe(
      A,
      trip.legs[0].id,
      flightIdentity(trip.legs[0]),
      report({ departureGate: "C3" }, -1000),
    );
    expect(await monitorPass([A])).toEqual([]);
  });

  it("the wrong token digest, device or member digest changes nothing", async () => {
    await memberWithQueuedAlert(A);
    await repo.releaseDevice(PHONE, sha("another token"), bindingFor(A));
    await repo.releaseDevice("another-phone", HASH, bindingFor(A));
    await repo.releaseDevice(PHONE, HASH, bindingFor(B));
    await repo.releaseDevice(PHONE, HASH, sha(A));
    expect(await devices()).toMatchObject([{ user_id: A, enabled: true }]);
    expect(await alertStates()).toEqual(["queued"]);
  });

  it("is safe to repeat", async () => {
    await memberWithQueuedAlert(A);
    await repo.releaseDevice(PHONE, HASH, bindingFor(A));
    await repo.releaseDevice(PHONE, HASH, bindingFor(A));
    expect(await devices()).toMatchObject([{ user_id: A, enabled: false }]);
  });
});

describe("two members, one phone, and requests that arrive late", () => {
  it("B enabling alerts takes the phone over from A, when B's phone names A's registration", async () => {
    await memberWithQueuedAlert(A);
    await repo.replace(B, 0, []);
    await repo.device(B, PHONE, crypto.encrypt(TOKEN), HASH, true, [
      bindingFor(A),
    ]);
    expect(await devices()).toMatchObject([{ user_id: B, enabled: true }]);
    expect(await monitorPass([A, B]), "A's queued alert is gone").toEqual([]);
  });

  it("A's late 'off' does not erase B (reported reproduction)", async () => {
    const oldCipher = crypto.encrypt(TOKEN);
    const newCipher = crypto.encrypt(TOKEN);
    await repo.device(A, PHONE, oldCipher, HASH, true);
    await repo.device(B, PHONE, newCipher, HASH, true, [bindingFor(A)]);

    // A's request to turn alerts off, delayed until after B registered.
    await repo.device(A, PHONE, oldCipher, HASH, false);

    expect(await devices(), "B is intact, and A has no row put back").toEqual([
      {
        user_id: B,
        device_id: PHONE,
        token_ciphertext: newCipher,
        token_hash: HASH,
        enabled: true,
      },
    ]);
    expect((await repo.get(B)).monitoring).toBe(true);
    // MUTATION: run the token-hash DELETE for an "off" as before → B's row
    // is deleted and A's disabled row takes its place.
  });

  it("an 'off' for a member with no registration creates nothing", async () => {
    await repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, false);
    expect(await devices()).toEqual([]);
    expect(
      (await query("SELECT 1 FROM aforce_travel_accounts")).rows,
      "and no account row is made for it",
    ).toEqual([]);
  });

  it("an 'off' never changes the stored token, even when it carries a different one", async () => {
    const cipher = crypto.encrypt(TOKEN);
    await repo.device(A, PHONE, cipher, HASH, true);
    await repo.device(A, PHONE, "other-cipher", sha("other token"), false);
    expect(await devices()).toEqual([
      {
        user_id: A,
        device_id: PHONE,
        token_ciphertext: cipher,
        token_hash: HASH,
        enabled: false,
      },
    ]);
  });

  it("a member's own 'off' still works and supersedes their queued alert", async () => {
    await memberWithQueuedAlert(A);
    await repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, false);
    expect(await devices()).toMatchObject([{ user_id: A, enabled: false }]);
    expect(await alertStates()).toEqual(["superseded"]);
    expect(await monitorPass([A])).toEqual([]);
  });

  it("A's late authenticated 'turn off' (DELETE /device) does not touch B", async () => {
    await repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, true);
    await repo.device(B, PHONE, crypto.encrypt(TOKEN), HASH, true, [
      bindingFor(A),
    ]);
    await repo.disableDevice(A, PHONE);
    expect(await devices()).toMatchObject([{ user_id: B, enabled: true }]);
  });

  it("A's late release from the phone does not switch B off", async () => {
    await repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, true);
    await memberWithQueuedAlert(B, [bindingFor(A)]);
    await repo.releaseDevice(PHONE, HASH, bindingFor(A));
    expect(await devices()).toMatchObject([{ user_id: B, enabled: true }]);
    expect(await monitorPass([A, B])).toHaveLength(1);
  });
});

describe("Beta Sprint 005: a request to turn alerts ON that arrives late", () => {
  const C = "user_SyntheticMemberC";
  const everything = async () => ({
    devices: await devices(),
    alerts: await alertStates(),
    accounts: (
      await query(
        "SELECT user_id,monitoring FROM aforce_travel_accounts ORDER BY user_id",
      )
    ).rows,
  });

  it("A's delayed 'on' does not take the phone from B (reported as residual risk R4)", async () => {
    // A's phone wrote this request while A was signed in. It names nobody:
    // B had not registered. It is still on its way when A is replaced by B.
    const lateFromA = () =>
      repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, true, []);

    await memberWithQueuedAlert(B);
    const before = await everything();

    await expect(lateFromA()).rejects.toBeInstanceOf(TravelAlertsHeld);

    expect(await everything(), "nothing at all changed").toEqual(before);
    const sent = await monitorPass([A, B]);
    expect(sent, "B's alert still goes to B").toHaveLength(1);
    expect(sent[0].data.binding).toBe(bindingFor(B));
    // MUTATION: remove the holder check in `device` → B's row and queued
    // alert are deleted and A is registered on the phone B is using.
  });

  it("naming somebody else does not help: only the registration actually there counts", async () => {
    await repo.device(B, PHONE, crypto.encrypt(TOKEN), HASH, true);
    for (const replaces of [
      [bindingFor(A)], // itself
      [bindingFor(C)], // an earlier member of this phone
      [sha(B)], // a bare digest of B's id
      [sha(travelAlertBindingInput(B, "another-phone"))],
      [HASH],
    ])
      await expect(
        repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, true, replaces),
      ).rejects.toBeInstanceOf(TravelAlertsHeld);
    expect(await devices()).toMatchObject([{ user_id: B, enabled: true }]);
  });

  it("a registration that has been switched off still cannot be replaced unnamed", async () => {
    // B enabled alerts and then turned them off. B is still using the phone.
    await repo.device(B, PHONE, crypto.encrypt(TOKEN), HASH, true);
    await repo.disableDevice(B, PHONE);
    await expect(
      repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, true),
    ).rejects.toBeInstanceOf(TravelAlertsHeld);
    expect(await devices(), "A is not registered on B's phone").toMatchObject([
      { user_id: B, enabled: false },
    ]);
  });

  it("the normal handover still works after A has been released", async () => {
    await memberWithQueuedAlert(A);
    await repo.releaseDevice(PHONE, HASH, bindingFor(A));
    await repo.replace(B, 0, []);
    await repo.device(B, PHONE, crypto.encrypt(TOKEN), HASH, true, [
      bindingFor(C),
      bindingFor(A),
    ]);
    expect(await devices()).toMatchObject([{ user_id: B, enabled: true }]);
    expect((await repo.get(A)).trips, "A's trips are untouched").toHaveLength(
      1,
    );
  });

  it("a member re-enabling their own alerts needs to name nobody", async () => {
    await repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, true);
    await repo.disableDevice(A, PHONE);
    await repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, true);
    expect(await devices()).toMatchObject([{ user_id: A, enabled: true }]);
  });

  it("the same member on a phone that was given a new device id replaces their own old row", async () => {
    await repo.device(A, "old-device-id", crypto.encrypt(TOKEN), HASH, true);
    await repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, true);
    expect(await devices()).toMatchObject([
      { user_id: A, device_id: PHONE, enabled: true },
    ]);
  });

  it("a new push token on the same phone is not held by anyone", async () => {
    await repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, true);
    const rotated = "ExpoPushToken[synthetic-rotated]";
    await repo.device(B, PHONE, crypto.encrypt(rotated), sha(rotated), true);
    expect(await devices()).toMatchObject([
      { user_id: A, token_hash: HASH },
      { user_id: B, token_hash: sha(rotated) },
    ]);
  });

  it("a refused 'on' does not switch the caller's own older registration on or off", async () => {
    // A has an older row for this phone under a token that has since changed.
    const old = "ExpoPushToken[synthetic-old]";
    await repo.device(A, PHONE, crypto.encrypt(old), sha(old), true);
    await repo.disableDevice(A, PHONE);
    await repo.device(B, PHONE, crypto.encrypt(TOKEN), HASH, true);
    const before = await devices();
    await expect(
      repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, true),
    ).rejects.toBeInstanceOf(TravelAlertsHeld);
    expect(await devices()).toEqual(before);
  });
});
