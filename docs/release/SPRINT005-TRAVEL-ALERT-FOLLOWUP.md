# Beta Sprint 005 — Travel flight-change alerts, follow-up to #1476 (gap G5)

Stacked on the reviewed head of #1476 (`6aaf8f75`). Not merged, not deployed, nothing activated.
**No database schema change, no migration.** No flag, environment value, secret or stored record
was read or changed. Synthetic and offline only. **Nothing here has run on a device.**

This closes residual risk R4 in `SPRINT004-TRAVEL-ALERT-PRIVACY.md` as far as it can be closed
without a schema change, and removes what the alert carried beyond what the ownership check
needs. Where this document and the Sprint 004 one disagree, this one is current.

## 1. What was still wrong

| # | Finding | Where |
|---|---|---|
| B1 | **A late "on" took the phone from the next member** (R4). A's request to turn alerts on, delayed until B had enabled alerts on the same phone, deleted B's registration and wrote A's. The server keeps one registration per push token and replaced whoever held it, whoever asked. | `repository.ts` `device()` |
| B2 | **The alert carried the server's own id for the alert** (`eventId`, the `aforce_travel_alerts` row id) through Expo and Apple/Google. Nothing on the phone read it. | `monitor.ts` |
| B3 | **The alert carried `ref`**, a digest of the trip and leg. It was the same on every alert about one flight, so it tied those alerts together for anyone carrying them. It was used only to decide whether a tap should open Travel, not to decide whose alert it was. | `monitor.ts` |
| B4 | **A member turning alerts off dropped every unreleased registration on the phone**, not only their own (`disabled(deviceId)`). Another member's registration then had nothing left to release it. | `alertBinding.ts` |

## 2. What changed

**The rule for turning alerts on.** The server has no column that orders two requests, so the
phone supplies the order. A request to turn alerts on now carries `replaces`: the registrations
(as `binding` digests) that the phone had on record when it wrote the request. The server replaces
another member's registration for that push token **only if it is on the list**.

- A's delayed request was written before B registered. It cannot list B. It is refused with
  `409 { code: "travel_alerts_held" }` and changes nothing: B's row, B's queued alerts and both
  account rows are exactly as they were.
- A request that lists nothing, lists the wrong registration, or comes from an app that does not
  send the list, is refused the same way. A registration that has been switched off is protected
  too: it still cannot be replaced unnamed.
- A member's own earlier row for the token needs no listing.
- The answer says only that alerts could not be turned on. It does not say that anyone holds the
  registration.

**On the phone**

- A registration that has been released for good, or that the member turned off, now stays on the
  phone's record marked `settled` instead of being deleted. It is owed nothing and is never sent
  again. It is kept so the next member can name it. The record still holds a device id and two
  digests, no member and no token. At most six entries; settled ones make room first.
- **A member cannot start turning alerts on within two minutes of another member's attempt on the
  same phone.** That earlier request may still be on its way, and it names the registrations the
  phone knew then. Waiting lets it land first, where it is either refused or correctly replaced.
- If the phone or the server refuses, the phone is taken off remote notifications again (fetching
  the push token had put it back on). Nothing was registered for this member, so whoever does hold
  the registration must not have their alerts shown here. Any other failure leaves the phone as it
  was.
- Turning alerts off settles only that member's registration (B4).

**What the alert carries now.** `kind`, `v` (now `4`) and `binding`. No `eventId`, no `ref`. The
strict schema fails the send if a field is added. The phone ignores every other version, including
the unreleased version 3. A tap on an alert that is for the member signed in opens Travel if they
still have a trip that is not finished; it no longer checks which flight.

**Kept as they were.** The ownership check (`binding` against the member signed in, on arrival and
on tap). The release route and its rule (only the registration it was made for). The offline
queue, the retry interval and the two-minute settle window for releases.

## 3. Files

| File | Change |
|---|---|
| `lib/api-zod/src/travelIntelligence.ts` | `replaces` on the device request; `TRAVEL_ALERTS_HELD_CODE`; alert schema reduced to three fields, version 4; `travelAlertRefInput` removed. |
| `artifacts/api-server/src/lib/travel/repository.ts` | `device()` checks who holds the token before replacing; `TravelAlertsHeld`. |
| `artifacts/api-server/src/routes/travelIntelligence.ts` | Passes `replaces`; answers 409 with the code. |
| `artifacts/api-server/src/lib/travel/monitor.ts` | Sends `kind`, `v`, `binding` only. |
| `artifacts/aforce-os/services/travel/alertBinding.ts` | Settled entries, the two-minute wait, `replaces`, `TravelAlertsRefused`, `disabled(member, deviceId)`; leg check removed. |
| `artifacts/aforce-os/services/travel/alertBindingRuntime.ts` | Sends `replaces`; takes the phone off remote notifications on a refusal. |
| `artifacts/aforce-os/hooks/useTravelIntelligence.ts` | Tells the refusal apart from a sync conflict (both are 409). |
| `artifacts/aforce-os/components/travel/TravelIntelligenceLifecycle.tsx`, `TravelIntelligenceScreen.tsx` | Tap rule; `disabled` call. |

## 4. Tests

All synthetic and offline: stand-in phone and push service, PGlite in process, a listener on
127.0.0.1. No DNS test was run or added. No Docker.

| Suite | Tests | Added |
|---|---|---|
| `artifacts/aforce-os/services/travel/__tests__/alertBinding.test.ts` | 28 | 9 (one retired with the leg check) |
| `artifacts/aforce-os/services/__tests__/travelAlertDeparture.test.ts` | 24 | 5 |
| `artifacts/api-server/src/lib/travel/__tests__/travelAlertPrivacy.test.ts` | 22 | 9 |
| `artifacts/api-server/src/routes/__tests__/travelDeviceRelease.test.ts` | 10 | 3 |
| `artifacts/aforce-os/components/__tests__/travelIntelligenceLifecycle.render.test.tsx` | 4 | 0 (updated) |

