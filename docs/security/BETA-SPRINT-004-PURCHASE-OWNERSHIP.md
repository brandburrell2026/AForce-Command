# Beta Sprint 004 — Purchase ownership: web entitlement no longer follows an email

**Status:** DRAFT for founder review and independent Codex verification. Not merged, not deployed.
**Scope:** `artifacts/api-server/src/lib/entitlementResolver.ts` (web/Shopify rail only) and its tests.
**Not touched:** Shopify webhook, Stripe checkout and webhooks, database schema and data, feature flags, the app client.

## What was wrong

`resolveEntitlement` granted the Command plan (`athlete`) to any signed-in member whose stored
email equalled the email on an active `aforce_web_entitlements` row. On that match it also wrote
the reader's id into the row's `user_id`, whoever the row belonged to before.

So the purchase followed an email string, not a person:

- **Grant on email only.** The row's email is whatever Shopify sent with the order. The member's
  email is their Clerk-verified primary email, stored once and never refreshed. Equal strings
  were treated as proof that this member made that purchase.
- **Reassignment.** A row already bound to member A was re-bound to member B if B read with a
  matching stored email. Nothing recorded that the owner changed.
- **A read that writes.** Asking "what plan do I have" changed who owned a purchase.

## What changed

The web rail now grants only when **both** hold:

1. the row is **already bound** to this member (`user_id` = their Clerk id), and
2. the row's email still equals the member's stored verified email (the old condition, kept).

The resolver no longer writes to `aforce_web_entitlements` at all.

| Row | Before | Now |
|---|---|---|
| Unlinked (`user_id` null), email matches | Granted, then bound to the reader | **No grant. Row untouched.** |
| Bound to another member, email matches | Granted, then **re-bound** to the reader | **No grant. Row untouched.** |
| Bound to this member, email matches | Granted | Granted (unchanged) |
| Bound to this member, email no longer matches | Not granted to them; granted and re-bound to whoever matched | No grant to anyone. Row untouched. |
| Stripe subscription (any state) | Stripe decides | Unchanged |

Unchanged: active-status check, expiry check in SQL, the `athlete`-only allowlist, the
fall-back-to-core on a failed lookup, and every line of the Stripe path.

**This change can only remove grants.** Condition 2 is the old rule; condition 1 is added on top.
One narrow exception: if a member has their own bound live row *and* a newer row for the same email
carrying a plan outside the allowlist, the old code read the newer row and denied; the new code
reads the member's own row and grants. The webhook only ever writes `athlete`, so this needs a
hand-edited row.

## Tradeoffs for founder decision

### 1. New Shopify purchasers get nothing in the app until a binding step exists — the main cost

The resolver's email match was the **only** code that ever set `user_id`. The webhook writes rows
unlinked. With this change, nothing binds a new row, so:

- A member who buys Command on the website after this ships stays on `core` in the app.
- A member who bought earlier but has not opened the app since stays on `core`.
- Members whose row was already bound (they opened the app after buying) keep access.

This is the "fail closed for unlinked rows" requirement doing what it says. It means **this fix
should not ship alone** if web Command purchases are live for beta members: it needs either a
verified binding step (below) or a manual support procedure, or paying members are denied.
`SubscriptionScreenV2.tsx` (near line 159) tells the member the Shopify bridge unlocks their
account; that copy becomes untrue for new purchasers until binding exists. Not changed here
(client is out of scope).

Options for the binding step — a product and security decision, not made in this branch:

- **A. Signed claim link.** The order confirmation carries a single-use, expiring token tied to
  the order. The signed-in member opens it; the server binds that row to them. Ownership is
  proven by possession of the purchase receipt.
- **B. Bind at checkout.** The app sends the member to the store with a server-signed member
  reference attached to the cart/order; the webhook verifies it and writes `user_id` itself.
  Strongest, and no step for the member, but only covers purchases started from the app.
- **C. Support binds by hand** after checking the order. Fine for a small beta, does not scale,
  and is a production data write each time.
- **D. Keep email as the binder, with extra proof** (for example a fresh code sent to the order
  email at claim time). Still email-based; weaker than A or B.

### 2. Existing bindings are trusted as they stand

Every `user_id` in the table today was written by the old email match. This change treats those
as verified because the request says to preserve them, and because revoking them would cut off
members who paid. If any were wrongly bound under the old rule, they stay wrongly bound. Finding
them needs a read-only audit of production rows (for example, bound rows whose email differs from
the bound member's Clerk email, or members with more than one bound contract). Not run — no
production access was used for this work.

### 3. Email kept as a second condition, rather than the binding alone

Alternative considered: grant on `user_id` alone and ignore the email. That would restore access
for a bound member whose row email was later rewritten (the webhook overwrites `email` on every
redelivery), but it **adds** grants the old code did not make, and it lets a stale binding outlive
a change of purchaser email. The stricter form was chosen so the change is provably
removal-only. If a binding step from tradeoff 1 lands and bindings become trustworthy on their
own, dropping the email condition is a one-line follow-up.

Cost of the stricter form: a bound member whose Shopify email is changed loses access, and
nobody else gains it. Before, they also lost it, and the new email's holder took it.

### 4. A bound member with no stored email is still denied

If the Clerk lookup failed when the member's row was created, `aforce_users.email` is null and the
web rail is skipped, exactly as before. The next read retries the backfill.

### 5. Things this does not fix

- The webhook still overwrites a row's `email` on redelivery and still never sets `user_id`.
- `aforce_users.email` is still fill-once and can go stale against Clerk.
- No audit trail records who a row was bound to or when.
- The schema comment on `aforce_web_entitlements.user_id` ("Back-filled on first successful
  entitlement match") is now out of date. Not edited: no DB-package changes in this branch.
- `governance/BETA-RELEASE-CHECKLIST.md` (Shopify test order → grant → refund → revoke) describes
  the old flow; a labelled test order will now show **no grant** until the row is bound.

## Evidence

Regression suite: `artifacts/api-server/src/lib/__tests__/entitlementPurchaseOwnership.test.ts`.
It runs the real resolver against an in-memory PostgreSQL engine (PGlite). Synthetic members and
rows only; no network, Clerk, Shopify or Stripe calls.

```bash
pnpm install --frozen-lockfile --ignore-scripts
```

```bash
npx vitest run artifacts/api-server/src/lib/__tests__/entitlementPurchaseOwnership.test.ts
```

The same 21 tests were run against the resolver as it is on `main`: 10 fail there (every
email-only grant, the reassignment, the write-on-read, and the source lock), 11 pass (the
preserved behaviours). Results for this branch are in the handoff report.

The Docker lane `commerceEntitlementE2E.integration.test.ts` asserted the email grant, so its
expectations were updated to the new rule. It needs Docker and was **not run** in the drafting
environment.
