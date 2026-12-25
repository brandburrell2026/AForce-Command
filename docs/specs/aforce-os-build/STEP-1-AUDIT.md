# Step 1 audit: FEATURES.md checked against the code

**Date:** 24 December 2026
**Checked against:** `origin/main` at `cc1e3259` (15 Dec 2026, PR #1413)
**Method:** code, routes, flags and test files were read. No app code was changed. No test suite was run and nothing was run on a phone, so "test exists" means the file and case exist, not that it passes today.
**Status:** audit only. Nothing here approves a feature.

`APP/` is `artifacts/aforce-os`. `API/` is `artifacts/api-server`.

## How gating really works

The package assumes one flag per feature. The repo has four separate gates, and several rows are wrong because of that.

| Gate | Where | What it controls |
|---|---|---|
| Client flags | `APP/featureFlags/flags.ts` (`DEFAULT_FLAGS`, line 13) | Presentation only. The server has no copy of these flags |
| Internal TestFlight overlay | `APP/featureFlags/internalTestflightOverlay.ts`, when `EXPO_PUBLIC_INTERNAL_TESTFLIGHT=true` | Turns 13 flags on, including Concierge, HydroScan scan, travel, gentle hydration, SkinIA and the environment screen |
| Build capabilities | `APP/featureFlags/buildCapabilities.ts`, set per profile in `APP/eas.json` | One Breath conversation, Remembers, Replay and the Moments-first Home. `production` sets none. `beta-external` sets Moments-first, preparation preview, travel, Apple Health and HydroScan film |
| Server env switches | `ACCOUNT_FULL_DELETION_ENABLED`, `CIRCLE_MEMBERSHIP_ENABLED`, `AFORCE_TRAVEL_*`, `SKINIA_INTERNAL_TEST_*`, provider OAuth credentials, `kill.*` | The only server-side enforcement. Deployment values cannot be read from the repo |

## Findings that need a founder before anything else

1. **Circle membership is live with no block or report.** The Circles tab is in the bottom bar (`APP/app/(tabs)/competition.tsx` → `CircleScreenV4` → `CircleMembersPanel`) and mounts invite, accept and remove with no flag check. `circle_membership_enabled` is read only by `CircleScreenV3`, which no member route uses. The server defaults to on (`API/src/lib/circleMembership.ts:17`, `CIRCLE_MEMBERSHIP_ENABLED !== "false"`). No block or report endpoint exists. Score and state sharing is retired (410), so what is exposed is membership and Moment title and time shares. The stop-ship register's SS-08 row says invitations return 503, which holds only if the deployment sets the variable to `false`.
2. **Performance Age is on.** `performance_age_enabled` is read by no code. Performance Age renders on `/weekly-report` behind `editorial_weekly_enabled` and `weekly_v3_dashboard_enabled`, both `true`. The package gates it on science approval.
3. **F-V2 conflicts with two locked rules.** `skiniaPhase1Policy.test.ts` pins `UNDER_EYE_FATIGUE` as a prohibited observation, and images are never stored. "Changes over time" needs both reversed.
4. **One-tap seal is pinned out by a test** (`oneBreathCapture.test.ts:110`). F-L5's "one-tap option" needs a ruling.
5. **"What changed since you sealed" is pinned out by a test** (`homeMomentCards.test.ts:45`). F-L7 asks for it.
6. **Three sets of plan names.** Code: Core and AForce Command launched, 13 plans defined. Prototype: Free, Performance+, Elite. Directive: OS Core, OS Performance.
7. **Four coaches already exist in code** as Rock, BB, Surge and Sage (`APP/services/voiceCatalog.ts`, `API/src/lib/concierge/prompt.ts:22`). Replacing them with Rock, B, Ava and Zen is a code change as well as a directive change.
8. **"NEXUS" already has a meaning.** The directive (M1) uses it for the engineering system. F-I10 uses it for a member-plan view.

## Dispositions

From the directive, M9: KEEP, UPGRADE, COMBINE, REUSE, DEFER, REJECT. "Founder" means it stops for Brandon and Julius.

Confidence: **V** = verified by reading the code. **G** = part of the row is a guess, named in the note.

### Wave 1. Safety and account basics

| ID | Package said | Actually | Gate today | Data | Proving test | Disposition | Conf |
|---|---|---|---|---|---|---|---|
| F-S1 | Partial | Partial. "988" appears nowhere in APP or API. No emergency directory, only a 911/112/999 picker in `MomentPreparationScreen.tsx`. Store members have no Concierge. A second detector exists in `decisionGuard.ts` (`evaluateMomentSafety`) | Concierge UI: `ai_concierge_enabled` false, on in internal TestFlight. Urgent reply is exempt from the daily cap and kill switch | Real, fixed copy | `conciergeUrgent.test.ts`, `safetyRegression.*.test.ts`, `entryPoints.test.ts` | UPGRADE, needs reviewed wording | V. Suite counts (49 of 138 pass, 89 expected failures) are from its README |
| F-S2 | Partial | Partial. The rule fires only when a medical word and a day or activity word are both present | Build capability (One Breath) | Real | `conversation.test.ts` CB14 | UPGRADE, clinical review | V |
| F-S3 | Removed on purpose | Partial. The estimate is removed, but a help-getting-home gate exists: ride, contact someone, stay, emergency (`openPlan.ts`, `MomentPreparationScreen.tsx:2372`) | Build capability, plus `EXPO_PUBLIC_SOCIAL_V04` | Real | `noImpairmentEstimate.test.ts` | KEEP, counsel to confirm | V |
| F-S4 | Partial | Partial. A minimum-age and region self-attestation exists (`momentSafetyContext.ts`) but no build profile sets its policy, so it is inactive. The server accepts `alcohol` from any signed-in member | Build context only, no server check | Real | `drinkAvailability.test.ts`, `momentSafetyContext.test.ts` | UPGRADE, Founder and counsel | V |
| F-S5 | Partial | Deletion is built and off behind the server switch `ACCOUNT_FULL_DELETION_ENABLED`, set nowhere in the repo. No data export existed at the audit. Updated 24 Dec: the server export is built and off behind `ACCOUNT_DATA_EXPORT_ENABLED` (`routes/accountExport.ts`, `lib/db/src/accountExportRegistry.ts`); the app row is not built | Server switch | Real | `fullAccountDeletionEndpoint.test.ts`, `accountDeletionExecutor.test.ts`, `deleteAccountScreen.render.test.tsx` | KEEP deletion, Founder to switch on. UPGRADE: build export | V |
| F-S6 | Missing | Block and report missing. Remove and mute exist | n/a | n/a | none | UPGRADE, urgent: see finding 1 | V |

### Wave 2. The core loop

| ID | Package said | Actually | Gate today | Data | Proving test | Disposition | Conf |
|---|---|---|---|---|---|---|---|
| F-L1 | On | Opening is on. No power-down sequence exists | None | Real | `OpeningSequence.render.test.tsx` | KEEP. Power-down: DEFER | V |
| F-L2 | On | On. No offline-signup handling found. Interrupted first run is one resume flag | None, Clerk auth | Real | `signUpStages.test.ts`, `onboardingV71.render.test.tsx` | UPGRADE | V. Offline absence by search |
| F-L3 | On | Flag is on, but greeting, sky, next Moment and first-day card render only in Moments-first builds. `production` gets the plain Editorial Home | `editorial_home_enabled` true, plus build capability | Real. World photos are AI samples, dev and internal only | `editorialHomeLaw.test.ts`, `homeCinematicV71.render.test.tsx` | UPGRADE | V |
| F-L4 | Partial, internal builds | Partial. Open in `internal-social`, `beta-staging`, `beta-external`, not plain `internal`. Fixed rules interpreter, no AI model | Build capability | Real | `conversation.test.ts`: CB1, 3–8, 10, 12–14 pass. CB2, CB9, CB11 are expected failures | UPGRADE. D1 is Founder | V |
| F-L5 | Partial | 7-second window confirmed. Seal Undo is 5 s. One-tap seal does not exist and is test-locked out. The conversation screen seals with a 1 s hold bar, not `SealRing` | As F-L4 | Real | `oneBreathConfirmationWindow.test.ts`, CB13 | KEEP. One-tap: Founder | V |
| F-L6 | Partial | LOCK-IN and "Go perform." are built and window-gated. No breathing ritual found | As F-L4 | Real | L1, L2 in `conversation.test.ts`; `oneBreathLockInWindow.test.ts` | UPGRADE, SPEC.pdf wins | V. Ritual absence by search |
| F-L7 | Partial, Live Activity parked | Partial. A Live Activity already exists (`momentLiveActivity.ts`, `targets/moment-activity/`). "What changed" is test-locked out | Build capability | Real | `quietDelivery.test.ts`, `homeMomentCards.test.ts`, `liveActivity.test.ts` | COMBINE with the existing Live Activity. "What changed": Founder | V. Not checked on a device |
| F-L8 | Partial | Partial. Six Moment types. No weather scenes | `moments_enabled` true | Real. Photos are AI samples, dev and internal only | `momentsCore.test.ts`, `worldPhoto.test.ts` | UPGRADE, licensed photos | V |
| F-L9 | On | Not on in `production`. `moment-return.tsx` is only a redirect. `moments_learning_enabled` gates reminder timing, not Replay. Replay lives in One Breath | Build capability | Real, on device | `replayFollowUp.test.ts` | UPGRADE | V |
| F-L10 | Partial | Member-written only. No conflict handling. The conversation screen hardcodes `learningOn: false` | Reached through One Breath and Remembers | Real, on device | `momentLessons.test.ts` | UPGRADE | V |
| F-L11 | On | Not on in `production` or plain `internal` | Build capability | Real, on device | `remembersScreen.render.test.tsx` | KEEP, then UPGRADE | V |
| F-L12 | Built, Off | Confirmed. The Calendar page of the member's own Moments is on; only the phone-calendar connection is off | `moments_calendar_enabled` false, legal-gated | Device calendar, read-only | `momentsCalendar.test.ts`, `calendarSurfaceNoEgress.guard.test.ts` | KEEP | V |
| F-L13 | On | On. `production` shows Recovery and Sleep only | `moments_enabled` true; Travel tile needs `travel_mode_enabled` | Real | `protocolsList.test.ts` | KEEP | V |
| F-L14 | Built, Off | Confirmed. On in the internal overlay | `environmental_surface_enabled` false | Real sources | `environmental*Law.test.ts` (8 files) | KEEP | V flag. G: bugs and sweat coverage not confirmed |
| F-L15 | On, gallery partial | Weekly report on. No "Your Moments" gallery found | `editorial_weekly_enabled` true | Real | `editorialWeeklyLaw.test.ts` | KEEP weekly. Gallery: DEFER | V weekly. G: gallery absence by search |
| F-L16 | On, five languages flagged | The five flagged locale files are English copies, and a flag flip does not add them to the selector. Six languages are live. Quiet hours are fixed constants | `spec_language_*` false | Real | `profileV71.render.test.tsx` | UPGRADE | V flags. G: no Quiet-hours setting, by search |
| F-L17 | Missing | Confirmed | n/a | n/a | none | UPGRADE (inventory lists it for beta) | V by search |
| F-L18 | Missing | Confirmed. "Prepare My Day" is a different screen | n/a | n/a | none | DEFER, Founder choice | V by search |
| F-L19 | Partial | Corrected 24 Dec: the conversation understands words with on-device rules (no model, no network), so `interpreterReachable: true` is accurate and CB10's branch has nothing to fire on until a model is added. The offline risk is in saves: a seal is stored on the phone, water is queued or refused, and other drinks go to the server. No "too noisy" copy | As F-L4 | Real | CB10, `session.test.ts` | UPGRADE | V |
| F-L20 | Partial | `useFoldableState` has no consumers. `useReducedMotion` is used in 21 files | None | n/a | `a11yContrastAndTargets.test.ts` | UPGRADE | V |

### Wave 3. Hydration and scanning

| ID | Package said | Actually | Gate today | Data | Proving test | Disposition | Conf |
|---|---|---|---|---|---|---|---|
| F-H1 | Missing | Confirmed | n/a | Fixed 96 oz / 8 units | `hydrationCopyMatchesModel.test.ts:77` | UPGRADE, science approval | V |
| F-H2 | On | Confirmed. D1–D9 all pass, as One Breath session tests, not Hydration tab tests | `spec_hydration` true | Real | `conversation.test.ts:172-235`, `drinkRoute.test.ts`, `intakeUndoLifecycle.lock.test.ts` | KEEP | V |
| F-H3 | Partial, flags off | Built. Off by default, on in the `beta-external` profile | `editorial_scan_enabled` false; `EXPO_PUBLIC_CAP_HYDROSCAN_FILM` | Real score before and after | `hydroscanDrop.test.ts`, `editorialScanLaw.test.ts`, `betaExternalProfile.test.ts` | KEEP | V files and flags. G: prototype parity |
| F-H4 | Built, Off | Confirmed, with the same beta caveat. Competitor barcodes are placeholders | `hydroscan_label_reader_enabled` false | Mixed | `labelEvidence.test.ts`, `hydroscanLabelReader.test.ts` | UPGRADE, verified panels | V code. G: whether AFORCE codes are registered |
| F-H5 | On | Confirmed | `spec_hydration` true | Real server rollups | `hydrationHistoryLogic.test.ts` | KEEP | V |
| F-H6 | Partial | Urine colour and symptoms only. No thirst, weight or voice | None | Real writes | `urineHydrationCheck.test.ts` | UPGRADE, clinical review | V |
| F-H7 | Missing | Confirmed | n/a | n/a | none | DEFER | V |
| F-H8 | On | On, no flag. Few visible links to `/heat` for a store member | None | Real | `heatScreenTruth.test.ts`, `sweatQualification.test.ts` | KEEP | V code. G: heat reachability |
| F-H9 | Built, Off | Confirmed. GLP-1 context exists, shown only when birth year proves over 18 | `gentle_hydration_mode_enabled` false, on in internal overlay | Real, on device | `services/gentleHydration/__tests__/` | COMBINE with the existing mode, Founder approvals | V |

### Wave 4. Connections and travel

| ID | Package said | Actually | Gate today | Data | Proving test | Disposition | Conf |
|---|---|---|---|---|---|---|---|
| F-C1 | Partial: Health Connect on, others off | Health Connect on (Android). Samsung only through Health Connect. Apple Health loads only in internal TestFlight or with its capability. WHOOP ignores `health_whoop_enabled`: the row is hard-coded enabled and gated only by server credentials. Garmin, Oura, Strava off | Mixed: flags, capability, server credentials | Real | `healthFlagsDefaultOff.test.ts`, `providerRowStatusFlags.test.ts` | UPGRADE | V |
| F-C2 | Missing | Confirmed | n/a | n/a | none | DEFER, new architecture (conflict 5) | V |
| F-C3 | Built, Off | Confirmed, server-enforced. Leave time is deliberately not built (`journeyPresentation.ts:63`) | `travel_mode_enabled` false; `AFORCE_TRAVEL_ENABLED` and member allow-list | Real | `travelPilot.test.ts`, `travel.test.ts` | KEEP | V |
| F-C4 | On | On. `spec_store` picks the screen and is not a gate. No scan-to-log link | None | Real catalog | `storeCatalog.test.ts`, `catalogParity.test.ts` | KEEP. SS-02 is separate | V |

SS-03: tokens are stored on the server, encrypted when a key is set. The plaintext columns still exist, old rows read from plaintext until rewritten, and the clearing loop is off unless `PROVIDER_TOKEN_PLAINTEXT_CLEAR_INTERVAL_MS` is set.

SS-02: `requireEntitlement` is applied to one route only, `POST /social/shield`.

### Wave 5. Coaches and membership

| ID | Package said | Actually | Disposition | Conf |
|---|---|---|---|---|
| F-M1 | Missing, four personas locked | Team, shared memory and handoffs missing. Rock, BB, Surge and Sage exist as four voices and four Concierge tones | Founder (conflicts 2 and 3) | V |
| F-M2 | Missing | Confirmed | Founder (D1, SPEC.pdf update) | V |
| F-M3 | Missing | Confirmed | DEFER | V |
| F-M4 | Missing | Confirmed. Referral tiers exist as labels only | DEFER | V |
| F-M5 | Partial | The server route is `API/src/routes/entitlement.ts`; the client side is `useEntitlement.ts` and `subscriptionGate.ts`. Three plan vocabularies | Founder (conflict 1) | V |

### Wave 6. Circle

| ID | Package said | Actually | Disposition | Conf |
|---|---|---|---|---|
| F-P1 | Built, Off | **On.** See finding 1. Decline and "decide later" do not exist. "What they can see" is a static card | Founder | V |
| F-P2 | Partial | Types and intents exist. Outbox, Undo and send-once are not built. S7 and S10 pass; S1–S6, S8, S9 are expected failures | DEFER (U4) | V |
| F-P3 | Partial | Share carries title and start time only. "Made it back" is private. No "live together" or "past planned time" | DEFER | V |
| F-P4 | Built, Off | Confirmed. Night Out also needs `EXPO_PUBLIC_DEMO_MODE`. Social Moments are gated by build env, not by this flag | DEFER, counsel | V |
| F-P5 | Missing | Confirmed | DEFER | V |
| F-P6 | Missing | Confirmed | DEFER | V |
| F-P7 | Missing | Confirmed | DEFER until the brief is supplied | V |

### Wave 7. Performance intelligence

| ID | Package said | Actually | Disposition | Conf |
|---|---|---|---|---|
| F-I1 | Built, Off | Confirmed. On in internal TestFlight. Not server-enforced. Four action kinds, each confirmed by the member; no booking or message actions | KEEP | V |
| F-I2 | Partial | Confirmed, profile goal only | DEFER | V |
| F-I3 | Partial, memory flags off | `remembers.tsx` is gated by a build capability. The memory flags belong to a separate Performance Memory system | COMBINE with F-L11 | V |
| F-I4 | Partial | Sport words and photo tags only. No sport field on a Moment | DEFER | V |
| F-I5 | Partial, Clutch screens exist | The repo's Clutch is a team hydration roster on mock data, unrelated to Clutch Replay. No recording or analysis | DEFER | V |
| F-I6 | Partial | `decisionGuard` is a last-step safety block, not a conflict resolver | KEEP | V |
| F-I7 | Missing | Confirmed | DEFER (conflict 5) | V |
| F-I8 | Missing | Confirmed | DEFER | V |
| F-I9 | Missing | Confirmed. `commandEvents.ts` is the existing ledger to build on | DEFER, REUSE the ledger | V |
| F-I10 | Missing | Confirmed | Founder, naming | V |
| F-I11 | Built, Off | **On.** See finding 2 | Founder | V code path. G: how a member reaches `/weekly-report` |
| F-I12 | Internal only | Confirmed. Only the screen gallery and investor overlay exist | KEEP internal | V |

### Wave 8. Private health

| ID | Package said | Actually | Disposition | Conf |
|---|---|---|---|---|
| F-V1 | Built, Off, internal only | Look is built, internal and server-cohort gated. Compare is an unmounted fixture. Nothing to delete: images are never stored | KEEP | V |
| F-V2 | Missing | Confirmed, and conflicts with locked policy. See finding 3 | Founder | V |
| F-V3 | Missing | Confirmed | DEFER | V |
| F-V4 | Missing | Confirmed | DEFER | V |
| F-V5 | Missing | Confirmed | DEFER | V |
| F-V6 | Missing | Confirmed | DEFER | V |

### Wave 9. Teams and hardware

| ID | Package said | Actually | Disposition | Conf |
|---|---|---|---|---|
| F-T1 | Built, Off | Client and server both built, not connected. Board shows sample data or nothing. No minors handling found | KEEP off | V |
| F-T2 | Built, Off | Simulator only; the Bluetooth library is not a dependency. No "No hardware connected" copy. No LOCK-IN on the band | KEEP off | V |
| F-T3 | Built, Off: `guardian_*` | Guardian is off and mock-only. Consumer `/heat` has no flag and is on | KEEP | V |

## Hydration spec, section 2

All rows hold, with two corrections:

- The score reads `state.ozTarget` in three places in `APP/utils/scoring/breakdown.ts` (lines 82, 183–184, 466), not two.
- `formatHydrationPct` is used on Home only. Moments, Circle and reminders divide units by `dailyTarget` inline. Protocol uses ounces.

`fix/water-log-one-key` is merged (PR #1405, `37013ab6`) and covers store builds. Limits: the held key is in memory and expires after ten minutes, so closing the app between a failure and the retry can still double count. In internal builds with the outbox flag on, a retry after a server error may mint a new key; that consequence is inferred, not run. The register still lists RA-N14 as not fixed. RA-N9 is a gate: an overdrinking rule must exist before any dynamic target is switched on.

`node docs/specs/aforce-os-build/reference/tests.js` prints 26 passes.

## Prototype features with no ID

Screen counts match the appendix except one: `apex.js` has 25 `VIEW_OV` views, not 24 (`hs3`, the HydroScan v3 overlay, is unlisted).

**Source missing from the package.** The prototype links to `hydro/skin/`, `hydro/lab/` and `hydro/precision/`, which are not included. So SkinIA, labs, Eye Check, Light Lab, the Faceoff games and Pause have no source here. The appendix row placing SkinIA and labs in `hydro/index.html` is wrong; that file is HydroScan only.

This list is a floor. `tier.js`, `core.js`, `coach/` and `prepare.html` were read in full; `index.html`, `apex.js`, `infinity.js` and `hydro/index.html` in part with keyword sweeps.

| Feature | Source | Nearest ID |
|---|---|---|
| Circle Faceoff challenges (Shootout, Echo, Field Goal) | `index.html:1915` | none |
| Pause and Echo warm-up before a Moment | `index.html:2913` | none |
| Moment intention note, 140 characters | `index.html:2912` | none |
| Lock-screen cards and "Hide details on lock screen" | `index.html:2780`, `2868` | near F-L7 |
| Profile "About you": pronouns, birthday note, body details | `index.html:3005–3008` | near F-L16 |
| "Your first week" checklist | `index.html:2996` | near F-L2 |
| Marketing opt-in, launch-updates signup | `index.html:2869`, `2737` | none |
| Hair-loss private capture | `index.html:4401` | near F-V1 |
| Ride-app links with saved Home, "Prepare a private health summary" | `index.html:4086–4160` | near F-S3, F-S2 |
| Cruise Mode sheet | `apex.js:552` | none (directive M41) |
| Circle encouragement requests | `apex.js:~718` | near F-P7 |
| Our Memories, approved by both people | `apex.js:~683` | near F-P7 |
| Coach performance report | `coach/coach.js:175` | near F-M3 |
| Coach notification types (four), region-unavailable state | `coach/coach.js:180`, `79` | near F-M1 |
| Free video trial, bonus minutes | `coach/core.js` | near F-M4 |
| Member product discount, annual toggle, Restore purchases | `coach/coach.js:147` | near F-M5 |
| HydroScan moment-fit insight, daily sugar, sodium and caffeine totals, side-by-side compare | `hydro/index.html:871`, `909`, `945` | near F-H4 |
| Two-week experiment; nudge and cheer | `prepare.html:209`, `224` | near F-L18 |
| Medication caregiver access | `infinity.js:157` | near F-V4 |

Sub-parts that sit inside an existing ID but are not written in it: the One Breath voice intents (F-L4), reminder types (F-L16), device disconnect options (F-C1), per-person permission matrix (F-P1), coach text chat and call controls (F-M1, F-M2), reward code redemption (F-M4), plan change flows (F-M5), lab consent controls (F-V3).

**Demo-only, to keep out of the member app:** the reviewer side panel and its CB, L, D, S and journey jumps; `testkit.js`; `tour.html`; persona and provider switches in `apex.js`; "Live a day" and engine scenes in `infinity.js`; `SC.demo` in `coach/coach.js`; scenarios A–H in `hydro/index.html`; `SEEDS` in `core.js`; all of `prepare.html` and `apex-data.js` as sample data.

**Sample data and likeness.** The prototype carries founder names, a founder company email address in a reviewer jump (`index.html:3792`, already present in the repo's existing prototype copy), sample people, fixed health numbers, flights and venues. The coach images were not opened.

## First five pull requests, smallest and safest first

1. **This branch, docs only.** The package, this audit and the inventory update.
2. **F-H1, PR 1.** The hydration target engine and its tests behind `hydration_target_v1_enabled`, default false. Pure functions, no screen changes, nothing written to `ozTarget`.
3. **F-L19.** Test and fix the real offline save paths in the One Breath conversation. (Corrected 24 Dec: the first wording, "feed real network state into the screen", would have made One Breath refuse requests that work offline.)
4. **F-S5.** Member data export. Deletion is already built and waits on its server switch.
5. **F-S6.** Block and report on the server and in the Circle panel. The largest of the five and the most urgent, because of finding 1.

Each needs its own plan and approval first. None turns a flag on.
