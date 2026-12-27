# Founder intelligence review

Review branch only. The existing /ai placeholder now opens the founder workspace. The consumer app, mobile analytics, billing and membership webhook paths are unchanged. No production migration or deployment is part of this change.

## Isolated review

1. Use a disposable PostgreSQL database and a test Clerk instance. Run the additive migration from the repository root with `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f artifacts/api-server/intelligence.sql`. Use the same owner as the API, or grant the API role SELECT, INSERT, UPDATE and DELETE on founder_intelligence. No other table is changed.
2. Use the normal workspace proxy and start the API and aforce-command-center development processes. The UI uses cookies on the same origin at /api/admin/command-center/intelligence. A real Clerk user, super_admin and the existing founder allowlist rules apply. There is no anonymous development fallback. Keep FOUNDER_EMAILS limited to verified founder accounts.
3. On /ai → Settings verify all four unique SKU codes, inventory, prices and dates. The initial values are planning assumptions. The deadline is intentionally empty. Setting a landing URL creates UTM links. Ensure the store preserves UTMs before relying on them. Keep the watchlists public.
4. Verify the empty dashboard shows unavailable sales. In a disposable review database only, set launch to yesterday, set the SKUs to B, W, S, C and use yesterday's date in this fixture. Never use fixtures in production.

```csv
order,date,sku,qty,returned,gross,discount,refund,referral
555,2026-12-28,C,2,1,420,0,210,F01
```

Expect one active order, three boxes, $210 net. Reimport and expect identical results. A collection counts only once as a bundle. Use a single aggregated row per numeric Shopify order ID and SKU. Never import both parent and component rows. Amounts are line totals in USD excluding taxes, shipping and fees. Use cumulative corrections, not deltas. Return quantities release reservations. Blank referral cells in CSV clear attribution. F01-SELF represents a personal purchase. F01 is a referral. Use aliases only. Manual edits to orders are recorded as imports. For optional last-visit attribution set SHOPIFY_FOUNDING34_UTM=true after verifying Shopify journey access in staging. Only a ready last visit with utm_source=founding34 and utm_content=F01 through F34 qualifies. Later syncs can fill blanks. Existing nonempty credit is preserved. Use CSV for corrections and personal purchases. Clearing a credit permits reattribution on next sync. Disable this flag if the store cannot read journey data.

## Optional services

All variables below are server secrets or server configuration. Keep them out of the frontend.

- XAI_ENABLED defaults to false. Supply XAI_API_KEY and XAI_MODEL for a Responses model supporting web_search and x_search. Verify available models, search pricing and project spending controls in the provider account. No automatic credit purchases. [Search](https://docs.x.ai/developers/tools/x-search) and [web search](https://docs.x.ai/developers/tools/web-search).
- XAI_DAILY_BUDGET_USD defaults to 5 and XAI_MONTHLY_BUDGET_USD to 100. XAI_REQUEST_RESERVE_USD defaults to 1. A database lock serializes reservations. Actual usage replaces the estimate using cost_in_usd_ticks / 10^10. Missing charges retain the estimate. Provider costs can exceed a reservation. Use a provider cap if available, monitor billing and keep scheduling off until measured. Check unknown costs before resuming. The app never guarantees a billing ceiling.
- Set INTELLIGENCE_TIMEZONE to America/New_York. INTELLIGENCE_SCHEDULES_ENABLED=true schedules internal snapshots at 07, 12, 17 and 21 local time. INTELLIGENCE_MONITOR_ENABLED=true additionally requests sales at 06, market at 09, competitors at 11, creators at 14 and listening at 16. Jobs require a running server and have no downtime backfill. Each hour is claimed once. Manual scans share the budget. No outbound delivery. No demo data mode.
- SHOPIFY_STORE_DOMAIN must be the bare myshopify.com host. Set SHOPIFY_API_VERSION to a supported YYYY-MM version and SHOPIFY_ADMIN_TOKEN to a read-only token with read_orders. Confirm historical coverage for the full campaign, including read_all_orders if required. [Order query](https://shopify.dev/docs/api/admin-graphql/latest/queries/orders). Sync is a manual pull, not a sales webhook. It ignores test orders and unsupported payment states. Multi-row bundles, exceptional refunds and truncated orders require manual review. Reconcile totals against Shopify before relying on inventory. No automatic stock or storefront writes.
- Only public search prompts and configured public watch terms go to Grok. Do not paste private information. Research is untrusted, citation-linked and subject to founder verification. No tools for sending or modifying accounts. The approval record is internal. Only record Sent after external delivery.
- Settings supports individual record removal. Delete independent scan, finding, draft and lead copies separately. Financial history, cost ledger, audit and backups remain subject to operator retention. The dashboard bounds recent results. No automatic purge.

## Checks and release gates

Run from the workspace root after a frozen install.

```sh
pnpm run typecheck:libs
pnpm --filter @workspace/api-server run typecheck
pnpm --filter @workspace/aforce-command-center run typecheck
pnpm --filter @workspace/api-server exec tsx --test src/lib/intelligence.test.ts
pnpm exec vitest run artifacts/api-server/src/lib/__tests__/intelligence.test.ts
pnpm --filter @workspace/aforce-command-center run build
```

Check founders and denied roles, mobile and desktop, real staging Grok citations and spend, signed Shopify fixtures and full order reconciliation. Verify each environment independently. No production publishing without founder approval. Roll back by disabling both scheduling flags and XAI_ENABLED and restoring the previous app revision. Preserve the isolated table and all existing records.

## Remaining extensions

The dashboard is founder-only. Delegated roles, true streaming chat, automatic cross-CRM matching, multi-touch UTM attribution, conversion rate without a sessions feed, guaranteed discovery volume, outbound email, Metricool, sponsorship CRM, retail feeds, voice and AForce OS coaching are not enabled. Use separate permission-checked adapters for future integrations. The first release uses source-linked research history, manual qualification and owner/follow-up fields instead of autonomous CRM tasks.
