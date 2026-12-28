# Beta Sprint 005 — Privacy (SS-03, SS-04)

Stacked on the Sprint 004 follow-up at `0a9b7183` (pull request 1474; audits: [Sprint 003](SPRINT003-PRIVACY.md), [Sprint 004](SPRINT004-PRIVACY.md)). Not merged with it.

**Neither stop-ship item is closed. Both stay blocked.** Nothing was activated. Deletion and export remain switched off. The wearable token migration has not run, and the new readiness check cannot approve it.

Scope held: no production change or access, live call, build, workflow, secret, database or data operation, flag, migration, DNS, Docker, merge, deploy or pull request. No Shopify or billing logic was changed. Every test uses synthetic rows on an in-process PostgreSQL (PGlite) or synthetic summaries.

## SS-04 — account for what deletion and export leave behind

### What the audit found
Sprint 004 stopped deleting or exporting on an email match and counted the waitlist rows it held. Five things were still wrong or unsaid:

| # | Gap | Effect |
|---|---|---|
| 1 | `POST /api/account/delete` answered `status: "deleted"` whatever the data step left behind. | A deletion that held rows for review was reported to the app as complete. |
| 2 | Plan rows filed under the account email, but not tied to the member by id, were retained and never counted or named. | Held records missing from the account. |
| 3 | A repeat run finds no account row, so it has no email to look with. It reported nothing held. | After a failed sign-in step, the retry answered "deleted" with the held rows still there. |
| 4 | A table whose parent table is missing was listed as cleanly skipped. | Its rows stay, unreported. |
| 5 | Rows kept on purpose (billing, another member's record) were not counted. The export had no statement of completeness, and its log line said "export complete". | No account of what remains; a log that overstated. |

### What changed
| | Before | Now |
|---|---|---|
| Deletion result | `heldForReview` counted purge-keyed email rows only. | Also counts retain-keyed email rows the member id does not select. Adds `retained` (rows kept on purpose, by member id), `uncheckedTables` (email-keyed tables a run could not check) and `complete`. No row is counted twice. |
| Repeat run | Empty result. | Names the email-keyed tables as not checked. `complete` is false. |
| Parent table missing | `skippedTables`. | `unresolvedTables`. A table that is itself absent is still a clean skip. |
| `POST /delete` answer | Always `status: "deleted"`. | `"deleted"` only when the result says `complete: true` and names nothing held, unresolved or unchecked. Otherwise `"deleted_pending_review"`, with `complete: false` and three counts. No table name reaches the member. A result that does not say it is complete is treated as not complete. |
| App (`services/accountDeletion.ts`) | Would have read the new status as "nothing deleted". | Reads it as deleted, with `recordsHeldForReview` set. The screen is unchanged (see approvals). |
| Export document | No completeness field. | `complete`, true only with nothing left out, cut short or missing. One added line in `about` when it is not. The value is the same whether or not an email-keyed row exists. |
| Export log | "export complete". | "export sent", with `complete`. |

### What did not change
Deletion removes exactly the rows it removed at `0a9b7183`. Every statement this sprint adds is a `SELECT`. Export reads exactly the rows it read before, and still sends no email address to the database. Both are asserted by test against bystander rows and against the statements sent.

Changed: `lib/db/src/accountDeletionExecutor.ts`, `lib/db/src/accountExportExecutor.ts`, `artifacts/api-server/src/routes/accountDeletion.ts`, `artifacts/api-server/src/routes/accountExport.ts`, `artifacts/aforce-os/services/accountDeletion.ts`.

### What this costs
With the production registry, a repeat deletion call can never answer `"deleted"`: it cannot check. And any member with a waitlist row or an unclaimed plan row under their email gets `"deleted_pending_review"` on the first call. That is accurate, and it means most deletions will wait on the manual review procedure, which does not exist yet.

## SS-03 — readiness check before the wearable token migration

New file `lib/db/src/providerTokenMigrationReadiness.ts`. Nothing calls it.

- `summarizeProviderTokenRows` reads one token table and returns counts: rows, rows holding plaintext, rows without ciphertext, rows whose ciphertext was tried against the key, rows that failed. `SELECT` only. No token, key or member id is returned; decryption happens inside the database and only "did it decrypt" comes back.
- `assessProviderTokenMigrationReadiness` is pure. It takes a summary and lists blockers.

| Blocker | Meaning |
|---|---|
| `synthetic_summary` | The summary is marked synthetic. Always blocked, whatever the numbers. |
| `summary_time_missing`, `summary_stale` | A database summary with no time, older than 24 hours, or dated in the future. |
| `provider_missing` | One of the four providers has no counts. |
| `key_not_configured` | No encryption key for that provider. |
| `plaintext_rows_remain` | The clearing pass has not finished. |
| `rows_without_ciphertext` | Rows that would be disconnected by the deploy. |
| `decrypt_not_checked`, `decrypt_failed` | Ciphertext not tried against the configured key for every row, or rows that do not decrypt. |
| `invalid_summary` | Wrong shape, impossible counts, or any field the check does not know. An unknown field is refused, so a summary cannot carry a token or a key. |

The best answer is `ready_for_founder_review`. `deployAllowed` is always `false`. Only synthetic summaries were used this sprint, so the migration is **blocked** and stays blocked until someone with production access produces a database summary and a founder approves the steps in the [Sprint 004 migration order](SPRINT004-PRIVACY.md#migration--required-before-this-code-is-deployed-anywhere-with-real-rows).

Not done: no script reads a database and no key was read. How the production summary is produced, and by whom, is decision 1 below.

## Pending manual decisions

Audited from the Sprint 003 and 004 lists. None has been made. Items 8–10 are new.

| # | Decision | Who | Blocks |
|---|---|---|---|
| 1 | Set the Garmin, Oura and Strava keys; count plaintext rows; run the clearing pass; confirm zero. Now also: produce a database summary and pass the readiness check. | Founder, then devops | SS-03 |
| 2 | Accept that a hosted preview without a key cannot connect a wearable. | Founder | SS-03 deploy |
| 3 | Name who reviews held rows, on what evidence, and how fast. No procedure exists. | Julius and Brandon (K-3), counsel | SS-04 |
| 4 | Export notice wording ("Contact support to ask for them"); no support procedure stands behind it. | Founder, counsel | SS-04 |
| 5 | Drop the plaintext token columns. | Founder | SS-03 |
| 6 | Turn deletion on (K-3; the 14 counsel-flagged rows). Turn export on (counsel review of the export registry). | Julius, Brandon, counsel | SS-04 |
| 7 | Whether a founder's own deletion clears `founder_intelligence`. | Founder | SS-04 |
| 8 | **New.** What the app tells a member whose deletion is pending review. The flag reaches the app; the screen still shows "Your account is deleted." and nothing more. New copy needs brand and counsel sign-off in six languages. | Founder, counsel | SS-04 |
| 9 | **New.** Wording of the export line "This file is not a complete copy…". | Founder, counsel | SS-04 |
| 10 | **New.** Whether unclaimed plan rows under a deleted member's email (billing records, retained) should go to the same review as waitlist rows, or be ruled retained without review. They are counted as held until ruled. | Founder, counsel | SS-04 |

## Still open

- **Plan access is still granted by email**, and the grant writes the member's id onto the row (`entitlementResolver.ts`). A stale or recycled address can still obtain another person's plan record that way. Not touched: it is billing logic, out of scope by instruction. This remains the main gap in the "email is not ownership" rule.
- Shopify subscriptions are not cancelled by deletion. Not touched.
- `NODE_ENV=test` allows plaintext tokens with no second signal.
- Real pgcrypto is exercised only in the DB lane, not run. The unit lane uses stand-in functions.
- Old plaintext in production rows; token-adjacent log sites outside provider-named files; free text in exports; the six staff-written record types; the stale stop-ship register. All as listed in Sprint 003.
- The app's export file keeps `about`, `contents`, `leftOut` and `data` only, so the new `complete` field does not reach the member's file. The added `about` line does.
- Nothing here has run against a deployed database or a phone.

## Evidence

Run from the repository root at the head of this branch, after `pnpm install --frozen-lockfile --ignore-scripts`.

| Command | Result |
|---|---|
| `npx vitest run lib/db artifacts/api-server` | 194 files passed, 23 skipped; 3011 tests passed, 362 skipped (DB lane, no database), 28 expected-fail |
| `npx vitest run artifacts/aforce-os/services/__tests__/accountDeletion.test.ts artifacts/aforce-os/components/profile/__tests__/deleteAccountScreen.render.test.tsx artifacts/aforce-os/services/__tests__/accountExport.test.ts` | 3 files, 35 tests passed |
| `pnpm run typecheck:libs` | exit 0 |
| `tsc -p tsconfig.json --noEmit` in `artifacts/api-server` and in `artifacts/aforce-os` | no errors |

New and changed tests, with the five source files put back to `0a9b7183` and the tests kept:

| Test file | Before fix | After fix |
|---|---|---|
| `lib/db/src/__tests__/sprint005HeldRecordAccounting.test.ts` (new, 18) | 13 failed | 18 pass |
| `artifacts/api-server/src/routes/__tests__/fullAccountDeletionEndpoint.test.ts` (6 added) | 7 failed | 18 pass |
| `artifacts/api-server/src/routes/__tests__/accountExportEndpoint.test.ts` (1 tightened) | 1 failed | 22 pass |
| `artifacts/aforce-os/services/__tests__/accountDeletion.test.ts` (2 added) | 1 failed | 9 pass |
| `lib/db/src/__tests__/sprint005ProviderTokenMigrationReadiness.test.ts` (new, 80) | n/a (new module) | 80 pass |

Earlier tests changed because the result now says more: `accountDeletionExecutor.test.ts`, `sprint003AccountIsolation.test.ts`, `sprint004EmailOwnership.test.ts` (plan rows counted as held; `accountRowFound` returned), `accountDeletionStage3.test.ts` (review counts in each answer; the retry is pending review).

To re-run only these:

```bash
npx vitest run lib/db/src/__tests__/sprint005HeldRecordAccounting.test.ts lib/db/src/__tests__/sprint005ProviderTokenMigrationReadiness.test.ts lib/db/src/__tests__/sprint004EmailOwnership.test.ts lib/db/src/__tests__/sprint003AccountIsolation.test.ts lib/db/src/__tests__/accountDeletionExecutor.test.ts artifacts/api-server/src/routes/__tests__/fullAccountDeletionEndpoint.test.ts artifacts/api-server/src/routes/__tests__/accountDeletionStage3.test.ts artifacts/api-server/src/routes/__tests__/accountExportEndpoint.test.ts artifacts/aforce-os/services/__tests__/accountDeletion.test.ts
```

Not run: the DB lane (`pnpm test:db`), the integration lane (Docker), the full app suite, any device.
