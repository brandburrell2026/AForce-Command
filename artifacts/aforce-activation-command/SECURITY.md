# Security model — Activation Command Center

## Data classes

| Class | Examples | Who can see it | Where it may appear |
|---|---|---|---|
| Restricted financial | Investor names, proposed/signed/received amounts, owner allocations | founder, finance_admin (view); founder (edit) | Fundraising and meetings screens only. Never on Live mode or exports for non-authorized roles. |
| Confidential commercial | Sponsor values, wholesale prices, budget, vendor quotes | founder, revenue_lead, finance_admin | Internal screens and reports. |
| Customer personal data | Receipt email, marketing consent, OS registrations | Stored by Shopify / Klaviyo / AFORCE OS, not by this tool | Only aggregate counts appear here. |
| Health data | Hydration records, HydroState | Never stored or shown by this tool | Public displays use demo accounts only. |
| Payment data | Card numbers | Never touches AFORCE systems | Shopify POS / Stripe Terminal hold it; this tool keeps only a provider reference. |

## Controls in this build (tested in `lib/event-activation`)

- **Two-product enforcement.** `assertSellable` rejects every other product in carts, inventory and wholesale.
- **Idempotent orders.** Each order carries a client-generated key, and replaying it (offline sync, a double tap or a network retry) returns the original order with no second charge and no second stock decrement.
- **Refunds need `pos.refund`** plus a reason, and a fully refunded order can't be refunded again.
- **Capital vs revenue.** Investment proceeds live in a separate ledger and are excluded from every revenue total. Verbal commitments never count as cash, and receipts can only be recorded at `funds_received`.
- **Spend approval.** Nothing reaches committed or paid without an approver, a requester can't approve their own expense, and no payments are executed.
- **Role permissions.** Seven roles × 22 permissions (`ROLE_PERMISSIONS`). The UI hides what a role can't use and the library refuses it as well.
- **Public-safe projection.** `publicSafe()` strips investor, capital, contact and health fields before anything reaches Live mode.
- **Consent.** Email and SMS go only to explicit opt-ins, unsubscribe wins, and samples never require sign-up (`canReceiveSample` is always true).
- **Audit log.** Every change is appended to a hash-chained log that `verifyAudit` checks. The review build uses FNV-1a; production uses SHA-256 in an append-only table.
- **CSV injection guard.** Cells that start with `= + - @` are neutralised.
- **Output escaping.** All user-entered text is escaped before rendering.

## Not in the review build (required for production)

- Clerk authentication with org roles mapped server-side, plus MFA for founder and finance_admin.
- A Postgres schema with Drizzle migrations. Investor rows get column-level encryption and row-level authorization in the API.
- API rate limiting, Zod input validation on every route, and CSRF protection for the admin origin.
- Backups via Neon point-in-time restore plus a nightly encrypted export, with a restore drill before Feb 1, 2027.
- Feature flags `activation_live_payments`, `activation_marketing_sends` and `activation_publish_content`, all off by default and only changeable by a founder.
- Legal review: securities counsel on the fundraising tracker's scope (it records, it does not solicit), and marketing counsel on SMS consent copy.
