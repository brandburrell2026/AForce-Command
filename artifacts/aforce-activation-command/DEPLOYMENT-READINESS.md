# Deployment readiness checklist

Nothing below is done unless it is ticked. No deploy, no merge, no live payments and no
marketing sends happen without founder approval.

## Engineering

- [x] Business rules library with tests (27 passing)
- [x] Founder-review app built from the library
- [ ] Founder review of the review app; sign-off on modules and scope
- [ ] Port the screens into `artifacts/aforce-command-center` as `/activation/*` routes behind `activation_command_enabled`
- [ ] Drizzle schema and migrations in `lib/db`, with these tables:
  - `activation_products`
  - `inventory_movements`
  - `pos_orders` (unique idempotency_key)
  - `investors`
  - `sponsors`
  - `wholesale_orders`
  - `expenses`
  - `attribution_sources`
  - `audit_log`
- [ ] API routes in `api-server`, each with Zod validation and Clerk role checks (server-side)
- [ ] Shopify POS integration using the existing store's Watermelon Surge variant IDs (sandbox first)
- [ ] Inventory sync between the Shopify POS and the movements ledger, run against a test location
- [ ] Event landing pages `/lockin` and `/universal` (joinaforce.com or Shopify), with the approved nutrition panel
- [ ] Klaviyo/SMS consent capture and the Day 0–90 flows, built but switched off
- [ ] Load test of the POS at 1 order per second per device across 4 devices
- [ ] Offline drill: airplane mode, 20 queued orders, sync, zero duplicates
- [ ] Backup and restore drill

## Operations (by Feb 1, 2027)

- [ ] Prices approved ($4.99 / $54.99, or revised)
- [ ] Sales-tax rates confirmed for both venues; seller's permits
- [ ] Verified inventory received and counted, with lots and expiries entered
- [ ] Landed costs confirmed (Fred)
- [ ] POS devices enrolled, staff accounts created, refund authorizers named
- [ ] Media release forms printed and signed digitally at the studio entry
- [ ] Venue, insurance and permits filed for both cities

## Go-live approvals (founders)

- [ ] Enable live payments: Brandon + Julius
- [ ] Enable marketing sends: Brandon, after legal review of the consent copy
- [ ] Publish content: approval per post
