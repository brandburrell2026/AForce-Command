# Beta Sprint 004 — Access (SS-02: stored Clutch state)

Base: PR #1464 head `0d3fa5ec` (Sprint 003, not merged). Branch: `claude/fervent-mccarthy-hju7q8`. Date: 2026-12-28.

This closes item 5 of the "Still open" table in [SPRINT003-ACCESS.md](./SPRINT003-ACCESS.md): a member whose server row already has `clutchActive = true` kept Clutch for as long as the row said so. The same hole covered a member whose Clutch plan was later canceled, paused or downgraded.

Everything here was checked from source and synthetic local tests only. No build, device run, live call, database read, deploy, workflow or flag change was made. No stored data was changed, and the stop-ship register was not edited.

## What the stored flag granted

| Effect | Where | Before |
|---|---|---|
| Clutch decay boost after a missed confirmation | `POST /api/aforce/confirm`, `routes/aforce/status.ts` | Applied whenever the stored row said Clutch was on |
| `clutchActive` in the state the client's engine reads (the ×1.3 decay multiplier) | Every `userState` response and socket push from `routes/aforce/` | Sent as stored |

## Fix made

`lib/clutchRevalidation.ts` resolves the member's plan again each time the stored flag would be used. It uses the same resolver and the same feature (`clutch_grid`) as the Sprint 003 turn-on gate.

| Case | Result |
|---|---|
| Stored flag off | No lookup. The row is returned as it is. |
| Stored on, plan still grants Clutch | Clutch stays in effect. |
| Stored on, plan revoked (no plan, other plan family, canceled, paused, unknown plan) | No boost. State is sent with `clutchActive: false` and no pending Clutch boost. |
| Stored on, plan lookup fails | Same as revoked. The request still succeeds with the member's ordinary answer. |
| Stored on, no signed-in member | Same as revoked, with no lookup. |
| Development server with no Clerk configured | Stored flag trusted, matching the turn-on gate. |

**Records are preserved.** The module has no database import and writes nothing. The stored `clutch_active` and `clutch_decay_boost_until` stay as they were, so a member whose plan returns resumes without doing anything. A confirmation is still saved when Clutch is withheld, with `in_clutch = false`, because no Clutch treatment was applied to it.

**Isolation.** Members whose stored flag is off never reach the resolver, so no other plan sees a new query or a new way to fail. The resolver, the plan catalog, `requireEntitlement` and every other plan's policy are unchanged. No scoring math, band or status-colour code was touched.

`POST /flags` is unchanged: turning Clutch on still needs a plan (403, or 503 on lookup failure), and turning it off is always allowed.

## Still open

| # | Gap | Why it is not fixed here |
|---|---|---|
| 1 | Inside the resolver, a failed Stripe or web-entitlement query falls back to the cached plan on `aforce_users` without throwing. A member with a cached Clutch plan could keep Clutch through such a failure, here and at the turn-on gate. | The fallback is shared by every plan. Changing it changes other plan policies, which this sprint may not do. Needs a founder ruling. |
| 2 | Rows with a stale `clutch_active = true` are still in the database. They now grant nothing. | No data operations in this sprint. The count is unknown. |
| 3 | A Clutch member with the flag on costs one plan lookup per state response. Members without it cost none. | Accepted for correctness. Not measured under load. |
| 4 | In internal builds, a tester's client flag can still open Clutch screens with no plan. The server sends no Clutch state for them. | Client flag behaviour was settled in Sprint 003 (SS-01) and is not changed here. |
| 5 | Journal snapshots still store a client-sent `clutchActive` label. | History label only; it grants nothing. |
| 6 | Items 1–4 and 6–9 of the Sprint 003 table. | Unchanged. |
| 7 | Nothing was verified on a device or against the production Clerk instance. | No builds or live calls permitted. |

## Evidence

Run from the repository root after `pnpm install --frozen-lockfile`.

| Command | Result |
|---|---|
| `npx vitest run artifacts/api-server/src/routes/aforce/__tests__/clutchStoredRevalidation.test.ts artifacts/api-server/src/routes/aforce/__tests__/clutchStateEntitlement.test.ts` | 2 files, 114 tests passed |
| The new file with the five route changes stashed | 34 of 93 failed, as expected |
| `npx vitest run artifacts/api-server` | 176 files passed, 19 skipped; 2,455 tests passed, 288 skipped, 28 expected failures |
| Same command on the base commit | 175 files passed; 2,362 tests passed. The difference is the 93 new tests. |
| `pnpm run typecheck:libs`, then `npx tsc -p tsconfig.json --noEmit` in `artifacts/api-server` | exit 0 |

The app (`artifacts/aforce-os`) suites and the database-backed suites were not run; no app file changed.

### New regression tests

`artifacts/api-server/src/routes/aforce/__tests__/clutchStoredRevalidation.test.ts` (93 tests). Requests are dispatched straight into the real routers, so no socket is opened. The resolver, state helpers, socket hub and database are mocked. Covers:

- the decision for each revoked plan, each Clutch plan, three kinds of lookup failure, no member, and the development bypass;
- `/confirm`: no boost on revocation or lookup failure, the confirmation still saved, nothing written to clear the flag, the boost kept for a valid plan with a single lookup;
- `GET /state`, `/energy`, `/signals`, `/urine`, `/checkin` and `/language`: revoked, lookup failure, valid plan, and flag off with no lookup;
- the socket push carrying the revalidated state;
- `/flags` behaving as in Sprint 003;
- a source check that no file in `routes/aforce/` emits a `userState` that skipped the revalidation, and that the module cannot write.

One Sprint 003 test was updated: the `/confirm` case that expects the boost now supplies a Clutch plan, since the stored flag alone no longer earns it.

## Changed files

- `artifacts/api-server/src/lib/clutchRevalidation.ts` (new)
- `artifacts/api-server/src/routes/aforce/status.ts`, `state.ts`, `intake.ts`, `social.ts`, `shared.ts`
- `artifacts/api-server/src/routes/aforce/__tests__/clutchStoredRevalidation.test.ts` (new)
- `artifacts/api-server/src/routes/aforce/__tests__/clutchStateEntitlement.test.ts`
- this document
