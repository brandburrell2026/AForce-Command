# Beta Sprint 004 — Privacy (SS-03, SS-04)

Stacked on the Sprint 003 branch at `c6d9b6ae` ([audit](SPRINT003-PRIVACY.md)). Not merged with it. Two changes, both in `lib/db`, both to code paths that are switched off or that only tighten what is allowed.

**Neither stop-ship item is closed.** Nothing was activated. The SS-03 change must not be deployed before the migration below has run; that needs founder approval this sprint did not have.

Scope held: no production change or access, live call, build, workflow, secret, database or data operation, flag, DNS, merge, deploy or pull request. Every test uses synthetic rows on an in-process PostgreSQL (PGlite).

## SS-04 — an email alone never grants export or deletion

### The hole Sprint 003 left
Sprint 003 stopped an email match only when two account rows hold the same address at the same moment. One account row holding an address still selected every row keyed by it. That is wrong in three cases:

| Case | What happens | Whose rows the address points at |
|---|---|---|
| Stale | The account row keeps an address its member no longer signs in with (`aforce_users.email` is written once and never updated). | Whoever uses the address now. |
| Recycled | The mailbox passed to a new person, who opened an account. | The earlier holder's. |
| Formerly shared | Two accounts held the address; one was deleted. The survivor now looks like the only holder. | Possibly the deleted member's. |

### The rule now
An email address is never a match, in export or in deletion. There is no "verified enough" path: no evidence in the database can show that an email-keyed row belongs to the signed-in member.

| | Before | Now |
|---|---|---|
| Export | Read rows where `lower(email)` equals the account email. | No query carries an email. A table with only an email key has no section. Every table with an email key gets one fixed notice in the left-out list, whether or not a row exists, so the notice reveals nothing. |
| Deletion | Deleted the waitlist row matching the account email. | Deletes nothing by email. Counts the rows (a `SELECT`), leaves them unchanged, returns the count in `heldForReview` and the table in `unresolvedTables`. The route logs table names and counts, never the address. |
| Rows tied by member id | Exported and deleted. | Unchanged. |

Two tables have an email key: `early_access_signups` (email only) and `aforce_web_entitlements` (member id, plus email; deletion already retains it for billing).

Changed: `lib/db/src/accountDeletionExecutor.ts`, `lib/db/src/accountExportExecutor.ts`, one log line in `artifacts/api-server/src/routes/accountDeletion.ts`. The Sprint 003 constant `SHARED_EMAIL_LEFT_OUT` is replaced by `EMAIL_ONLY_LEFT_OUT_REASON`.

### What this costs
A deleted member's waitlist row now always stays until a person removes it. Deletion is therefore knowingly incomplete for that one table, and says so on every run. Both endpoints remain off.

## SS-03 — plaintext fallback for wearable tokens

### Audit: every place a token can be stored or read in plaintext

| # | Path | Before | Now |
|---|---|---|---|
| 1 | Keyless write, all four stores | Refused only when `NODE_ENV` is `production`. Any other value stored plaintext, including hosted previews, which run `development` and are internet-reachable. | Refused unless the run is explicitly local (below). |
| 2 | Read with a key, row has no ciphertext | Returned the plaintext token, in every environment. | Returns "not connected" unless explicitly local. |
| 3 | Read with a key, ciphertext fails to decrypt | Fell back to plaintext if any was left on the row. | No fallback unless explicitly local. |
| 4 | Read with a key, only one of the two tokens encrypted | Completed the pair from plaintext. | "Not connected" unless explicitly local. |
| 5 | Read without a key | Returned plaintext. | "Not connected" unless explicitly local. |
| 6 | Clearing pass (`retireProviderTokenPlaintext`) and backfill | Encrypt and compare inside the database. Plaintext is not returned to the server. | Unchanged. This is the migration. |
| 7 | Other code | None found. No file outside the four stores, `providerTokenCrypto.ts` and the clearing bootstrap names the plaintext columns. | — |

Where plaintext is closed the read no longer selects the plaintext columns, so a leftover token never reaches server memory.

"Explicitly local" is one function, `providerTokenPlaintextAllowed`:

| `NODE_ENV` | `PROVIDER_TOKEN_ALLOW_PLAINTEXT_LOCAL_DEV` | Plaintext |
|---|---|---|
| `test` | any | allowed |
| `development` | exactly `1` | allowed |
| `development` | anything else or unset | **closed** |
| `production`, `staging`, unset, empty, any other spelling | any | **closed** |

The new variable is set nowhere in the repository. It does nothing under any `NODE_ENV` other than `development`.

Changed: `lib/db/src/providerTokenCrypto.ts`; comments only in the four `*TokenStore.ts`.

