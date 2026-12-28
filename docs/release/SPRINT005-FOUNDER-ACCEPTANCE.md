# Beta Sprint 005 — founder acceptance record

**Verdict: HOLD. No outside tester may be invited.** This record is for Julius and Brandon to fill
in. Every box below is open and stays open until a founder ticks it. Nothing here was approved,
ticked or accepted on a founder's behalf.

Built on #1473 `a6b73ae8`. Offline and synthetic only: no build, submission, deployment, workflow,
migration, flag, secret, live call or stored record. `eas.json` and the earlier branches were not
edited.

```bash
node scripts/release/release-hold.mjs
```

```bash
node --test scripts/release/release-hold.test.mjs
```

## 1. Release-hold fixes in this sprint

Three cases where the Sprint 004 check read CLEAR and should not have.

| # | False clear | Now | Code |
|---|---|---|---|
| S5-1 | A submit profile not named for the external beta passed. EAS can send any build through any submit profile. | Any submit profile holds, under any name. It is a manual hold: no file change clears it, only the recorded release authorization. `eas.json` is unchanged, so `submit.production` holds the gate today. | `SUBMIT_ROUTE_MANUAL_HOLD` |
| S5-2 | A build profile extending a parent that is not defined was skipped. | Held: what it inherits cannot be shown. No committed profile is affected. | `EXTENDS_UNRESOLVED` |
| S5-3 | A checklist item in a form the script does not count (box without a bullet, in a table, heading or code fence; ballot or tick symbol; HTML checkbox; a table cell that only says unfinished; a second box on one line) was ignored when a ticked box sat beside it. | Held. A checklist with no box is still held as empty. The committed checklist has no such line. | `CHECKLIST_UNRECOGNIZED` |

Result today: exit 1, **4 of 6** checkable gates held (`PREFLIGHT`, `CLERK_PAIRING`, `SUBMIT_ROUTE`,
`CHECKLIST`); `ENV_FILES` and `ISOLATION_MARKER` clear. `SUBMIT_ROUTE` was clear in
`SPRINT004-READINESS.md`; this record supersedes that row. Exit 0 is never a release authorization.

Known limit of S5-3: it detects box-like marks and unfinished table cells. A checklist written as
plain prose is not detected, except that a file with no box at all is held.

## 2. Clerk evidence

State: client and server are on the development Clerk instance. Both guards block.
`docs/release/evidence/clerk-pairing.json` does not exist, and none was created.

Steps and the evidence template are in `docs/release/CLERK-PAIRING-CHECKLIST.md` (sections A–F).
The guard accepts only evidence produced by `scripts/verify-clerk-pairing.mjs` on the production
deployment, at most 14 days old, with no secret in the file.

- [ ] Production Clerk migration approved and carried out (`governance/PRODUCTION-CLERK-MIGRATION-PLAN.md`) — founder
- [ ] Evidence file recorded from one run of the verify script; guard reports `server evidence: ACCEPTED` — founder
- [ ] Guard prints `PAIRED` for all four binaries and the preflight exits 0
- [ ] Sign-in works on a fresh install; a token from another instance is refused with 401 (D4)

Gates: `M64_PRODUCTION_CLERK`, `M64_SERVER_DENIALS`.

## 3. iPhone matrix

Nothing has run on a device. Record build number, iOS version, date and tester for each cell.
The scripts are `SPRINT004-READINESS.md` section 3 (Parts 6–10) and Parts 1–5 of
`docs/privacy/MEMBER-ISOLATION-BETA-SPRINT-002.md`.

