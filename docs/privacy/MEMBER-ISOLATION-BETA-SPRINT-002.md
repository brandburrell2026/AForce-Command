# Member isolation in the external beta — Beta Sprint 002

Status: implemented on a branch from `main` `0dfda3f`. Tested offline with synthetic data only.
**Not run on a device, not built, not deployed.** No production default, flag default, secret,
permission, workflow or database was changed. No stored record is migrated, copied or deleted.

## What changed

Sprint 001 left one release blocker (stop-ship RA-N2): with `per_user_storage_isolation_enabled`
off, everyone on a handset shares one set of device keys, so member B sees what member A saved.

This sprint closes it **for the external beta builds only**:

| Piece | File | What it does |
|---|---|---|
| Build marker | `artifacts/aforce-os/eas.json` | `beta-external` sets `EXPO_PUBLIC_BETA_EXTERNAL=1`. `beta-external-apk` inherits it. No other profile has it. |
| Enforcement | `artifacts/aforce-os/services/userScope.ts` | A build with the marker starts with isolation on at module load — before React mounts, before flags are read, before Clerk answers. `setScopeIsolationEnabled(false)` is ignored in such a build. |
| Stale-read fix | `artifacts/aforce-os/services/scopedStorage.ts` | See "Stale read" below. Applies to every build. |
| Release gate | `scripts/release/beta-external-preflight.mjs` | The marker is required and must be exactly `'1'` (`REQUIRED_ENV_MISSING`, `REQUIRED_ENV_VALUE`). |

`DEFAULT_FLAGS.per_user_storage_isolation_enabled` is still `false`. A build without the marker
(production, internal, preview, demo, staging) resolves keys exactly as before.

### What a tester gets

- Each member's Moments, calendar preferences, analytics-consent record, subscription cache and
  the rest of the scoped keys live under `<key>:<memberId>` (secure store: `<key>.<memberId>`).
- Before Clerk answers, a read waits (at most 8 s) and then uses the member's key. If identity
  cannot be established the read or write fails. Signed out, reads are empty and writes are dropped.
  In no state does the build fall back to a shared key.
- Because isolation is on, the existing flag-on sign-out pipeline also runs in this build:
  reminders cancelled, the WHOOP token wiped, and the departing member's calendar preferences and
  prepared-Moment cache deleted at sign-out (founder decision DR-011).

### Data already on the handset

Bytes under the old shared keys are handled by the existing quarantine (#987, DR-016). If any are
present the device is marked (`aforce.namespaceMigration.quarantined = '1'`, no member id) and the
bytes stay where they are. They are not assigned to anyone, not copied and not deleted, and no
member can read them through the storage facade. There is no recovery path yet.

Consequence: a tester who used an earlier shared-key build on the same handset starts this build
with empty device-local data.

## Stale read (found during this sprint, fixed)

`scopedStorage.getItem` bound the key when the read was issued but captured the scope one
microtask later. If the account changed in the same synchronous block that issued the read, the
key stayed A's, the capture was taken under B, the check compared B with B, and the read returned
A's value. The key and the capture are now taken in one synchronous step (`bindKey`), for both
the AsyncStorage and secure-store reads. Writes are unchanged: a write A issued still lands under A.

## Evidence

Commands, run from the repository root:

```bash
npx vitest run artifacts/aforce-os/services/__tests__/externalBetaMemberIsolation.test.ts
```

45 passed. Uses the real state machine and the real storage facade, booted with the environment
the committed `beta-external` profile resolves to. Covers:

- the marker is on the two external profiles and nowhere else; the default flag is off;
- production is unchanged (bare keys, flag still switches isolation on and off);
- both external profiles: on at boot, cannot be lowered, pending rather than bare before Clerk
  answers, fail rather than bare when identity never resolves, empty when signed out;
- bare `@aforce/moments`, `@aforce/calendarPrefs`, `@aforce/analytics-consent`,
  `aforce.subscription`: not readable, not assigned, not copied, not deleted;
- A → restart → B → restart → A → restart → B, A → sign out → B, A → B with a read in flight;
- the stale-read regression (AsyncStorage, secure store, sign-out, and a build without the marker).

Each load-bearing line was reverted to confirm the suite notices:

| Reverted | Result |
|---|---|
| isolation not on at module load | 25 of 41 failed |
| flag allowed to lower enforcement | 2 of 41 failed |
| scope captured after an await in the facade | 4 of 45 failed |

```bash
node --test scripts/release/beta-external-preflight.test.mjs
```

416 passed. The committed `eas.json` is still **BLOCKED** for both profiles for the same single
reason as before (`CLERK_TEST_KEY`); the marker adds no finding.

```bash
npx vitest run
```

947 files: 923 passed, 23 skipped, 1 failed. 14,205 tests passed. The one failure is
`lib/__tests__/clerkInstancePairing.test.ts` "the paired instance resolves in DNS", which makes a
live DNS lookup the sandbox blocks. It fails the same way without this change.

Type-check (`tsc -p artifacts/aforce-os/tsconfig.json --noEmit`) does not run clean in the sandbox
because the workspace libraries are not built there; it reports no error in any file this branch
touches. Lint was not run.

## QA plan — two accounts, one iPhone, TestFlight

Run on a `beta-external` build installed from TestFlight. This is the first time the change runs
on a device, so step 1 matters most.

**Before you start**

- One iPhone. Two tester accounts, **A** and **B**, that have never shared data.
- Delete any earlier AForce build from the phone first (clean install). The upgrade case is run
  separately in part 5.
- Record build number, iOS version and date. Screenshot every "expect" below.

**Part 1 — the build is the isolated one**

| # | Do | Expect |
|---|---|---|
| 1.1 | Install, open, sign in as A. Save a Moment. Set a calendar preference. Answer the analytics prompt. | All saved; visible after leaving and returning to each screen. |
| 1.2 | Sign out. Sign in as B. | **None** of A's Moment, calendar preference or consent answer is shown. B is asked the analytics question fresh. If any of A's data appears, stop: the marker did not reach the binary. |

**Part 2 — A and B stay apart**

| # | Do | Expect |
|---|---|---|
| 2.1 | As B, save a different Moment and a different calendar preference. Answer the analytics prompt differently from A. | Saved. |
| 2.2 | Sign out, sign in as A. | A's Moment is back. B's is not shown. A's calendar preference is reset (deleted at A's sign-out by design). |
| 2.3 | Sign out, sign in as B. | B's Moment is back. A's is not shown. |
| 2.4 | Subscription: if A and B differ in plan, check what each sees. | Each sees only their own state, including in the first seconds after sign-in. |