### Migration — required before this code is deployed anywhere with real rows
Deploying this change disconnects every member whose token row has no usable ciphertext. They would have to reconnect the wearable. In order:

1. **Set the three missing keys.** `GARMIN_TOKEN_ENCRYPTION_KEY`, `OURA_TOKEN_ENCRYPTION_KEY` and `STRAVA_TOKEN_ENCRYPTION_KEY` were absent in production when last checked (2026-12-10; not re-checked). Without a key, a provider can neither migrate nor read after this change.
2. **Count** rows still holding plaintext, per provider (`countProviderTokenPlaintextRows`). Unknown today: production was not read.
3. **Run the clearing pass** by setting `PROVIDER_TOKEN_PLAINTEXT_CLEAR_INTERVAL_MS`, on the currently deployed code. It fills missing ciphertext, verifies it decrypts to the stored value, then blanks the plaintext.
4. **Confirm the count is zero**, or accept in writing that the remaining rows (wrong key, mismatched ciphertext) will need a reconnect.
5. **Then** deploy this change.
6. Later, separately: drop the plaintext columns.

Local development: a developer with no key sets `PROVIDER_TOKEN_ALLOW_PLAINTEXT_LOCAL_DEV=1` on their own machine, or sets a key. Hosted previews must set a key.

## Approvals still needed

| # | Decision | Who |
|---|---|---|
| 1 | Steps 1–4 of the migration (secrets, production data, a feature switch). | Founder, then devops |
| 2 | Accept that a hosted preview without a key can no longer connect a wearable. | Founder |
| 3 | Accept that deletion now always leaves the email-keyed waitlist row, and name who reviews held rows, by what evidence, and how fast. No procedure exists. | Julius and Brandon (K-3), counsel |
| 4 | Whether the export notice wording ("Contact support to ask for them") is acceptable; there is no support procedure behind it. | Founder, counsel |
| 5 | Drop the plaintext columns. | Founder |

## Still open

- **Plan access is still granted by email, and that re-labels the row.** `entitlementResolver.ts` matches `aforce_users.email` to `aforce_web_entitlements.email`, grants the plan, and writes the member's id onto the row, replacing another member's id if one was there. After that the row is tied by member id and is exported. So a stale or recycled address can still obtain another person's plan record (plan, renewal dates, purchaser email) through the entitlement path. Not changed here: it decides who gets paid access, which is a billing decision. **This is the main remaining gap in the rule above.**
- Everything listed as open in the Sprint 003 audit that is not named above: old plaintext in production rows, real pgcrypto untested this sprint, token-adjacent log sites, `founder_intelligence`, free text in exports, the six staff-written record types, Shopify cancellation, the stale stop-ship register.
- `NODE_ENV=test` allows plaintext without a second signal. A deployed server with that value would be open.
- Neither change has run against a deployed database or a phone.

## Evidence

Run from the repository root at the head of this branch.

| Command | Result |
|---|---|
| `npx vitest run lib/db artifacts/api-server` | 191 files passed, 23 skipped; 2884 tests passed, 361 skipped (DB lane, no database), 28 expected-fail |
| `pnpm run typecheck:libs` | exit 0 |
| `tsc -p tsconfig.json --noEmit` in `artifacts/api-server` | exit 0 |

New tests, with the source files put back to `c6d9b6ae` and the tests kept:

| Test file | Before fix | After fix |
|---|---|---|
| `lib/db/src/__tests__/sprint004EmailOwnership.test.ts` (new, 23) | 22 failed | 23 pass |
| `lib/db/src/__tests__/sprint004ProviderPlaintextFailClosed.test.ts` (new, 276) | 220 failed | 276 pass |

Some "before" failures are a missing export rather than wrong behaviour (`heldForReview`, `providerTokenPlaintextAllowed` did not exist). The behavioural ones are: other people's rows exported and deleted in all three cases, and plaintext stored and read in every closed environment.

Existing tests changed because they asserted the old behaviour: `accountDeletionExecutor.test.ts`, `accountExportExecutor.test.ts`, `sprint003AccountIsolation.test.ts` (email match removed), `providerTokenCrypto.test.ts` (guard no longer production-only).

To re-run only these:

```bash
npx vitest run lib/db/src/__tests__/sprint004EmailOwnership.test.ts lib/db/src/__tests__/sprint004ProviderPlaintextFailClosed.test.ts lib/db/src/__tests__/sprint003AccountIsolation.test.ts lib/db/src/__tests__/accountDeletionExecutor.test.ts lib/db/src/__tests__/accountExportExecutor.test.ts lib/db/src/__tests__/providerTokenCrypto.test.ts
```

Not run: the DB lane (`pnpm test:db`), the integration lane (Docker), the app suites, any device.
