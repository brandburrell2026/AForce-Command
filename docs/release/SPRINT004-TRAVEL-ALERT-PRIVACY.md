# Beta Sprint 004 follow-up — Travel flight-change alerts on a shared phone (gap G5)

> **Updated by Beta Sprint 005.** R4 below, the alert's fields (`ref` and `eventId` are no longer
> sent) and the phone's record after a release have changed. See
> `SPRINT005-TRAVEL-ALERT-FOLLOWUP.md`, which is current where the two differ.

Stacked on draft #1471 (`9e861091`). Not merged, not deployed, nothing activated.
No database schema change. No flag, environment value or production data was read or changed.

## 1. What was wrong

A flight-change alert is sent by the server to the phone's push token. The token belongs
to the phone, not to the member. Five things followed from that.

| # | Finding | Where |
|---|---|---|
| A1 | **The sign-out release almost never worked.** The app did try to switch the registration off when the member changed, but with a session token captured when the screen mounted. Clerk session tokens last about a minute, so the request was usually rejected, and the rejection was swallowed. Offline it could not work at all, and nothing retried it. | `TravelIntelligenceLifecycle.tsx` |
| A2 | **An alert reaches the Lock Screen without any app code running.** The ownership check only runs when the app is in the foreground or the alert is tapped. In the background the operating system shows it. So a registration left on the server meant member A's "Travel update available" appeared in member B's session. | `monitor.ts`, `pushNotifications.ts` |
| A3 | **The alert carried a digest of the member's account id** (`ownerHash`, an unsalted SHA-256 of the Clerk user id), plus the trip id and leg id, through Expo and Apple/Google. The digest is the same on every alert, so it identifies the member to anyone who holds the id. | `monitor.ts` |
| A4 | **A registration could finish after the member had left.** Getting a push token takes a permission prompt and a network call. Nothing recorded the registration until the server had answered, so a registration still in flight at sign-out had nothing to release it. | `TravelIntelligenceScreen.tsx` |
| A5 | **A late "off" erased the next member** (reported during this work, reproduced in PGlite). `repo.device(A, phone, …, hash, true)`, `repo.device(B, phone, …, hash, true)`, then a delayed `repo.device(A, phone, …, hash, false)` deleted B's registration and wrote A's row back. The "replace whoever holds this token" step ran for an "off" as well as an "on". | `repository.ts` |

The legacy `/travel` route was checked for A5. It is a flight-status lookup only: it stores no
device, token or alert, so it has no such case. A test pins that.

## 2. What changed

**On the phone**

- A record of each alert registration is written *before* the request is sent
  (`services/travel/alertBinding.ts`). It holds the device id and two digests. It names no
  member and no push token.
- When a member leaves (sign-out, replaced by another member, or the app reopened as someone
  else), the sweep added in Sprint 004 now also:
  1. takes the phone off remote notifications, and switches off the notification library's
     setting that would register it again at the next launch. This needs no network;
  2. marks every registration as owed a release, then tells the server;
  3. takes down any flight-change alert already on the Lock Screen.
- If the server cannot be reached, the release stays on the phone and is retried at launch and
  whenever the app comes forward, until the server acknowledges it.
- A release acknowledged within two minutes of a registration attempt is not treated as final.
  It is sent again after the two minutes, in case the registration landed after it.
- Enabling alerts checks the member is still signed in after the push token arrives and again
  after the request settles. If they have gone, nothing is registered, or it is released.
- An alert is shown or opened only if it carries the digest the phone computes for the member
  signed in. Anything else, including the old format, is ignored.

**On the server**

- The alert now carries `kind`, `v`, `binding`, `ref`, `eventId` and nothing else. `binding` and
  `ref` are digests that include the phone's random device id, which only the phone and the
  server know. A strict schema fails the send if a field is added.
- New route `POST /travel/intelligence/device/release`. It needs no sign-in, because the member
  has already gone. The body is `{ deviceId, proof, binding }`. It can only switch one
  registration off, returns the same answer whether or not anything matched, and is behind the
  same activation gate as the rest of Travel Intelligence (503 while the pilot is off).
- A release only applies to the member it was made for, so a late release from A cannot switch
  B off.
- An "off" (`enabled: false`) now changes only the caller's own row. It creates nothing,
  deletes nothing and never changes a stored token (A5).

