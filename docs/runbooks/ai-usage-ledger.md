# AI usage ledger

One row per AI provider call, so spending can be measured per feature and per member and, later, capped from one shared place.

**Status: code only. Not switched on anywhere.** The table does not exist in production and the secret is not set. With either missing, the recorder writes nothing and the app behaves exactly as before.

## What a row holds

| Column | Meaning |
|---|---|
| `request_id` | Keyed digest of the provider's call id. Primary key, so a replayed write is dropped |
| `member_ref` | Keyed digest of the member id (HMAC-SHA256). Not the member id |
| `provider`, `model`, `feature` | For example `openai`, `gpt-5.4`, `concierge.message` |
| `input_tokens`, `cached_input_tokens`, `output_tokens` | Counts the provider reported |
| `estimated_cost_micro_usd`, `price_version` | List-price estimate in millionths of a dollar, and which price table produced it. Empty when the model has no listed price or the provider reported no usage |
| `status`, `error_code` | `ok` or `error`, with a short machine code |
| `created_at` | When |

It holds no prompt, reply, health value, image, audio, credential, email or member id, and has no free-text or JSON column that could. Tests fail if such a column is added, and the table itself refuses a `member_ref` that is not a 64-character digest.

## What is recorded today

| Feature | Recorded | Cost estimate |
|---|---|---|
| Concierge messages and briefings | Yes, every model call including automatic retries | Yes |
| Smart Capture | Yes | Yes |
| Spatial Studio | Yes | No. Its model is not in the price table, so rows are counted as unpriced rather than guessed |
| Voice | No. It is billed by character, not token. Not built |

A failed provider call is recorded as `error` with zero tokens and no estimate, because the provider reported nothing to estimate from.

## To switch it on (each step needs founder approval)

1. Apply `lib/db/migrations/20261214_ai_usage.sql` to the database. It creates one new table and touches nothing else. It can be run twice safely.
2. Set `AI_USAGE_PSEUDONYM_KEY` on the API service to a random value of at least 32 characters, for example the output of `openssl rand -base64 48`. Store it like any other secret.
3. Restart the service.

Do step 1 before step 2. If the key is set while the table is missing, the recorder logs one warning and stays off until the next restart.

**The key cannot be changed casually.** A new key gives every member a new pseudonym, so their earlier rows no longer add up with their later ones. Losing the key has the same effect.

## Reading it

`createAiUsageRepo(db)` in `lib/db` gives `totalsForMember`, `totalsForAll` and `purgeMember`. Totals report priced spend and, separately, how many calls had no estimate, so a total is never mistaken for complete.

Nothing reads the ledger yet. Budgets, alerts and caps are a later, separately approved step.

## Account deletion

Founder direction, 14 December 2026: a member's usage rows are purged when their account is deleted.

Full account deletion deletes the member's ledger rows in the same transaction as the rest of their data. The rows hold no member id, so the deletion route computes the member's pseudonym and the deletion registry step (`aforce_ai_usage.member_ref`) deletes by it. If the table does not exist yet, the step is skipped and reported, as for any other table.

What is kept: nothing per member. The ledger is a cost estimate, not a billing record; provider invoices are the financial record. Deleting a member's rows lowers historical totals by that member's share.

**Retention is not reviewed by counsel.** If a member-free aggregate of AI spend must be kept, the design is a daily rollup table (day, provider, model, feature, calls, tokens, cost; no member reference) written before rows are purged. It is not built. The registry entry carries the counsel flag.

### Rotating the secret

Set the new secret in `AI_USAGE_PSEUDONYM_KEY` and move the old one into `AI_USAGE_PSEUDONYM_KEY_PREVIOUS` (comma-separated if there are several). Previous secrets are never used to write; they exist so deletion can still find rows written under them. A member's totals do not join across a rotation.

Remove a previous secret only when no rows written under it remain. After it is destroyed, rows written under it can be matched to a member by no one, this service included: they can no longer be deleted per member, and they are no longer linkable to a person.

### Limits

- A model call still in flight when deletion commits can write one row afterwards. It carries a pseudonym for an account that no longer exists.
- The health-data-only deletion path (not full account deletion) does not touch the ledger.

## Rollback

- Stop recording: remove `AI_USAGE_PSEUDONYM_KEY` and restart.
- Remove the data: `DROP TABLE IF EXISTS aforce_ai_usage;` Nothing else depends on it.
- Remove the code: revert the pull request. Member-facing behaviour is unchanged either way.