**Part 3 — restarts**

| # | Do | Expect |
|---|---|---|
| 3.1 | As A, force-quit. Reopen. | A's data, no flash of empty-then-filled that lasts more than a moment, no flash of B's data. |
| 3.2 | As A, sign out, force-quit. Reopen, sign in as B. | Only B's data, from the first frame after sign-in. |
| 3.3 | As B, force-quit while signed in. Reopen in Airplane Mode. | The app either shows B's data or says it cannot confirm who is signed in. It never shows A's data. |
| 3.4 | Turn Airplane Mode off, retry. | B's data. |
| 3.5 | Restart the phone. Open the app. | Same as 3.1 for whoever was signed in. |

**Part 4 — reminders and leftovers**

| # | Do | Expect |
|---|---|---|
| 4.1 | As A, save a Moment that schedules a reminder soon. Sign out, sign in as B, wait past the time. | No reminder with A's Moment fires for B. |
| 4.2 | As A, save a Moment with a reminder, force-quit, reopen as A, wait. | A's reminder still fires. (Reminders are cancelled and rebuilt at each launch in this build; this checks the rebuild.) |
| 4.3 | As B, look through Home, Moments, Profile, settings, cart and onboarding. | Note anything of A's. Known shared items are listed under "Gaps". |

**Part 5 — upgrade from an older build (only if a tester has one)**

| # | Do | Expect |
|---|---|---|
| 5.1 | On a phone with an earlier build and saved data, update to this build and sign in as the same member. | Device-local data (Moments, preferences) starts empty. Server-backed data (profile, score, history) is present. Record what is missing. |
| 5.2 | Sign in as a different member. | None of the earlier member's data. |

**Pass** = every expectation in parts 1–4 holds on a clean install. Any appearance of one member's
data in the other's session is a fail and blocks the external beta.

## Gaps

| # | Gap |
|---|---|
| 1 | **Not verified on a device.** Whether the marker is inlined into the binary is by the repo's existing convention for `process.env['EXPO_PUBLIC_…']`; part 1 of the QA plan is the proof. If it is not inlined the build silently behaves as a shared-key build. |
| 2 | **The external beta is still blocked from release** by the preflight (`CLERK_TEST_KEY`, inherited from `production`). Unchanged by this sprint. |
| 3 | **No recovery for quarantined data.** A member upgrading from a shared-key build cannot get their old device-local data back, and nothing tells them why it is gone. |
| 4 | **Keys that do not go through the scoped facade stay shared**: `aforce.hasCompletedOnboarding` (B can skip onboarding because A finished it), the cart (W2-N4), `@aforce/devMode`, pre-auth activation keys. Unchanged from Sprint 001. |
| 5 | **Cold-launch cleanup.** With isolation on, the first sign-in answer of every launch runs the flag-on cleanup: reminders are cancelled (and rebuilt by the Moments sync) and the WHOOP token is wiped. WHOOP is off by default; if it is enabled for the beta, members would have to re-link each launch. `userScopeCleanup.ts` was outside this sprint. QA 4.2 checks the reminder rebuild. |
| 6 | **The feature flag in the app store still reads `false` in this build.** Only `ClerkAuthBridge` reads it today and everything else asks `isScopeIsolationEnabled()`. New code that reads the flag directly would disagree with the storage layer. |
| 7 | **The quarantine marker covers the keys in `MIGRATED_GLOBAL_KEYS` only.** A shared key outside that list is still unreadable through the facade in this build, but its presence is not recorded. |
| 8 | **Stop-ship register not updated.** RA-N2 in `governance/AFORCE_OS_STOP_SHIP_REGISTER.md` still reads as open for all builds; it is a governance document and was left for the founders. |
| 9 | **Preflight touched.** The sprint brief named `userScope`, flags and the `eas.json` marker. The preflight's pinned test would have failed on an unknown variable, so the marker was added to its policy as required. `featureFlags/flags.ts` did not need a change. |
| 10 | Live Activity, widgets and Health data were not audited for cross-member state (carried from Sprint 001). |
| 11 | Lint not run; type-check not clean in the sandbox for unrelated reasons (see Evidence). |
