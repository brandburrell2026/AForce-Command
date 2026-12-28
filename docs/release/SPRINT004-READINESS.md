# Beta Sprint 004 — launch readiness

**Verdict: HOLD. No outside tester may be invited.** Nothing was released, built, submitted or
deployed in this sprint, and no configuration, flag, secret, workflow or stored record was changed.

Branch from `main` `f271b67`. Tested offline with synthetic data only. **Nothing here has run on a
device.**

Run the hold check at any time:

```bash
node scripts/release/release-hold.mjs
```

Exit `1` (today's result) or `2` means hold. Exit `0` means only that the six checks a script can
make are clear. It is never a release authorization: the eleven manual gates in section 2 are printed
on every run and are cleared only by recorded evidence and both founders. There is no override flag.

## 1. What this sprint changed

### Member-switch gaps found and fixed

| # | Gap | Fix | File |
|---|---|---|---|
| F1 | **The sign-out sweep very likely did nothing on a device.** It loaded the notification and secure-store modules with `Function('s','return import(s)')`. The Hermes compiler shipped with this React Native version rejects that (`error: Invalid expression encountered`), the surrounding `catch` swallowed the error, and the reminder cancel and WHOOP wipe never ran. Under the test runner the same form also did nothing, so no test could see it. Applies to every build since Sprint 001, and to account deletion, which uses the same two functions. | Plain `import()` that the bundler resolves, behind one seam a test can stand in for. | `services/userScopeCleanup.ts` |
| F2 | Concierge and Travel reminders were not in the sweep. A Concierge reminder's body is the member's own words, so it showed on the next person's lock screen. | All five reminder kinds are swept. A test fails if a new file schedules a notification without being listed. | same |
| F3 | A reminder already delivered stayed in the notification centre (Sprint 001 gap 3). | Delivered AForce reminders are dismissed in the same sweep. | same |
| F4 | **Live Activity.** Nothing ended it when a member left. It stayed on the Lock Screen through the next session, and a new launch adopted it as its own. It carries no Moment data, but it says a Moment is in progress. | Ended by the sweep, in every build. | same |
| F5 | **Cold start, signed out.** If the app was closed with a member signed in and reopened signed out, their reminders and Live Activity stayed until somebody signed in. | Swept as soon as the signed-out answer arrives (isolated builds). | same |
| F6 | **Cold start, same member** (Sprint 002 gap 5). An isolated build swept the member's own reminders and wiped their WHOOP link at every launch. | The phone records who it was last swept for. The same member reopening the app keeps everything; a different person, or no usable record, is swept. The record is written after the sweep, so a sweep cut short is repeated. Written only in isolated builds. | `services/deviceArtifactOwner.ts` |
| F7 | **Gentle Hydration** was one setting per phone. The next person inherited it. It can reflect a medication context. | Kept per member in isolated builds. Signed out, or before identity is known, nothing is read or written. A read that was out when the member changed is dropped. | `services/gentleHydrationStorage.ts` |
| F8 | Account deletion left the Gentle Hydration setting on the phone. | Removed with the member's other encrypted keys. | `services/localAccountWipe.ts` |
| F9 | **Health.** The Apple Health diagnostics capture is held in memory for the whole launch. Internal TestFlight only. | Cleared by the sweep. | `services/userScopeCleanup.ts` |

Builds without per-member storage (production, internal, preview) keep their storage keys exactly as
before. They get F1–F4 and F9.

### Audited, no change needed

| Surface | Finding |
|---|---|
| Widgets | There is no Home Screen widget and no app group. The only widget target is the Live Activity, which is handed no Moment title, place, time or score. |
| Apple Health refresh in flight | The result is delivered into the shell that asked for it. A member leaving rebuilds the shell (Sprint 001), so the late result reaches nothing, and the request that follows is refused by the session check (Sprint 002). |
| Apple Health and Health Connect sync | Take the member id as an argument and keep no anchor or cache in the app's storage. |
| Travel journey and reminder choice | Already stored under the member (`journeyStorageKey(owner)`), and reminder taps are checked against the owner. |
| Requests in flight | Covered by the Sprint 002 session epoch. Not re-tested here. |

### Release guards

Both existing guards were run and read. Neither has an override and both still block.

| Guard | Result today |
|---|---|
| `node scripts/release/beta-external-preflight.mjs` | exit 1 — `CLERK_TEST_KEY` on both external profiles |
| `node scripts/release/clerk-pairing-guard.mjs` | exit 1 — `CLERK_TEST_KEY`, `PAIRING_UNVERIFIED`, `EVIDENCE_MISSING` |

Three things neither guard looked at are now checked by `release-hold.mjs`. All three are clear
today. `eas.json` was not edited.

| Gate | Holds when |
|---|---|
| `ENV_FILES` | The app folder has a `.env*` file other than `.env.example`. Expo inlines `EXPO_PUBLIC_*` from those files, so one could add a variable the preflight forbids without touching `eas.json`. |
| `SUBMIT_ROUTE` | `eas.json` has a submit entry named for an external profile. |
| `ISOLATION_MARKER` | Any profile other than `beta-external` sets `EXPO_PUBLIC_BETA_EXTERNAL`. |

## 2. Exact hold gates

### Checked by `release-hold.mjs`

| Gate | Clear when | Today |
|---|---|---|
| `PREFLIGHT` | the release preflight exits 0 | **HELD** |
| `CLERK_PAIRING` | the pairing guard exits 0 with accepted server evidence, at most 14 days old | **HELD** |
| `ENV_FILES` | no environment file in the app folder | clear |
| `SUBMIT_ROUTE` | no store submission route for the external beta | clear |
| `ISOLATION_MARKER` | only `beta-external` sets the marker | clear |
| `CHECKLIST` | `governance/BETA-RELEASE-CHECKLIST.md` has no open box | **HELD** — 32 open |

### M64 — not checkable by a script

Master Directive M64 is the release gate. Report each as PASS, PASS WITH CONDITIONS, FAIL, BLOCKED
or NOT VERIFIED. All eleven are NOT VERIFIED today.

| Gate | Requirement | State in the repository |
|---|---|---|
| `M64_S1_STOP_SHIP` | SS-01, SS-02, SS-03, SS-04, SS-05 and SS-26 **fixed**. M64 says these six cannot be accepted in writing. | Register (2026-11-17, updated to 2026-12-10): SS-01 fixed for store builds; SS-02, SS-03, SS-04 and SS-26 partly fixed; SS-05 removed in code, counsel not confirmed. |
| `M64_PRODUCTION_CLERK` | Server on the production Clerk instance, proved by `scripts/verify-clerk-pairing.mjs` on the deployed service. | Client and server are on the development instance. Migration plan written, not executed. |
| `M64_SERVER_DENIALS` | Unapproved capabilities denied by the server. Matrix D1–D15 in `BETA-EXTERNAL-PREFLIGHT.md`, observed as an outside tester. | Never run. D4 and D10 have no evidence at all. |
| `M64_DEVICE_JOURNEY` | Approved journey on representative devices; Apple Health, Samsung Health and WHOOP verified. | No run logged. See section 5. |
| `M64_TWO_ACCOUNT_IPHONE` | Section 3 below passes with no cross-member data. | Not run. |
| `M64_ONE_BREATH` | Two-investor-call test on a representative device. | Not run (`governance/ONE-BREATH-DEVICE-QA.md`). |
| `M64_HYDROSCAN_TRAVEL` | HydroScan recognition, uncertainty, logging and Undo; Travel as approved. | Not run (`governance/TRAVEL-2-DEVICE-QA.md`). |
| `CIRCLE_MODERATION` | Section 4. | Circle is off for outside testers. Block and report are not installed. |
| `MONITORING_ROLLBACK` | Section 6. | No named watcher; no lever rehearsed. |
| `M64_CODEX_REVIEW` | Independent Codex review, no critical blocker (`governance/CODEX_PROTOCOL.md`). | This branch is pushed for that review. Not done. |
| `M64_FOUNDER_AUTHORIZATION` | Release authorization by Julius and Brandon, recorded. | Not recorded. |

**Invitations.** There is no TestFlight external group, public link or submit route in this
repository, and this sprint created none. Do not add a tester, enable a public link or run
`eas submit` for an external profile until every row above is PASS.

## 3. Physical iPhone QA — two accounts, one phone

Run on a `beta-external` build from TestFlight once one may exist. Until then the same script can be
run on an internal build, where rows marked **(E)** do not apply because storage is shared there.

One iPhone, two tester accounts **A** and **B** that have never shared data. Clean install. Record
build number, iOS version and date. Screenshot every "expect". Parts 1–5 of the Sprint 002 plan
(`docs/privacy/MEMBER-ISOLATION-BETA-SPRINT-002.md`) still apply; the rows below are added.

**Part 6 — reminders (F1, F2, F3)**

| # | Do | Expect |
|---|---|---|
| 6.1 | As A: save a Moment with a reminder a few minutes out, set a Travel preparation reminder, and (if Concierge is in the build) a Concierge reminder with recognisable words. Sign out. Wait past all three times on the sign-in screen. | **No reminder fires.** This is the first device proof that the sweep runs at all (F1). If any fires, stop. |
| 6.2 | As A: let one reminder be delivered and leave it in Notification Centre. Sign out. | The delivered reminder is gone from Notification Centre. |
| 6.3 | As A: schedule as in 6.1. Sign out, sign in as B, wait. | Nothing of A's fires in B's session. |
| 6.4 | As A: schedule, force-quit, reopen as A, wait. **(E)** | A's reminders still fire. A is not asked to set them again. |
| 6.5 | As A: schedule, then force-quit. Turn on Airplane Mode, reopen, wait. | Whatever the app shows, A's reminders are not cancelled by a failed sign-in check. |

**Part 7 — Live Activity (F4)**

| # | Do | Expect |
|---|---|---|
| 7.1 | As A: lock in a One Breath plan. Confirm the mark is in the Dynamic Island and on the Lock Screen. Sign out. | The mark is gone from both within a few seconds. |
| 7.2 | As A: lock in. Sign in directly as B (no Moment locked in). | The mark is gone. Tapping where it was does nothing. |
| 7.3 | As A: lock in, force-quit, reopen as A. **(E)** | The mark is still there, once, not twice. |
| 7.4 | As A: lock in, force-quit. Sign A out from another device or wait for the session to end, reopen. | The mark is removed when the sign-in screen appears. |
| 7.5 | Settings → AForce → Live Activities off. Repeat 7.1. | No mark at any point, no error. |

**Part 8 — cold start (F5, F6) (E)**

| # | Do | Expect |
|---|---|---|
| 8.1 | As A, signed in, restart the phone. Open the app. | A's data, reminders and Live Activity intact. |
| 8.2 | As A: sign out and force-quit immediately, within a second. Reopen. | Sign-in screen. None of A's reminders fire afterwards. |
| 8.3 | Update over an earlier build with A signed in and reminders set. Open. | Reminders are cleared once and rebuilt for Moments. Record whether Travel and Concierge reminders return. |

**Part 9 — Gentle Hydration (F7) (E)**

| # | Do | Expect |
|---|---|---|
| 9.1 | As A: turn Gentle Hydration on. Sign out, sign in as B, open the same screen. | Off for B. |
| 9.2 | As B: leave it off. Sign out, sign in as A. | On for A. |
| 9.3 | As A: delete the account in the app. Sign in as a new account on the same phone. | Off. |

**Part 10 — Health**

| # | Do | Expect |
|---|---|---|
| 10.1 | As A: connect Apple Health, refresh. Sign out, sign in as B. | B is shown as not connected inside AForce until B connects. Record what B sees: iOS grants Health access to the app, not to an account, so the phone's data is A's. See gap G6. |
| 10.2 | As A: tap refresh and sign out while it spins. Sign in as B. | No Apple Health figure appears for B. |

**Pass** = every expectation holds on a clean install. One member's reminder, Live Activity,
setting or data appearing in the other's session is a fail and holds the release.

## 4. Circle moderation

| Item | State |
|---|---|
| Circle for outside testers | Off. `circle_membership_enabled` and `circle_sharing_enabled` default to `false`, and the pilot check also requires a development or internal TestFlight build. Social stays internal (founder decision 2026-12-10). |
| Block, unblock, report | Written (server and app). **Not installed**: migration `lib/db/migrations/20261227_circle_blocks_reports.sql` is not applied, so every route answers `503 circle_safety_unavailable` and the app hides the controls. Stop-ship SS-08 is open. |
| Review queue | `GET /api/admin/circle-reports` (admin), unread count in `/api/admin/metrics`. Nobody is named to read it. |

Hold conditions before Circle reaches anyone outside:

1. The migration is applied by the founder and `GET /api/circle/safety/status` answers
   `{ "available": true }`.
2. Every build a tester holds includes the Blocked people screen. A build without it cannot lift a
   block.
3. A named reviewer, a response time, and what happens to a reported member are written down.
4. Server denial D10 is observed: an outside tester's Circle write is refused by the server, not only
   hidden in the app.
5. A decision on minors (SS-08 names COPPA).
6. The non-English wording for block and report is read by a native speaker, or those languages show
   English.

Runbook: `docs/runbooks/circle-safety.md`. Nothing was applied or switched in this sprint.

## 5. Integration holds

| Integration | In the external build | Hold |
|---|---|---|
| Clerk | Sign-in | Development instance. Both guards block. Founder-approved migration first. |
| Apple Health | Approved capability (`EXPO_PUBLIC_CAP_APPLE_HEALTH`) | No representative-device verification logged. Part 10 above. |
| Samsung Health / Health Connect | No external Android build is authorized | Not verified on a device. Android scope is an open founder decision. |
| WHOOP | `health_whoop_enabled` is `false` | Keep off. SS-03 step 2 (clearing stored plaintext) is off in production, and `whoopAuth.ts` loads the secure store with the same form as F1, so on a device its token may not persist at all (gap G3). |
| Travel | Approved capability | Travel push registration is tied to the device (gap G5; follow-up in `SPRINT004-TRAVEL-ALERT-PRIVACY.md`, not run on a device). `TRAVEL-2-DEVICE-QA.md` not run. |
| Stripe / Shopify | Server | Commerce chain proof open: Stripe test purchase, Shopify webhook registration (checklist §3). |
| ElevenLabs voice | Server | Kill switch `kill.voice_overlay` exists. Not exercised. |
| Model calls (Concierge, Smart Capture) | Server | Kill switches `kill.ai_router`, `kill.scan_recognition`. SS-10 consent and retention open. |
| Token encryption keys, `SCORE_PROTECTION_MODE` | Server environment | Values were not read. Not verified. |

## 6. Monitoring and rollback

Nothing in this section was exercised. No live call was made.

**What exists**

| Signal | Where | Limit |
|---|---|---|
| Liveness and dependencies | `/api/healthz`, `/api/healthz/deep` | `railway.toml` has no `healthcheckPath` (checklist §1, open). |
| Server errors | Fatal handlers, error middleware, redacted logs (#743) | Read from Railway logs. No alert. |
| Founder metrics | `GET /api/admin/metrics` | Pull only. Includes unread Circle reports. |
| Kill-switch refusals | `kill_switch.refused.<flag>` counters | Pull only. |
| Client crashes | TestFlight | Crash-capture ruling open (`governance/DECISION-W4-CLIENT-CRASH-CAPTURE.md`). |

**Missing before an outside tester**: a named person watching during the first sessions, an alert on
`/api/healthz/deep`, and the written kill criteria (checklist §9).

**Stop conditions** (proposed, for founders to ratify): any cross-member data on a device; crash on
launch; sign-in failing for a tester; entitlement granted or refused wrongly; a score-integrity
regression; a reminder or Live Activity seen in the wrong session.

**Rollback levers**

| Lever | Use for | How | Rehearsed |
|---|---|---|---|
| Stop invitations | Anything | Remove the build from the external TestFlight group; disable any public link. | No |
| Expire the build | Client defect | App Store Connect → TestFlight → expire the build. Testers cannot open it. | No |
| Update channel | JavaScript-only client defect | Republish the last good update to channel `beta-external`. Native changes need a new build. | No |
| Server kill switch | A server feature misbehaving | `AFORCE_FLAGS` on the API service, then restart (`docs/runbooks/kill-switches.md`). | No |
| Server rollback | Server defect | Railway: redeploy the previous deployment. A database migration is not undone by this. | No |
| Sign-in | Compromised or wrong Clerk pairing | Founder action in Clerk and Railway (`governance/PRODUCTION-CLERK-MIGRATION-PLAN.md`). | No |

**Rolling back this branch.** Revert the commit. No stored data was migrated. One new key,
`aforce.deviceArtifacts.sweptFor.v1`, is written in isolated builds only; older code ignores it. A
Gentle Hydration setting saved under a member key by this build is not read by older code, which
reads the shared key.

## 7. Evidence

Commands, from the repository root. Counts are from this branch.

```bash
npx vitest run artifacts/aforce-os/services/__tests__/memberSwitchSprint004.test.ts
```

24 passed. Real `userScope` and `userScopeCleanup`; the operating system is a stand-in.

```bash
node --test scripts/release/release-hold.test.mjs
```

See "Results" below for this and the other suites.

Each fix was reverted in turn to confirm the suite notices:

| Reverted | Failed |
|---|---|
| Concierge reminders left out of the sweep | 10 of 24 |
| The swept-for record never trusted (same member swept every launch) | 1 |
| A record naming the incoming member excuses an in-process replacement | 1 |
| No sweep on a signed-out cold start | 2 |
| Gentle Hydration falls back to the shared key | 1 |
| A Gentle Hydration read delivered after the member changed | 1 |
| Live Activity not ended | 6 |
| A missing record read as a known member | 1 |
| A record that cannot be written is left in place | 1 |
| Delivered reminders not dismissed | 2 |
| The record written before the sweep instead of after | 5 |

Hermes evidence for F1, offline, using the compiler in the installed `react-native` package:

```bash
printf 'function f(s){ return import(s); }\n' > /tmp/a.js
node_modules/.pnpm/react-native@*/node_modules/react-native/sdks/hermesc/linux64-bin/hermesc -emit-binary -out /tmp/a.hbc /tmp/a.js
```

`error: Invalid expression encountered`, exit 2. This shows the compiler rejects the form. It does
not show the app on a device; QA 6.1 is that proof.

### Results

| Command | Result |
|---|---|
| `npx vitest run artifacts/aforce-os/services/__tests__/memberSwitchSprint004.test.ts` | 24 passed |
| `node --test scripts/release/release-hold.test.mjs` | 13 passed |
| `node --test scripts/release/beta-external-preflight.test.mjs scripts/release/clerk-pairing-guard.test.mjs` | 627 passed (unchanged) |
| `node scripts/release/release-hold.mjs` | exit 1 — HOLD, 3 of 6 checkable gates held |
| `npx vitest run` | 953 files: 929 passed, 23 skipped, 1 failed. 14,350 tests passed. |
| `npx tsc -p artifacts/aforce-os/tsconfig.json --noEmit` | 121 errors, the same 121 as `main` without this branch. None in a file this branch touches. |

The one failing test is `lib/__tests__/clerkInstancePairing.test.ts` "the paired instance resolves
in DNS". It makes a live DNS lookup that the sandbox blocks, and fails the same way on `main`.

Existing suites that cover the changed code and still pass: `accountSwitchIsolation` (18),
`identityScopeLaws` (19), `calendarLocalDeletion` (3), `externalBetaMemberIsolation`,
`storageClassification` (29), `localAccountWipe`, `reminderSessionRace`, the Gentle Hydration suites.

The Clerk pairing evidence path (`docs/release/evidence/clerk-pairing.json`) does not exist, which
is the expected state. No evidence file was created.

Not run: any device, simulator or emulator; any build; lint; the One Breath conversation, drink and
Social sets (no One Breath code was touched); the server denial matrix.

## 8. Gaps

| # | Gap |
|---|---|
| G1 | **Nothing ran on a device.** F1 in particular rests on a compiler check, not on a phone. QA 6.1 and 7.1 are the proof. If the plain `import()` does not resolve in the build, the sweep is still inert. |
| G2 | **Builds without per-member storage do not detect a member replaced while the app was closed.** The flag-off laws forbid recording an owner there. Pinned as a test. The external beta is not such a build. |
| G3 | `whoopAuth.ts`, `healthConnection.ts` and `samsungHealth.ts` still load the secure store with the form that Hermes rejects, so on a device they probably fall back to memory. Left alone: making WHOOP tokens persist is a behaviour change for an integration that is off. Fix before WHOOP is enabled. |
| G4 | **A Concierge reminder is not restored when its member signs back in.** Its saved record still says it is scheduled. Travel and Moment reminders are rebuilt by their own sync. |
| G5 | **Travel push registration.** The server keeps the phone's push token against the member who enabled alerts, so a server-sent Travel alert for A could reach the phone in B's session. Addressed in the follow-up, with what remains open: `SPRINT004-TRAVEL-ALERT-PRIVACY.md`. Not run on a device. |
| G6 | **Apple Health belongs to the phone.** iOS grants access per app, not per account. If B signs in on A's phone and connects, the data read is A's and would be sent under B's account. No code can tell them apart; it is a tester-instruction and consent matter. |
| G7 | On a cold start as a different member, the sweep runs just after sign-in. If that member has a Moment locked in and the old Live Activity is still up at that instant, theirs is adopted and then ended, and returns the next time the app comes forward. |
| G8 | The first launch of this build has no record, so it sweeps once: reminders and WHOOP link cleared, Moment reminders rebuilt. |
| G9 | Still one-per-phone, unchanged: `aforce.hasCompletedOnboarding`, the cart, `@aforce/devMode`, pre-auth activation keys, the Travel device id. |
| G10 | `CHECKLIST` counts every open box, including the Android line that says "recorded, not waived". That line needs a founder decision before the gate can clear. |
| G11 | Three existing tests were edited: two now expect the added `live-state-end` step, and `calendarLocalDeletion` waits for the pipeline instead of one timer tick. No assertion was removed. |
| G12 | Stop-ship register, beta checklist and the Sprint 001/002 notes were not edited. RA-N2 still reads as open for all builds. |
| G13 | Server denial matrix, Samsung Health, WHOOP, Stripe, Shopify and every deployed value: not run, not read. |
| G14 | Lint not run. Type-check: see Results. |

## 9. Cold-boot cleanup follow-up (C1, C2)

Written against `9e861091` and ported by hand onto the Travel alert follow-up (`4feb5f91`, G5), so both
are in one sweep. Offline synthetic tests only; nothing ran on a device.

### C1 — a failed sweep was recorded as a finished one (fixed)

Every sweep step swallowed its own error, and the pipeline then wrote "this phone was swept for
the incoming person". If the notification module did not load, or the OS refused a cancel, the
record still vouched for the phone, and the same-member shortcut (F6) trusted it at every later
launch. The last member's reminders then stayed for good.

| Change | File |
|---|---|
| Each step reports whether it went through. A step that does not answer in 10 seconds counts as failed, so one stuck OS call cannot hold later sweeps behind it. | `services/userScopeCleanup.ts` |
| The record names a person as swept-for only when every step went through. Otherwise it is written as version 2: who the sweep was for, which steps are owed, and whose sign-out calendar purge is owed. Anything asking only "who was it swept for" reads that as "not known". | `services/deviceArtifactOwner.ts` |
| Retry at the next launch or the next signed-in or signed-out answer. For the same person only the owed steps are repeated, so a member who has since linked WHOOP does not lose the link to a retry. Anyone else gets the full sweep. | `services/userScopeCleanup.ts` |
| An owed calendar purge removes the same two keys for the member who signed out, and waits while that same member is signed back in. | same |
| Per-member storage off: a failed departure step is remembered in memory only and retried at the next real answer in that launch. Nothing is read or stored. | same |
| Not known yet, or offline: nothing is retried and the record is not rewritten. | same |
| The Live Activity step asks whether a card is still running after ending it, because the native wrapper answers 0 for a failure as well. | same |
| **The Travel alert release (G5) is kept and is not one of the retried steps.** It runs once on every full sweep and every flag-off departure, as before. A retry runs for the person the record already names, who may have turned alerts on since; the release marks every registration on the phone, so repeating it there would switch off the wrong member's alerts. Delivery of a release is retried by its own queue, which the server honours only for the member the registration was made for. | same; `services/travel/alertBinding.ts` unchanged |

Tests: `services/__tests__/sweepFailureRecovery.test.ts` (50: the 40 written for C1, unchanged in what
they assert, and 10 for C1 together with the Travel release). Running the release on a retry fails 4
of the 10. The Travel suites from the G5 follow-up are unchanged and pass.

### C2 — calendar data left after sign-out (audited, nothing changed)

Read-only. No key was added to any purge and nothing was deleted.

| # | Finding |
|---|---|
| C2-1 | The sign-out purge removes two keys for the departing member: `@aforce/calendarPrefs` and `@aforce/momentPrepared`. Fetched events and calendar-derived Moments are held in memory only and dropped when the member changes. |
| C2-2 | The purge runs only on signed-in → signed-out inside one launch. It does not run when A is replaced by B directly, or when A's session ended while the app was closed (the phone no longer knows who left). A's two keys stay on disk under A's own namespace. Signed out, that namespace is not readable. |
| C2-3 | **Per-member storage off: no purge at all.** The two keys are the shared ones, so the next person inherits the calendar connection, selected calendars, categories and prepared marks. The external beta is not such a build. |
| C2-4 | Other Moments keys stay under the departed member by design: `@aforce/moments` (manual Moments), `@aforce/momentFeedback`, `@aforce/momentNotifyPrefs`, `@aforce/momentLessons`. Whether "calendar local data" in decision O-2 was meant to include any of them is a founder question. |
| C2-5 | Pre-isolation shared copies of the calendar keys, where a phone has them, are quarantined in place and never deleted. |
| C2-6 | Calendar permission belongs to the phone, not the account. A new member who connects reads the phone's calendars. Same class as G6. |
| C2-7 | A purge that failed was silent. That part is fixed under C1. |

### Gaps

| # | Gap |
|---|---|
| G15 | Nothing here ran on a device. Whether the real notification and secure-store modules report failures the way the stand-in does is unproven. |
| G16 | A failed sweep is retried at the next launch or the next sign-in or sign-out, not on a timer. Until then the leftovers remain. |
| G17 | Retrying an owed reminder cancel for the same member also cancels reminders they scheduled since. Moment and Travel reminders are rebuilt; a Concierge reminder is not (G4). |
| G18 | If a platform's notification or secure-store module never loads, the phone is never recorded as swept and sweeps in full at every launch. |
| G19 | Account deletion uses the same steps through wrappers that never throw, so its `failed` count still misses them. Nothing reads that count today. Left alone. |
| G20 | Per-member storage off: an owed step is forgotten when the app closes (same limit as G2). |
| G21 | A record that can be neither written nor removed keeps its old answer (already noted in the code; unchanged). |
| G22 | At most eight departed members are remembered as owing a calendar purge. |
| G23 | Travel services were not touched by C1. Lint, the full suite and the DNS test were not run. |
| G24 | **A Travel release that fails outright is not retried by the sweep.** If the phone could not be taken off remote notifications, or the release record could not be read, the sweep does not try again for the next person (it could not tell their registration from the last member's). An alert that still arrives is not shown unless it is for the member signed in (G5 follow-up, section 2). |
| G25 | The Travel release is held to the 10-second step deadline. One that runs longer is left to finish in the background and its result is not awaited. |
| G26 | Per-member storage off: a reminder cancel owed from A's departure is retried at the next real answer, which can be while B is signed in, and cancels member-tagged reminders B has scheduled since (same class as G17). |