**Member data.** Trips, observations, the TravelGate link, the account row and the device row
are all kept. A release sets `enabled=false` on one device row and supersedes its queued
alerts. The member turns alerts on again when they sign back in.

## 3. Tests

All synthetic and offline: stand-in phone and push service, PGlite in process, a listener on
127.0.0.1. No DNS test was run or added.

| Suite | Tests | Covers |
|---|---|---|
| `artifacts/aforce-os/services/travel/__tests__/alertBinding.test.ts` | 20 | The rules: order, offline queue, settle window, two members on one token, what is stored and sent, alert ownership. |
| `artifacts/aforce-os/services/__tests__/travelAlertDeparture.test.ts` | 19 | The real sweep and scope machine: sign-out, A→B, restart as B, restart signed out, flag off, offline then online, registration in flight. |
| `artifacts/api-server/src/lib/travel/__tests__/travelAlertPrivacy.test.ts` | 13 | Alert payload, release, and late requests including the A5 reproduction. |
| `artifacts/api-server/src/routes/__tests__/travelDeviceRelease.test.ts` | 7 | The route: no sign-in, no information returned, strict body, activation gate, legacy route. |

```
npx vitest run artifacts/aforce-os/services/travel/__tests__/alertBinding.test.ts \
  artifacts/aforce-os/services/__tests__/travelAlertDeparture.test.ts \
  artifacts/api-server/src/lib/travel/__tests__/travelAlertPrivacy.test.ts \
  artifacts/api-server/src/routes/__tests__/travelDeviceRelease.test.ts
```

Four rules were removed one at a time to confirm a test fails for each: the old "off" path
(5 failures), the release step in the sweep (8), treating the first acknowledgement as final
(1), and putting `ownerHash` back (3).

Three existing tests were edited: `accountSwitchIsolation` and `identityScopeLaws` now expect
the added `travel-alerts-release` step, and `travelIntelligenceLifecycle.render` uses the new
alert format (two cases added). No assertion was removed.

## 4. Residual risks

| # | Risk |
|---|---|
| R1 | **Nothing ran on a device.** In particular, that unregistering stops delivery, and that it survives a relaunch, rests on reading the library source (`expo-notifications` 0.32.17), not on a phone. |
| R2 | **Android.** Unregistering deletes the FCM token, which needs a connection. Offline it fails; the failure is reported in code but the phone stays registered until the server release gets through. Android may also issue a new token at next launch. |
| R3 | **A phone still registered shows the alert in the background.** No app code runs first. The text is generic ("Travel update available") and carries no trip detail, but it does tell whoever holds the phone that the previous member has a trip. Closing this fully needs silent pushes handled by a background task, which is a native build change. |
| R4 | **A late "on" from A after B has enabled alerts still takes the phone over.** The server cannot order two requests without a new column. The window is the 15 seconds before the app abandons the request. A's own release then switches A off within two minutes, but B's registration is gone and B has to enable alerts again. |
| R5 | **Builds without per-member storage do not notice a member replaced while the app was closed** (Sprint 004 gap G2). A's registration then stays until a departure in a running session, or until B enables alerts. The external beta is not such a build. |
| R6 | **A release the server never acknowledges stays queued.** While the pilot is off the route returns 503, so the release waits. The phone being unregistered is the only protection in that time. Retries are at least ten minutes apart. |
| R7 | **A phone that loses the record cannot tell the server.** App deleted, phone wiped, or secure storage unreadable: the server row stays on until the token dies or someone else enables alerts there. Registrations made by earlier builds have no record either. |
| R8 | **Server and app must ship together.** An older app with this server, or this app with an older server, ignores alerts in the foreground and does not open them on tap. Background banners still show. |
| R9 | **Alerts are not restored on sign-in.** The member has to turn them on again, and the screen does not show whether they are on. |
| R10 | **The release route takes no sign-in.** It is limited to 20 requests a minute per address and needs three values only the phone holds. The worst a caller with those values can do is switch that phone's alerts off. |
| R11 | The Travel device id is still one per phone (G9). The old sign-out request with the stale token (A1) was left in place; it is harmless and now redundant. |

## 5. Not done, not run

Lint. Any device or emulator. Any live server, database or push service. `test:db` and
`test:integration`. Every DNS test (`clerkInstancePairing.test.ts` was excluded from the wider
run). No build, workflow, deployment, pull request or merge. Stop-ship register and beta
checklist not edited.