| Pass | SE-class small screen | Standard | Pro Max |
|---|---|---|---|
| Approved journey, cold launch, sign-in, Home | | | |
| Two accounts on one phone: reminders (Part 6) | | | |
| Live Activity ended on member change (Part 7) | | | |
| Cold start, same and different member (Part 8) | | | |
| Gentle Hydration per member (Part 9) | | | |
| Apple Health across members (Part 10) | | | |
| Travel alerts when the phone changes hands (#1475, #1476) | | | |
| One Breath two-investor-call test | | | |
| HydroScan and Travel as approved | | | |

- [ ] Every cell recorded with evidence, no cross-member data seen — founder

An empty cell is NOT VERIFIED. Android is out of beta scope and is a founder decision (section 6).
Gates: `M64_DEVICE_JOURNEY`, `M64_TWO_ACCOUNT_IPHONE`, `M64_ONE_BREATH`, `M64_HYDROSCAN_TRAVEL`.

## 4. Circle moderation

**Circle stays disabled for outside testers until moderation is validated.** Membership and sharing
flags default to off and were not touched. Block, unblock and report are written but not installed:
the migration is not applied, so the safety routes answer 503 and the app hides the controls. SS-08
is open.

Validated means all of these, each with evidence:

- [ ] Migration applied by the founder; `GET /api/circle/safety/status` answers available
- [ ] Every tester build includes the Blocked people screen
- [ ] A named reviewer, a response time, and the outcome for a reported member are written down
- [ ] Server denial D10 observed as an outside tester
- [ ] Decision on minors recorded
- [ ] Non-English block and report wording reviewed, or shown in English

Gate: `CIRCLE_MODERATION`. Runbook: `docs/runbooks/circle-safety.md`.

## 5. Rollback

**This branch.** Revert its commit. It changes one script, its test and this record. No data,
configuration or build is affected.

**A release.** The levers are in `SPRINT004-READINESS.md` section 6: stop invitations, expire the
build, republish the last good update, server kill switch, server redeploy, sign-in. None has been
rehearsed, and nobody is named to watch.

- [ ] Named watcher for the first sessions — founder
- [ ] Each lever rehearsed and recorded
- [ ] Stop conditions ratified

Gate: `MONITORING_ROLLBACK`.

## 6. Decisions for the founders

- [ ] Stop-ship SS-01, SS-02, SS-03, SS-04, SS-05 and SS-26 fixed (`M64_S1_STOP_SHIP`; cannot be accepted in writing)
- [ ] `submit.production`: keep it and clear `SUBMIT_ROUTE` only by the release authorization, or remove it from `eas.json` (a config change, not made here)
- [ ] Android: the checklist line "recorded, not waived" keeps `CHECKLIST` held until decided
- [ ] WHOOP stays off for the external beta
- [ ] Apple Health belongs to the phone, not the account: tester instruction and consent wording
- [ ] Circle: section 4, including minors
- [ ] Clerk production migration date
- [ ] Independent Codex review complete with no critical blocker (`M64_CODEX_REVIEW`)
- [ ] Release authorization by both founders recorded (`M64_FOUNDER_AUTHORIZATION`)

## 7. Review order for #1464–#1476

All thirteen are open drafts. Review each stack from its base upward; a child cannot be judged
without its parent.

| Order | Pull requests | Base chain | Note |
|---|---|---|---|
| 1 | #1471 → #1473 → this branch | `main` | Release hold. This branch sits on #1473. |
| 2 | #1471 → #1475 → #1476 | `main` | Travel alerts on a shared phone. Shares #1471 with row 1. |
| 3 | #1466 → #1468 → #1474 | `main` | `db-lane` is red on #1466 and #1468 and green only on #1474. Judge the stack at #1474; do not take the first two alone. |
| 4 | #1464 → #1467 | `main` | Flag writes and Clutch access. |
| 5 | #1465 → #1469 | `main` | Alcohol logging; One Breath cancellation and retry. |
| 6 | #1470 | `main` | Standalone. Shopify plan grants. |
| 7 | #1472 | `main` | Standalone. Evidence and blockers record; read last. |

- [ ] Review order accepted, or changed — founders

## 8. Gaps

- Nothing ran on a device, simulator or build.
- The full test suite and the type-check were not re-run for this change; only the release scripts' suites were.
- `SPRINT004-READINESS.md`, the stop-ship register and the beta checklist were not edited.
- CI for this branch has not run: no pull request was opened.
