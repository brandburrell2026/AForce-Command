# AFORCE 2027 Activation Command Center

Super Bowl LXI week (Los Angeles, Feb 11–14, 2027, proposed) and NBA All-Star Weekend
(Phoenix, Feb 18–21, 2027, proposed). Campaign: **THE PAUSE**. Hero flavor: **Watermelon
Surge + Chlorella**. There are two sellable products: the 11 oz drink ($4.99) and the sealed
20-stick box ($54.99). Prices are configurable and pending founder approval.

**Status: founder-review build.** It is not deployed or merged, live payments are off, and
it runs on synthetic data.

## What is here

| Path | What it is |
|---|---|
| `lib/event-activation/` | Pure TypeScript business rules (no React, no storage, integer cents). It covers the two-product catalog, inventory ledger, POS with idempotent orders and authorized refunds, sales scenarios, fundraising ledger, sponsorship CRM, wholesale, budget approvals, subscriptions, roles and permissions, attribution codes, consent rules, the hash-chained audit log and CSV export. |
| `lib/event-activation/src/__tests__/` | 27 Vitest tests for the rules the brief makes non-negotiable. |
| `artifacts/aforce-activation-command/src/` | Founder-review web app (vanilla JS + the library), built into one self-contained HTML file. |
| `artifacts/aforce-activation-command/build.mjs` | Bundles the app with esbuild into `dist/index.html`. |
| `SECURITY.md` / `DEPLOYMENT-READINESS.md` / `DECISIONS.md` | Security model, the path to production, and open founder decisions. |

### Modules

- Executive dashboard. Filters: event, date, revenue category, team member. Every figure is labelled ACTUAL, COMMITTED, PROJECTION or TARGET.
- Live event mode: a public-safe tablet scoreboard.
- Adam revenue dashboard.
- Team & advisor accountability.
- Activations, with readiness per experience.
- Event production schedule.
- Logistics and readiness.
- Pavilion concepts.
- Fundraising: restricted, with a 10-stage pipeline and owner allocations.
- Investor & partner meetings.
- Sponsorship CRM and branded proposals.
- Financial model: conservative, base and full sell-through scenarios.
- Budget with approval workflow.
- Event POS:
  - two buttons, cart, approved discounts, tax
  - sandbox charge, digital receipt
  - offline queue with idempotent replay
  - authorized refunds
- Two-product inventory:
  - planned vs verified, with separate sampling and retail pools
  - explicit box-opening, lots, thresholds and alerts
- Customer acquisition:
  - attribution codes and QR
  - landing-page spec with consent
  - funnel by source
- AFORCE OS demo rules and registrations.
- Content calendar, creators and media releases.
- Daily reports per event and combined: CSV, PDF and copy.
- Post-event performance: targets vs actuals and the Day 0–90 consent-gated sequence.
- Security & audit log.

## Why it lives here, isolated

`artifacts/aforce-command-center` is the existing internal Vite + React + Clerk dashboard.
This build stays separate so it doesn't touch it or the consumer AForce OS app (see
`CLAUDE.md`). All business logic sits in `lib/event-activation`. When the founders approve,
the screens are ported into `aforce-command-center` as routes behind a feature flag, and
persistence moves to Postgres via Drizzle. `DEPLOYMENT-READINESS.md` lists the steps.

## Run

```bash
# tests (included by the root vitest config: lib/**/src/**/__tests__/**/*.test.ts)
pnpm vitest run lib/event-activation

# build the review app (needs esbuild, already a workspace dependency)
node artifacts/aforce-activation-command/build.mjs
open artifacts/aforce-activation-command/dist/index.html
```

The review app stores data in the viewer's browser only. Use **View as** to switch between
the seven roles. Production roles come from Clerk server-side, never from the client.
