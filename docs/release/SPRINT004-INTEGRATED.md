# Beta Sprint 004 — integrated verification

**Verdict: HOLD. The combined tree is green offline, but it is not ready to merge as a set and no
outside tester may be invited.**

Recorded 2026-12-28 (UTC). This file is the only thing committed. The combined tree was a temporary,
uncommitted checkout and has been discarded. Nothing was merged, built, deployed or released, and no
setting, flag, secret, workflow, stored record or existing branch was changed.

## 1. Summary

- Pull requests #1464 to #1471 apply together on `main` `f271b676` with **no conflict**. Both edits
  to `social.ts` are present in the combined file.
- Offline, the combined tree passes everything `main` passes: **0 failed tests, 0 files that failed
  to load, 0 type errors**. It adds 608 tests.
- **One real failure exists that this run could not reproduce**: the `db-lane` check on GitHub is red
  on #1466 and #1468. It needs a real database, which was excluded here. See section 5.
- The audit found **two defects in the cold-start cleanup** (#1471) and **three weaknesses in the
  release hold check** (#1471). See sections 7 and 8.
- The release hold check reports HOLD: 3 of 6 scripted gates held, 11 of 11 manual gates unverified.

## 2. Exact commits

Base: `main` `f271b676f0b69d51dcda0fa07d29f7e22735fa35`.

Three of the eight are stacked on another pull request, not on `main`. Each diff was taken against
its own base, so no change was applied twice.

| PR | Head commit | Based on | Files | State |
|---|---|---|---|---|
| #1464 | `0d3fa5ece45a21e533f2d34ab49607ea125cc659` | `main` | 6 | draft |
| #1465 | `e0bed49c77a556fb302e2143b69448d8d48a87d0` | `main` | 12 | draft |
| #1466 | `c6d9b6ae0b764d0fce2114ad7574a2cc6cdb2c3b` | `main` | 18 | draft |
| #1467 | `bd765aa732470d11a5334aeaa353a9a343d4568d` | #1464 | 9 | draft |
| #1468 | `49d31885b78b06aa7b614270799cb62eda595eb0` | #1466 | 15 | draft |
| #1469 | `fbdeaf966836408a3feb4c3606f4ac0bf5be64a4` | #1465 | 8 | draft |
| #1470 | `72c0e0d87e7ebe41ab19f83ea94b9cb95c02ab80` | `main` | 4 | draft |
| #1471 | `9e861091d87f83730021f7014eac6b60fdcb4890` | `main` | 12 | draft |

Every base listed is still the tip it was written against (`git merge-base` equals the base for all
eight).

## 3. How the combined tree was built

1. Two detached checkouts of `f271b676` in a scratch folder: `base` (untouched) and `overlay`.
2. For each pull request, in number order: `git diff --binary <base>...<head>` then
   `git apply --3way` in `overlay`. All eight applied cleanly. No hunk needed a three-way merge.
3. Result: 73 changed files (27 added, 46 modified), none committed.
4. Check: every changed file was compared, by content hash, with the same file at the tip of the
   stack that touched it. 72 of 73 match exactly. The one that differs is `social.ts`, which is
   expected because two stacks edit it.

### `artifacts/api-server/src/routes/aforce/social.ts`

Edited by #1465 and by #1467. Both edits are in the combined file and do not overlap:

- #1465: the import of the alcohol entry policy, and the refusal at the top of `POST /social/drink`
  (403 before the body is read or any state is touched).
- #1467: the import of `presentUserState`, and all seven routes (`activate`, `drink`, `hydrate`,
  `context`, `cruise`, `shield`, `deactivate`) now pass the saved state through it before
  broadcasting and replying.

In `POST /social/drink` the refusal runs first, then the recheck. The suites for both changes pass
in the combined tree (`alcoholEntryRefusal` 21, `clutchStoredRevalidation` 93,
`clutchStateEntitlement` 21).

No pull request touches `eas.json`, any Clerk setting, a workflow, `package.json`, the lockfile,
`governance/TEST-BASELINE.md`, `scoringEngine.ts` or `statusColor.ts`.
`artifacts/aforce-os/featureFlags/flags.ts` is edited by #1464 (17 added lines restricting which
flags the client may write); no flag value is changed.

## 4. Offline method

Every test, type-check and guard ran inside a new network namespace with loopback only:
`unshare -n`, loopback brought up, proxy variables and `DATABASE_URL` / `DB_TESTS` removed. A probe
inside it confirmed DNS fails (`Temporary failure in name resolution`) and outbound connections fail
(`Network is unreachable`). Dependencies were installed beforehand with
`pnpm install --frozen-lockfile`; the lockfile and workspace file were unchanged afterwards.

Node 22.24.0, pnpm 11.1.2, vitest 4.1.4.

## 5. Results against the baseline

