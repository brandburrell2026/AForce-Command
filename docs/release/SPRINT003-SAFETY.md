# Beta Sprint 003: safety audit against M64

Base: `main` at `f271b67`. Branch: `claude/keen-clarke-tgownl`. Date: 2026-12-28.

Scope: stop-ship SS-05 and SS-26 (alcohol, blood-alcohol estimate, age controls), then the M64 items for One Breath, health integrations, Clerk and physical TestFlight acceptance.

Everything here was done offline with synthetic local data. Nothing was built, deployed or switched on. No production system, database, secret or live service was touched, with one exception noted under [Commands and results](#commands-and-results).

**M64 verdict: FAIL.** The beta is not ready for outside testers. Two code gaps in SS-26 are closed on this branch; the remaining blockers need founder decisions, counsel, a production Clerk instance and device runs.

## Verdicts

| M64 item | Verdict | Why |
|---|---|---|
| SS-05: no blood-alcohol estimate, impairment grade or driving instruction | PASS WITH CONDITIONS | Removed and locked by 34 tests. Counsel has not confirmed the one remaining disclaimer. No device run. |
| SS-26: alcohol without an age check | PASS WITH CONDITIONS | The server and the app's write path now refuse alcohol (this branch). No age or regional check exists, so alcohol must stay off. Not deployed, not run on a device. |
| One Breath two-investor-call test | NOT VERIFIED | Founder-run device test. 11 scripted scenarios are still unbuilt. |
| Health integrations on representative devices | NOT VERIFIED | Apple Health reads are switched off in every build. Samsung has no code. WHOOP has no device evidence. |
| Production Clerk instance | BLOCKED | The external profiles inherit a development sign-in key, and no server pairing evidence exists. |
| Physical TestFlight acceptance | NOT VERIFIED | No build exists and none may be made while Clerk is blocked. Plan below. |

## What changed on this branch

Both changes close the same hole: the alcohol restriction lived only in the pickers, so any other path could still send and store an alcohol entry.

1. **The server refuses alcohol entries.** `POST /api/aforce/drinks` with category `alcohol`, and every `POST /api/aforce/social/drink`, now answer 403 `alcohol_entry_unavailable` before any member state is read or written. The rule is one pure function, `artifacts/api-server/src/lib/alcoholEntryPolicy.ts`. It accepts only when `NODE_ENV` is exactly `development` or `test`. There is no operator switch, because M64 says this item must be fixed and cannot be accepted in writing.
2. **The app refuses before sending.** `postRecordedDrink` and `postSocialDrink` in `artifacts/aforce-os/services/realApi.ts` check the build first. In a store or external-beta build they throw without making a request. The refusal counts as definitive, so One Breath and the scan screens say "Not logged. Nothing was saved" instead of "may not have saved".

Three stale code comments that still described blood-alcohol maths were corrected. No behaviour changed there.

**Consequence the founders need to know before merging:** once deployed, internal TestFlight builds lose alcohol logging too, because they share the production server. The app still offers it in internal builds and the server will answer 403. If Night Out testing needs alcohol entries, that needs a non-production server, or the eligibility check has to be built.

## SS-05 audit

Current state matches the register row.

- No source file computes or names the estimate, the impairment levels or the transport prompt. The deleted modules stay deleted. All 11 language files are clean.
- Locked by `services/__tests__/noImpairmentEstimate.test.ts` (34 tests, passing).

Remaining:

- `social.not_legal_medical` still tells the member not to drive. Founder decision 2026-12-10 kept it. Counsel has not confirmed the wording.
- `sex` and `ateRecently` are still stored on the Social session. Nothing reads them.
- Comments in `data/alcoholDrinks.ts` and `types/socialMode.ts` (`timeToClearMinutes`) still mention the old maths. The field now carries time since the session ended. Renaming it touches `RecoveryModeCard`, so it was left.

## SS-26 audit

| Path | Before | Now |
|---|---|---|
| Drink picker, search, Smart Capture, label reader | Hidden in store builds | Unchanged |
| Scan screens and Hydration screen writing to `/drinks` | No check at the write | Refused in the app and on the server |
| One Breath, scanned alcohol product then "Log it" | Would have been stored | Refused in the app and on the server |
| One Breath, spoken ("had two beers") | Answers "not counted", logs nothing | Unchanged |
| `POST /social/drink` (legacy Social sheet, Profile demo rows; internal builds only) | Accepted from any signed-in member | Refused on the server; refused in the app outside internal builds |
| Hand-written request to either route | Accepted | 403 |
| Scored water rail `/intake` | Has no alcohol type | Unchanged, now asserted |

Remaining:

- **No age or regional check exists anywhere.** Onboarding stores a birth year only. The Moment "private context" line (`services/momentSafetyContext.ts`) is a session-only self-attestation, and no build configures it. A test now fails if any build profile starts to.
- A member can still save a `custom` drink and type "beer" as its name. It is stored as a plain label with no alcohol handling. Free text cannot be policed by category.
- Alcohol rows saved before this change stay in `aforce_recorded_drinks` and are still returned to their owner.
- `routes/smartCapture.ts` can still label a photo as alcohol. It stores nothing, and the app will not log it.
- The stop-ship register row for SS-26 is not updated here. Suggested wording once this merges: "Server and app write path refuse alcohol (Sprint 003). Still no age or region check. Not deployed, not run on a device."

## One Breath audit (no code changed)

One Breath rules require approval before code changes, so this is audit only.

- Scripted set: CB1–CB14, D1–D9, S1–S10 and the phrasing set all run. 36 pass in `conversation.test.ts`, 13 in `phrasing.test.ts`.
- **11 scenarios are marked not built** (`it.fails`): CB2, CB9, CB11, S1, S2, S3, S4, S5, S6, S8, S9. Eight of those are Social, which stays internal by founder decision 2026-12-10. CB2 (follow-up answers from the plan) and CB11 (learning off creates no lesson) are in the external beta's path and need a ruling: build them, or record them as out of beta scope.
- The two-investor-call test (B-OB12) is NOT VERIFIED. It can only be run by a founder on a device.
- No emulator captures were taken this sprint. Side-by-side comparison with the prototype is still owed.

## Health audit (no code changed)

- **Apple Health:** the external profile sets the build capability, and the native module and entitlement are present. `healthkit_native_enabled` is `false` in both flag sets, so no build reads Apple Health today. Device proof is impossible until a founder decides to switch it on.
- **Samsung Health:** modelled through Health Connect in the source matrix. No verified code path.
- **WHOOP:** server token store and fetch worker exist. No device evidence. Token plaintext clearing is still off in production (SS-03).
- M64 names all three. None is verified. Either the beta scope narrows in writing to what is real, or these block.

## Clerk audit (no code changed)

Both offline guards say do not build:

- `clerk-pairing-guard.mjs`: BLOCKED, 9 findings. Every external binary inherits a development sign-in key from `production`, and no server pairing evidence was supplied.
- `beta-external-preflight.mjs`: BLOCKED, 2 findings, same cause.

Needed, all founder-owned: a production Clerk instance, its DNS record, the server moved to it, the publishable key in the `production` profile, and the evidence file described in `CLERK-PAIRING-CHECKLIST.md`.

## Device acceptance plan

Nothing below can start until both guards exit 0. Record every step as PASS, FAIL or NOT RUN with the build number, device, OS version and a screenshot or screen recording. Use an outside-tester account with no founder, admin or trainer role.

**Devices:** one current iPhone and one iPhone two iOS versions back (TestFlight, `beta-external`); one Samsung Galaxy and one Pixel (`beta-external-apk`).

**A. Sign-in (Clerk)**

1. Fresh install, sign up, force-quit, reopen: still signed in, no black screen.
2. Sign out, sign in as a second account: none of the first account's data is visible.
3. Airplane mode at launch: the app opens and says it is offline.

**B. Prohibited features stay out of reach (SS-05, SS-26, SS-01)**

4. Profile has no Developer tab. Opening `/social-legacy` by deep link lands on Protocol.
5. Add Drink: no alcohol category. Search "beer", "wine", "cocktail", "hard seltzer": no alcohol result.
6. Scan a beer or wine barcode in HydroScan and in One Breath: nothing is logged, and the screen does not say "Logged".
7. One Breath, say "I had two beers": the answer is "Alcohol isn't counted toward HydroState, so nothing was logged", with no pointer to Social.
8. Change the device language to each of the 11 languages and open the Recovery Mode paywall: no blood-alcohol number, no impairment level, one driving sentence only.
9. With the tester's token, send by hand `POST /api/aforce/drinks` with category `alcohol` and `POST /api/aforce/social/drink` with type `beer`: both 403 `alcohol_entry_unavailable`. Then `GET /api/aforce/drinks`: no new row. Add these as D-rows to the server denial matrix in `BETA-EXTERNAL-PREFLIGHT.md`.

**C. One Breath two-investor-call test**

10. Call one: speak a Moment ("lift tomorrow at 6:30 in the morning"), hear the read-back, seal it. It appears once.
11. Call two: change the time by voice. The read-back states the exact consequences of the new seal. Seal. Still one Moment, at the new time.
12. Repeat 10 and 11 with the network dropped during the seal: no duplicate, and the screen never claims a save that did not happen.
13. Log water by voice, then Undo: HydroState moves once and returns.

**D. Health**

14. Apple Health: the permission sheet appears once, sleep and workouts from the last 24 hours appear with their source named, revoking in Settings stops new reads, and denying leaves the app usable. (Blocked until the flag decision.)
15. WHOOP: connect, see recovery data with its source, disconnect, confirm it is gone.
16. Samsung through Health Connect: same as 14, on the Galaxy. (Blocked: no code.)

**E. Account**

17. Delete account in the app: sign-in fails afterwards. (Blocked: SS-04 full deletion is switched off.)

## Commands and results

Run from the repository root after `pnpm install --frozen-lockfile --ignore-scripts`.

| Command | Result |
|---|---|
| `npx vitest run artifacts/api-server/src/routes/aforce/__tests__/alcoholEntryRefusal.test.ts` | 21 passed (new) |
| `npx vitest run artifacts/aforce-os/services/__tests__/alcoholWriteGuard.test.ts` | 22 passed (new) |
| `npx vitest run artifacts/aforce-os/services/__tests__/noImpairmentEstimate.test.ts` | 34 passed |
| `npx vitest run artifacts/aforce-os/utils/__tests__/drinkAvailability.test.ts` | 14 passed |
| `npx vitest run artifacts/aforce-os/utils/__tests__/oneBreath` | all files pass; 11 scenarios expected-fail (not built) |
| `npx vitest run` (whole repository) | 14,368 passed, 1 failed, 100 expected-fail, 364 skipped |
| `pnpm run typecheck:libs`, then `tsc --noEmit` in `artifacts/api-server` and `artifacts/aforce-os` | clean |
| `node --test scripts/release/*.test.mjs` | 627 passed |
| `node scripts/release/clerk-pairing-guard.mjs` | exit 1, BLOCKED (expected) |
| `node scripts/release/beta-external-preflight.mjs` | exit 1, BLOCKED (expected) |

The one failure is `artifacts/aforce-os/lib/__tests__/clerkInstancePairing.test.ts`, "the paired instance resolves in DNS". It is an existing test, untouched by this branch, and it performs a real DNS lookup. In this sandbox the lookup came back as not found. That may be the sandbox's resolver and not the real record, so it is unverified either way. It is also the only step in this sprint that reached outside the machine.

## Files changed

- `artifacts/api-server/src/lib/alcoholEntryPolicy.ts` (new)
- `artifacts/api-server/src/routes/aforce/recordedDrinks.ts`
- `artifacts/api-server/src/routes/aforce/social.ts`
- `artifacts/api-server/src/routes/aforce/__tests__/alcoholEntryRefusal.test.ts` (new)
- `artifacts/aforce-os/utils/hydration/drinkAvailability.ts`
- `artifacts/aforce-os/services/drinkLogIdempotency.ts`
- `artifacts/aforce-os/services/realApi.ts`
- `artifacts/aforce-os/services/__tests__/alcoholWriteGuard.test.ts` (new)
- `artifacts/aforce-os/components/profile/ProfileScreenV2.tsx`, `types/socialMode.ts`, `store/app/types.ts` (comments only)
- `docs/release/SPRINT003-SAFETY.md` (new)

## Decisions needed

1. Accept that internal builds lose alcohol logging on the production server, or stand up a non-production server for Night Out testing.
2. Counsel sign-off on `social.not_legal_medical`.
3. CB2 and CB11: build before beta, or record as out of scope.
4. Health scope for the beta: switch Apple Health on and prove it, or narrow M64's list in writing.
5. Production Clerk instance and pairing evidence.
