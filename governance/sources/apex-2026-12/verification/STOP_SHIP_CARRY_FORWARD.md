# Stop-Ship and Audit Carry-Forward
v1.3.6 · 9 December 2026 · from S14 Part 21 (compiled 9 Dec, main@85e8fcd5)

**Rule:** no item leaves this list without evidence of a fix or a recorded founder disposition. Status below is the repo's own label; Claude Code re-verifies each one in Phase 0, because "fixed in code" is not "verified on a device".

| ID | Issue | Repo status (9 Dec) | What remains | Gate |
|---|---|---|---|---|
| SS-01–05, SS-26, Clerk | S1 items (developer tab, server entitlements, credential encryption, deletion/export, etc.) | Open or partly fixed | Fix, not waive (M64) | Beta |
| SS-11 | Score bands disagree: statusColor 85/70/50/30 vs signalV3 85/65/40; Home says BALANCED while the signal colours the same score PEAK | Open | One band table (D7, founder) | Beta |
| SS-12 | Same number called HydroState and "Readiness" (opening cinematic, a11y label, Protocol, onboarding) | Partly fixed | Rename everywhere | Beta |
| SS-13 | AFORCE sodium; scan rewards higher electrolytes index | Competitor files deleted; 25 mg remains; ranking remains | Product registry; remove ranking (M28.1) | Beta |
| SS-14 | "Cellular reset", "detox support", "internal cleansing" in flavors.ts; "cellular hydration" rendered on the scan | Partly fixed | Remove; extend claims lint (M28.1) | Beta |
| SS-15 | Score Protection defaults to off in production; journal persists the client score | Open | Turn on; server computes | Beta |
| SS-16 | /territory reachable by deep link on mock data; three competition flags | Partly fixed | Remove route and mock engine from store builds | Beta |
| SS-17 | Spoken mode ignores quiet hours and OS Focus | Partly fixed | Respect both | Beta (voice) |
| SS-18 | Screen error boundaries | Fixed in code | Verify on device | Beta |
| SS-19 | Internal evaluation controls in Profile | Fixed (gated) | Confirm absent in store build | Beta |
| SS-20 | Duplicate legacy Social screens | Fixed (redirects) | Delete dead code | Phase 1 |
| SS-21 | "Heat Risk Prediction" and "RISK" labels; ungated app/heat.tsx | Open | Rename/gate; remove "injury risk reduction" line | Beta |
| SS-22 | Commands lack verification method and safe alternative; no decline/partial/adjust | Mostly open | Add fields and actions | Beta |
| SS-23 | Scan logs a product at an assumed full serving in one tap | Partly fixed | Ask the amount (M28.1) | Beta |
| SS-24 | Subscription unitsPerCycle 2 vs 24 | Open (plans dark) | Correct before plans launch | Commerce |
| SS-25 | "Take 1 RTD now" product push in Social | Open | Founder ruling on ordering | Social |
| W2-N1 | Fabricated seed history | Production seed empty; one labelled synthetic "yesterday" entry still seeded | Remove from production | Beta |
| W2-N2/N3 | English fallback for ~480 missing keys per locale | Open | U27 (M48A) | Beta |
| RA N13 | Hydration day resets at UTC midnight | Open | U28 | Beta |