```bash
npx vitest run artifacts/aforce-os/services/travel/__tests__/alertBinding.test.ts artifacts/aforce-os/services/__tests__/travelAlertDeparture.test.ts artifacts/api-server/src/lib/travel/__tests__/travelAlertPrivacy.test.ts artifacts/api-server/src/routes/__tests__/travelDeviceRelease.test.ts artifacts/aforce-os/components/__tests__/travelIntelligenceLifecycle.render.test.tsx
```

Result: 5 files, 88 tests, all passed.

```bash
npx vitest run --exclude '**/clerkInstancePairing.test.ts'
```

Result: 934 files passed, 23 skipped; 14,480 tests passed, 100 expected failures, 364 skipped.

```bash
npx tsc --build
```

Result: clean. `tsc -p tsconfig.json --noEmit` in `artifacts/api-server` and `artifacts/aforce-os`:
clean.

Each new rule was removed in turn to confirm a test fails for it, then restored:

| Rule removed | Tests that failed |
|---|---|
| The server's check on who holds the token | 5 |
| The two-minute wait on the phone | 3 |
| Keeping a settled entry after the final acknowledgement | 4 |
| Sending `replaces` | 5 |
| Taking the phone off remote notifications on a refusal | 2 |
| `eventId` put back in the alert | 5 |

Existing tests edited: the alert fixtures use version 4 and three fields; tests that asserted the
phone's record was empty after a release now assert nothing is owed and that the settled entry is
there; server tests where B takes over from A now pass `replaces`. One lifecycle test that could
not fail (it addressed the alert to the wrong member) now addresses the member signed in.

## 5. What cannot be resolved offline, and what remains open

| # | Blocker | What it needs |
|---|---|---|
| O1 | **How late a request can arrive is assumed, not measured.** The two-minute wait relies on a request not landing more than two minutes after it was written. The real limit is the life of the session token the request carries, which the server checks on arrival. That is set in the live Clerk instance and was not read. | Confirm the session token lifetime in the production Clerk instance is under two minutes. If it is longer, raise `REGISTRATION_SETTLE_MS` to match. |
| O2 | **One ordering case is closed only by that wait.** B used the phone, then A, then B again. A's delayed request legitimately names B's earlier registration. If it lands after B has re-enabled, and later than the wait covers, it replaces B. The server cannot tell B's old registration from B's new one. | A value on the device row that changes with every registration (a schema change), or O1 confirmed. |
| O3 | **A phone that cannot name the holder is refused, and stays refused.** If the phone lost its record (app deleted, storage unreadable), or another member's registration was made by a build before this change, the next member cannot turn alerts on there. The phone is taken off remote notifications, so the holder's alerts are not shown, but the holder's row stays on the server. It clears when the holder signs in on that phone and turns alerts on (then off, or signs out), or when the push token changes. Before this change the next member simply took the phone over; that is the behaviour that also let a late request do so. | Founder decision. Options: (a) a schema change that lets the server order requests; (b) the server tells a signed-in phone the holder's digest so it can name it, which reopens a narrow version of O2; (c) a support step that switches the stale row off. |
| O4 | **A late "on" when nobody else holds the token still registers.** A leaves, B signs in and has not enabled alerts; A's delayed request lands and registers A. A's own release switches it off once the two-minute window has passed, but only when the app is open or next opened. In between, the phone is off remote notifications unless B has fetched a push token. Unchanged from Sprint 004. | A server-side order (schema change). |
| O5 | **Server first.** This app with the Sprint 004 server cannot turn alerts on at all: that server rejects the unknown `replaces` field. This server with an older app refuses to turn alerts on wherever another member holds the token, and that app ignores version 4 alerts in the foreground and on tap. | Deploy the server before the app. Founder-controlled; not done here. |
| O6 | **Nothing ran on a device or emulator.** Unchanged from Sprint 004 (R1, R2): that unregistering stops delivery and survives a relaunch, Android token behaviour, and what the notification library hands the app as `data`. | `TRAVEL-2-DEVICE-QA.md` on physical iOS and Android. |
| O7 | **A phone still registered shows the alert in the background** (R3). No app code runs first. The text is generic. Unchanged. | Silent pushes handled by a background task: a native build change. |
| O8 | **Two requests at the same instant were not exercised against real PostgreSQL.** The check locks the row (`FOR UPDATE`) and the token is unique, so the loser of a race is refused or fails. PGlite runs one connection, so this was reasoned, not run. | `test:db` against PostgreSQL. Not run: no Docker. |
| O9 | **`binding` is the same on every alert for one member on one phone.** The push services already see the push token, which identifies the phone; `binding` adds which member of that phone. It is what the ownership check compares, so it stays. | Nothing offline. A per-alert value would need the phone to do more work on arrival; not proposed. |
| O10 | **The hook's 409 handling has no test of its own.** `useTravelIntelligence.request` maps the code to `TravelAlertsRefused`; the refusal path is tested from the runtime down and from the route up, not through the hook. | A hook render test. |
| O11 | The Sprint 004 items R5 to R7 and R9 to R11 are unchanged. | See that document. |

## 6. Not done, not run

Lint. Any device or emulator. Any live server, database, Clerk instance or push service.
`test:db`, `test:integration`, Docker. Every DNS test (`clerkInstancePairing.test.ts` excluded).
No build, workflow, deployment, pull request or merge. No change to `main` or to any earlier
branch. Stop-ship register, beta checklist and `SPRINT004-READINESS.md` not edited; the hold stands.
