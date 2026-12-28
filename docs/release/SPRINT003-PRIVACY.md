# Beta Sprint 003 — Privacy (SS-03, SS-04)

Audit of the code at `main` f271b67 against [Master Directive M64](../../governance/MASTER_DIRECTIVE.md#m64-january-beta-release-gate) and the [stop-ship register](../../governance/AFORCE_OS_STOP_SHIP_REGISTER.md), with the fixes made on this branch.

**Neither item is closed.** Both are M64 items that must be fixed, not accepted. This sprint removed four defects and added regression tests. What still blocks closure is listed under "Still open" and needs founder, counsel or production action that this sprint was not authorized to take.

Scope held: no production change, live call, build, workflow, secret, database, permission, merge, deploy or feature switch. Every test uses synthetic rows on an in-process PostgreSQL (PGlite) or reads source files.

## SS-03 — wearable token protection

### What the audit confirmed already holds
- All four providers (WHOOP, Garmin, Oura, Strava) write through `lib/db/src/providerTokenCrypto.ts`. A keyed write stores ciphertext and an empty string in the plaintext columns.
- A keyless write is refused when `NODE_ENV` is `production`. The `Dockerfile` sets that value.
- The export registry leaves all eight token and sign-in-state tables out as `credential`. The deletion registry purges them.
- On the phone, the WHOOP token is in the Keychain/Keystore (`services/whoopAuth.ts`) and is wiped on account change (`services/userScopeCleanup.ts`).

### Fixed in this sprint
| # | Defect | Fix |
|---|---|---|
| 1 | **Error messages logged on token paths.** A failed token statement's message ends with its bound parameters: the encryption key and the tokens. `providerKit/sweepLoop.ts` logged `err.message` for every provider's sweep, under a comment saying it never did. `whoopFetchSweepBootstrap.ts` and `whoopForegroundRefresh.ts` did the same. Two sign-in-state purge loops passed the whole error to the logger. | All five now log the class name and SQLSTATE only (`describeProviderTokenError`). |
| 2 | **Error message returned over HTTP.** `GET /api/admin/whoop/encryption-status` put `err.message` in its 500 body. Admin-only, but the same leak. | The body carries the class name only. |
| 3 | **Stale ciphertext after a keyless write.** Outside production, a keyless write over an encrypted row updated the plaintext and left the old ciphertext. A later keyed read preferred the old ciphertext and returned a stale token. | The keyless write clears both ciphertext columns, in all four stores. |

### Still open
- **Old plaintext is still in production rows.** The clearing pass is off (`PROVIDER_TOKEN_PLAINTEXT_CLEAR_INTERVAL_MS` unset). How many rows is unknown: production data was not read. Owner: founder go-ahead, then devops.
- **Plaintext columns still exist** and are `NOT NULL`. Dropping them is a founder-approved schema change.
- **The refusal depends on `NODE_ENV`.** A server reachable from the internet with any other value (a hosted dev preview) stores plaintext on a keyless write. No server-side signal for "external beta" exists to key on. Needs a founder decision on whether to refuse everywhere except an explicit local opt-in.
- **Garmin, Oura and Strava keys are absent in production** (variable names checked 2026-12-10, not re-checked here). Those providers cannot write tokens there until set.
- **Real pgcrypto is exercised only in the DB lane**, which was not run this sprint (it needs a database). The unit lane uses stand-in functions.
- **Other log sites.** The new source law covers files named for a provider or the provider kit. Token-adjacent code under other names is not scanned.

## SS-04 — deletion and export completeness, account isolation

### What the audit confirmed already holds
- Every table in `lib/db/src/schema` has a deletion decision and an export decision; tests fail when a table or member-id column is added without one.
- Both executors refuse an empty member id, take the id only from the signed-in session, and are tested against a bystander account in every table.
- Export runs in a read-only, repeatable-read transaction, is rate-limited, and is sent `no-store`.
- Both endpoints are off: `ACCOUNT_FULL_DELETION_ENABLED` and `ACCOUNT_DATA_EXPORT_ENABLED` are set nowhere in the repository.

### Fixed in this sprint
| # | Defect | Fix |
|---|---|---|
| 4 | **An email match could select another account's rows.** `aforce_users.email` is not unique and is never updated after the row is created. If two account rows hold the same address, the export gave one member the other's plan rows and waitlist row, and deletion removed the other's waitlist row. | `readExclusiveAccountEmail` (`accountDeletionExecutor.ts`). When another account holds the same email, nothing is matched by email. The export says so in its left-out list. Deletion leaves those rows and names the table in `unresolvedTables`, which the route already logs as an error. |
| 5 | **JSON columns were exported unfiltered.** Secret-named keys and other members' ids inside a JSON column went into the file. | The column rules now apply at every depth: secret-named keys are dropped (camelCase included) and another account's id is replaced with "another member". |
| 6 | **Raw-SQL tables were outside the completeness law.** The law only read `./schema`. | New test reads every `CREATE TABLE` in `lib`, `artifacts/api-server` and `scripts`. One table was outside the registry: `founder_intelligence`. It is recorded as reviewed (see below). |

Fix 4 changes what deletion does in one case: it now deletes less and reports it. Deletion is switched off, and K-3 is a two-founder decision, so this needs Julius and Brandon to confirm it.

### Still open
- **Both switches are off.** Deletion waits on Julius (K-3) and counsel (the 14 flagged rows). In-app account deletion is a store and privacy-law requirement, so SS-04 cannot close while it is off.
- **Never run against a deployed database or on a phone.**
- **Shared-email rows need a person.** After fix 4, a deleted member's waitlist row can remain when the email is shared. There is no procedure for resolving it.
- **`founder_intelligence` holds the acting founder's account id** in `body.actor` on usage rows. It is outside deletion and export. Needs a founder ruling on whether a founder's own account deletion should clear it.
- **Free text is not filtered.** The export replaces another member's id only when it is a whole value. An id or name written inside a sentence is exported as written.
- **Export leaves out six staff-written record types** until counsel rules. Counsel has not reviewed either registry.
- **Shopify subscriptions are not cancelled** by deletion; the app tells the member how.
- **The register is behind the code.** SS-04's row still says "no data export anywhere"; export stages exist and are off. The register was not edited in this sprint.

## Evidence

Commands, run from the repository root on this branch:

| Command | Result |
|---|---|
| `npx vitest run lib/db artifacts/api-server` | 189 files passed, 23 skipped; 2585 tests passed, 361 skipped (DB lane, no database), 28 expected-fail |
| `pnpm run typecheck:libs` | exit 0 |
| `tsc -p tsconfig.json --noEmit` in `artifacts/api-server` | exit 0 |

New and changed tests, and what they showed with the fixes removed (source stashed, tests kept):

| Test file | Before fix | After fix |
|---|---|---|
| `artifacts/api-server/src/lib/__tests__/providerTokenLogRedaction.test.ts` (new) | 4 of 6 failed | 6 pass |
| `artifacts/api-server/src/routes/__tests__/whoopAdmin.test.ts` (1 test tightened) | 1 failed | 10 pass |
| `lib/db/src/__tests__/providerTokenCrypto.test.ts` (1 test added per provider) | 4 failed | 55 pass |
| `lib/db/src/__tests__/sprint003AccountIsolation.test.ts` (new) | 6 of 9 failed | 9 pass |
| `lib/db/src/__tests__/accountDeletionRawSqlTables.test.ts` (new) | n/a (new law) | 3 pass |

To re-run only these:

```bash
npx vitest run lib/db/src/__tests__/sprint003AccountIsolation.test.ts lib/db/src/__tests__/accountDeletionRawSqlTables.test.ts lib/db/src/__tests__/providerTokenCrypto.test.ts artifacts/api-server/src/lib/__tests__/providerTokenLogRedaction.test.ts artifacts/api-server/src/routes/__tests__/whoopAdmin.test.ts
```

Not run: the DB lane (`pnpm test:db`), the integration lane (Docker), the app suites, any device.

## Changed files
- Token paths: `artifacts/api-server/src/lib/providerKit/sweepLoop.ts`, `whoopFetchSweepBootstrap.ts`, `whoopForegroundRefresh.ts`, `ouraFetchSweepBootstrap.ts`, `whoopAuthStatePurgeBootstrap.ts`, `artifacts/api-server/src/routes/whoopAdmin.ts`, and the four `lib/db/src/*TokenStore.ts`.
- Deletion and export: `lib/db/src/accountDeletionExecutor.ts`, `lib/db/src/accountExportExecutor.ts`.
- Tests: the five files in the table above.