Same commands, same machine, `base` then `overlay`.

### Canonical suite

`pnpm exec vitest run --reporter=default --reporter=json` (the command the `tests-baseline` job runs)

| | `main` f271b676 | Combined tree | Change |
|---|---|---|---|
| Exit code | 0 | 0 | |
| Test files run | 952 | 966 | +14 |
| Files passed | 929 | 943 | +14 |
| Files skipped (database lane) | 23 | 23 | 0 |
| Tests | 14,790 | 15,398 | +608 |
| Passed | 14,326 | 14,940 | +614 |
| Expected-fail | 100 | 94 | −6 |
| Skipped | 364 | 364 | 0 |
| **Failed** | **0** | **0** | 0 |
| Files that failed to load | 0 | 0 | 0 |

`node scripts/src/check-test-baseline.mjs` (the CI arbiter, allowance 0 / 0) exits 0 on both
reports.

The +608 is fully accounted for: 602 tests in 14 new files, plus 6 added to three existing files
(`brandTokenLiterals.lock` +1, `providerTokenCrypto` +4, `oneBreath/session` +1). No file lost a
test and no file present on `main` is missing.

The −6 expected-fail are six One Breath tests that #1469 changed from "expected to fail" to
ordinary passing tests: CB9, S1, S2, S3, S4, S8.

New files, all passing:

| File | Tests | PR |
|---|---|---|
| `featureFlags/__tests__/ss01ClientFlagWrites.test.ts` | 18 | #1464 |
| `routes/aforce/__tests__/clutchStateEntitlement.test.ts` | 21 | #1464, #1467 |
| `routes/aforce/__tests__/clutchStoredRevalidation.test.ts` | 93 | #1467 |
| `services/__tests__/alcoholWriteGuard.test.ts` | 22 | #1465 |
| `routes/aforce/__tests__/alcoholEntryRefusal.test.ts` | 21 | #1465 |
| `lib/__tests__/providerTokenLogRedaction.test.ts` | 6 | #1466 |
| `lib/db/.../accountDeletionRawSqlTables.test.ts` | 3 | #1466 |
| `lib/db/.../sprint003AccountIsolation.test.ts` | 9 | #1466, #1468 |
| `lib/db/.../sprint004EmailOwnership.test.ts` | 23 | #1468 |
| `lib/db/.../sprint004ProviderPlaintextFailClosed.test.ts` | 276 | #1468 |
| `services/__tests__/oneBreath/offlineExactlyOnce.test.ts` | 20 | #1469 |
| `utils/__tests__/oneBreath/outbox.test.ts` | 45 | #1469 |
| `lib/__tests__/entitlementPurchaseOwnership.test.ts` | 21 | #1470 |
| `services/__tests__/memberSwitchSprint004.test.ts` | 24 | #1471 |

One Breath sets in the combined tree: CB1–CB14, D1–D9 and S1–S10 all present and passing (526 One
Breath tests, 0 not passing). The Social and One Breath copy guard passes (19).

### Type-checks

The four steps the `typecheck` job runs. All exit 0 on both trees, 0 `error TS` lines.

| Command | `main` | Combined |
|---|---|---|
| `pnpm run typecheck:libs` | 0 | 0 |
| `pnpm --filter @workspace/aforce-os run typecheck` | 0 | 0 |
| `pnpm --filter @workspace/api-server run typecheck` | 0 | 0 |
| `pnpm --filter @workspace/scripts run typecheck` | 0 | 0 |

### Release guard tests

`node --test scripts/release/*.test.mjs`: `main` 627 passed, combined 640 passed, 0 failed. **No
CI job runs these files.** They are outside the vitest include list and only `scripts/nexus` has a
`node --test` step.

### Failures

**Offline: none.**

**On GitHub, not reproducible here: `db-lane` is red on #1466 and #1468.** Read from the job logs,
read-only. Same single failure on both:

```
FAIL artifacts/api-server/src/__tests__/whoopTokenStore.drizzle.test.ts
  > createDrizzleWhoopTokenStoreForUser
  > REGRESSION GUARD — mixed writer modes: keyless write after keyed write leaves enc stale ...
AssertionError: expected 'NEW_AT' to be 'OLD_AT'
Test Files 1 failed | 20 passed (21)    Tests 1 failed | 350 passed (351)
```

Cause: #1466 makes a keyless write clear the encrypted columns
(`accessTokenEnc: null, refreshTokenEnc: null` in `lib/db/src/whoopTokenStore.ts`). The guard test
pins the old behaviour, where the stale encrypted value survives, and says in its own comment that
it exists to "force a conscious decision" when that changes. The change looks intended; the test was
not updated. #1468 inherits it. The same edit was made to the Garmin, Oura and Strava stores.

