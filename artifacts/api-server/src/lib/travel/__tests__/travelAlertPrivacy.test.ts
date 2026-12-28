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
  travelAlertRefInput,
  type TravelSnapshot,
  type TravelTrip,
} from "@workspace/api-zod";
import { TravelRepository } from "../repository";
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
async function memberWithQueuedAlert(member: string) {
  await repo.replace(member, 0, [trip]);
  await repo.device(member, PHONE, crypto.encrypt(TOKEN), HASH, true);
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
  it("exactly five fields, and none of them is the member, a digest of the member, the trip or the leg", async () => {
    await memberWithQueuedAlert(A);
    const [sent] = await monitorPass([A]);

    expect(Object.keys(sent).sort()).toEqual([
      "body",
      "data",
      "sound",
      "title",
      "to",
    ]);
    expect(Object.keys(sent.data).sort()).toEqual([
      "binding",
      "eventId",
      "kind",
      "ref",
      "v",
    ]);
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
    ])
      expect(wire, `must not contain ${secret}`).not.toContain(secret);
    expect(sent.data).not.toHaveProperty("ownerHash");
    expect(sent.title).toBe("AForce Travel");
    expect(sent.body).toBe(
      "Travel update available. Open AForce to review your journey.",
    );
    // MUTATION: put `ownerHash: travelDigest(job.user_id)` back → the strict
    // schema in monitor.ts rejects the send and this alert is never sent.
  });

  it("the two digests are the ones the phone recomputes", async () => {
    await memberWithQueuedAlert(A);
    const [sent] = await monitorPass([A]);
    expect(sent.data.binding).toBe(bindingFor(A));
    expect(sent.data.binding).not.toBe(bindingFor(B));
    expect(sent.data.ref).toBe(
      sha(travelAlertRefInput(PHONE, trip.id, trip.legs[0].id)),
    );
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
  it("B enabling alerts takes the phone over from A", async () => {
    await memberWithQueuedAlert(A);
    await repo.replace(B, 0, []);
    await repo.device(B, PHONE, crypto.encrypt(TOKEN), HASH, true);
    expect(await devices()).toMatchObject([{ user_id: B, enabled: true }]);
    expect(await monitorPass([A, B]), "A's queued alert is gone").toEqual([]);
  });

  it("A's late 'off' does not erase B (reported reproduction)", async () => {
    const oldCipher = crypto.encrypt(TOKEN);
    const newCipher = crypto.encrypt(TOKEN);
    await repo.device(A, PHONE, oldCipher, HASH, true);
    await repo.device(B, PHONE, newCipher, HASH, true);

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
    await repo.device(B, PHONE, crypto.encrypt(TOKEN), HASH, true);
    await repo.disableDevice(A, PHONE);
    expect(await devices()).toMatchObject([{ user_id: B, enabled: true }]);
  });

  it("A's late release from the phone does not switch B off", async () => {
    await repo.device(A, PHONE, crypto.encrypt(TOKEN), HASH, true);
    await memberWithQueuedAlert(B);
    await repo.releaseDevice(PHONE, HASH, bindingFor(A));
    expect(await devices()).toMatchObject([{ user_id: B, enabled: true }]);
    expect(await monitorPass([A, B])).toHaveLength(1);
  });
});