`db-lane` is not one of the four required checks named in `ci.yml` (typecheck, tests-baseline,
focused-health, governance-drift), so branch protection alone would not stop a merge.

All other checks on all eight heads are green on GitHub, including `integration`.

### Not run

| What | Why |
|---|---|
| Database lane (`pnpm test:db`), 23 files / 364 tests | Needs a real Postgres. Excluded. |
| Integration lane (`pnpm test:integration`), including the test #1470 edits | Needs Docker. Excluded. |
| The DNS check inside `clerkInstancePairing.test.ts` | No resolver offline. The test skips that one check itself and logs it; its other 8 checks pass. |
| `scripts/verify-clerk-pairing.mjs` | Makes a live call with a server secret. Not run. |
| Any device, simulator, emulator or build | Out of scope. |
| Lint, expo-doctor | Not part of this pass; expo-doctor downloads from the network. |

## 6. Clerk pairing configuration

Read from `artifacts/aforce-os/eas.json`. Only key prefixes and the host each key decodes to were
looked at. No secret was present, read or printed.

| Build profile | Inherits | Sign-in key | Clerk instance | API |
|---|---|---|---|---|
| `preview`, `demo`, `demo-simulator` | | test | `moving-ox-89` (development) | production |
| `production` | | test | `moving-ox-89` (development) | production |
| `internal`, `internal-social`, `internal-social-apk` | `production` | test | `moving-ox-89` (development) | production |
| `beta-staging`, `-apk`, `-simulator` | `internal-social` | test | `frank-fly-1178` (development) | candidate-staging |
| `beta-external`, `beta-external-apk` | `production` | test, inherited | `moving-ox-89` (development) | production |

Findings:

1. **Every profile, including the one named `production`, signs in against a Clerk development
   instance.** `beta-external` sets no key of its own and inherits it. This is the known, recorded
   state (`governance/CLERK-PAIRING-STATE.md`) and is correctly blocked.
2. **Both guards block, on `main` and on the combined tree, with identical output.**
   `beta-external-preflight.mjs` exits 1 with `CLERK_TEST_KEY` on both external profiles.
   `clerk-pairing-guard.mjs` exits 1 with 9 findings: `EVIDENCE_MISSING`, plus `CLERK_TEST_KEY` and
   `PAIRING_UNVERIFIED` for each of the four profile and platform pairs.
3. **No server evidence file exists** (`docs/release/evidence/clerk-pairing.json`). None was
   created.
4. **The server side of the pairing is a declared constant, last checked 2026-08-13**, about four
   and a half months ago. `SERVER_CLERK_INSTANCE` in `clerkInstancePairing.test.ts` is typed in by
   hand. Nothing in this pass could confirm what the deployed server uses today.
5. **`clerkInstancePairing.test.ts` covers only `internal`, `preview` and `production`.** The
   `beta-staging` pairing (`frank-fly-1178` against the candidate-staging server) is not asserted by
   that test.
6. None of the eight pull requests changes any of this.

## 7. Cold-start identity (#1471)

Read `services/userScopeCleanup.ts` and `services/deviceArtifactOwner.ts` in the combined tree, then
ran four synthetic probes using the harness from `memberSwitchSprint004.test.ts`. The probes were
not committed.

What works as described: the same member reopening the app keeps their reminders, Live Activity and
WHOOP link; a different member, or no usable record, is swept; a signed-out cold start is swept at
once; the record is written only after the sweep; an unreadable record always sweeps; builds without
per-member storage read and write nothing. The 24 tests in the new suite pass.

Defects found:

| # | Finding | Probe result |
|---|---|---|
| C1 | **A sweep that fails is recorded as done and is never retried.** Each sweep step swallows its own error, the step is still reported as performed, and the phone is then recorded as swept for the new member. If the reminder call fails once on a cold start as member B, member A's reminders stay on the phone for good, because every later launch as B sees "already swept for B". | OS reminder call made to fail: A's 5 reminders left, record says B. Next launch with the OS healthy: still 5 left. Same for the Live Activity: 1 left, record says B. |
| C2 | **A signed-out cold start does not delete the last member's local calendar data.** Signing out inside the app deletes it (founder decision O-2). Reopening already signed out sweeps reminders but leaves `@aforce/calendarPrefs:<member>` and `@aforce/momentPrepared:<member>`, though the record names whose they are. | Cold start signed out: both keys left. In-app sign-out: none left. |
| C3 | By design, a cold start that cannot be verified (offline) destroys nothing, so the last member's reminders can still fire and the Live Activity stays up until an answer arrives. | 5 reminders and 1 Live Activity left; record unchanged. |
| C4 | The record stores the member's id unencrypted under one phone-wide key. Low sensitivity, noted for completeness. | read from source |

C1 also conflicts with the One Breath rule "never show a result that didn't happen": the function
returns a list of actions that includes ones that failed.

Gaps G1 to G14 in `docs/release/SPRINT004-READINESS.md` remain as written. C1 and C2 are not in that
list.

## 8. Release hold gates (#1471)

`node scripts/release/release-hold.mjs` on the combined tree: **exit 1, HOLD**. The script does not
exist on `main`.

| Gate | Result |
|---|---|
| `PREFLIGHT` | HELD |
| `CLERK_PAIRING` | HELD |
| `ENV_FILES` | clear |
| `SUBMIT_ROUTE` | clear |
| `ISOLATION_MARKER` | clear |
| `CHECKLIST` | HELD, 32 open boxes |
| 11 manual gates | all NOT VERIFIED |

Confirmed by probe: an unknown flag exits 2; an unreadable root exits 2; with every scripted gate
clear it exits 0 but still reports `released: false` and all 11 manual gates unverified. There is no
override flag.

Weaknesses found:

| # | Finding | Evidence |
|---|---|---|
| H1 | **`SUBMIT_ROUTE` checks the route's name only.** `eas.json` has a `submit.production` route, and `beta-external` inherits from `production`. EAS lets any finished build be submitted through any submit profile, so the existing route can carry an external build to the store while this gate reads clear. | Gate is clear today with submit keys `["production"]`. |
| H2 | **A new profile that inherits from `beta-external` is examined by nothing.** The preflight and pairing guard check two fixed names. `ISOLATION_MARKER` looks only at profiles that set the marker themselves. | Synthetic `partner-pilot` extending `beta-external`: 0 marker findings, not mentioned by the preflight. |
| H3 | **`CHECKLIST` counts only `- [ ]` boxes.** `* [ ]`, `1. [ ]` and quoted boxes are not counted. Today's count of 32 is correct (every open box in the checklist uses the dash form), so this matters only if the file's style changes. | Probe: of 5 open-box styles, only the 2 dash forms were counted. |
| H4 | The guard tests are not run by any CI job (section 5). | `ci.yml`, `nexus.yml` |
| H5 | `--root` and `--evidence` point the check at another folder or file. Not an override of the committed tree, but an exit 0 is only meaningful when run without them. | source |

## 9. Manual blockers

None of these can be cleared by a script or by this pass.

1. Production Clerk: the server must validate against a production instance, with fresh evidence
   from the deployed service, and the external profiles must carry a live key.
2. Database lane and integration lane on the combined tree (section 5).
3. Everything on a physical device. Nothing in Sprint 004 has run on one. In particular the
   reminder and WHOOP sweep fix in #1471 rests on a compiler argument (readiness gap G1).
4. Two-account, one-iPhone member-switch pass.
5. One Breath: the emulator captures beside the prototype screenshots required by the project rules
   were not made for #1469, and the two-investor-call test is open.
6. Server denial matrix D1–D15 observed as an outside tester.
7. HydroScan and Travel verification.
8. Circle moderation decision.
9. Monitoring owner and rehearsed rollback.
10. Independent Codex review.
11. The 32 open boxes in `governance/BETA-RELEASE-CHECKLIST.md`.
12. Release authorization by both founders.

## 10. Decisions

Made in this pass:

- The stacked pull requests were diffed against their own bases, not against `main`.
- `social.ts` was combined by applying both diffs; neither edit was altered.
- The CI `db-lane` logs were read from GitHub because the failure cannot be reproduced offline.
- No code was changed to address any finding.

Needed from the founders or reviewers:

| # | Decision |
|---|---|
| D1 | `whoopTokenStore.drizzle.test.ts` guard: confirm the new behaviour (a keyless write clears the encrypted columns) and update the guard in #1466, or revert the store change. Until then #1466 and #1468 should not merge. |
| D2 | Whether `db-lane` becomes a required check. |
| D3 | C1: should a failed sweep leave the record unwritten so it is retried? |
| D4 | C2: should a signed-out cold start delete the recorded member's local calendar data, to match O-2? |
| D5 | H1: remove or rename `submit.production`, or have the gate hold on any submit route. This touches publishing configuration, which is off-limits without approval. |
| D6 | H2 and H3: widen the guards to every profile that descends from `beta-external` and to every open-box form. |
| D7 | H4: add the release guard tests to CI. This is a workflow change. |
| D8 | Merge order. The stacks are #1464 → #1467, #1465 → #1469, #1466 → #1468. #1470 and #1471 are independent. |

## 11. Gaps in this verification

- The database and integration lanes were not run on the combined tree. The one known red check
  lives there.
- The combined tree was verified once. If any head moves, section 2 no longer describes it.
- The audits in sections 6 to 8 were of configuration and source, with synthetic probes. No deployed
  value was read.
- Code review of the eight diffs beyond the audited areas was not part of this pass.
- Lint was not run.
