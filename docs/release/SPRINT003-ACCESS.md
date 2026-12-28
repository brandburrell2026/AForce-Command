# Beta Sprint 003 — Access (SS-01, SS-02)

Base: `main@f271b67`. Branch: `claude/serene-heisenberg-jed18r`. Date: 2026-12-28.

Audited against [Master Directive M64](../../governance/MASTER_DIRECTIVE.md#m64-january-beta-release-gate) and the [stop-ship register](../../governance/AFORCE_OS_STOP_SHIP_REGISTER.md). M64 says SS-01 and SS-02 are security obligations: they must be fixed, and founder acceptance cannot waive them.

**Verdict.** SS-01 is closed in code for the builds members install, with one new store-level guard added this sprint. SS-02 is still open: one real server hole is fixed here, and the remaining items need a founder ruling or work outside this sprint's limits. Neither item is device-verified.

Everything here was checked from source and synthetic local tests only. No build, device run, live call, database read, deploy or workflow was made. The register was not edited.

## SS-01 — developer unlock

### What the code does now

| Path to a flag change | State in `production`, `beta-external`, `beta-external-apk` | Where |
|---|---|---|
| Profile Developer tab and its toggles | Not rendered | `developerControlsAvailable()` `featureFlags/flags.ts:847`; `ProfileScreenV2.tsx:1194` |
| Dev Mode switch, including a stored `devMode=1` | Reads as off | `services/devMode.ts` `getDevMode()` |
| `FeatureGate` "Activate Demo" | Not offered, no action | `featureGateSelfActivationAllowed()` `flags.ts:883` |
| Any other caller of `setFeatureFlags` (a new screen, a deep link) | **Was open. Now refused.** | `clientFlagWritesAllowed()` `flags.ts:864`; `store/app/actions.ts:485` |
| Flags restored from device storage | Does not exist; flags start from `DEFAULT_FLAGS` | `store/useAppStore.tsx:186` |
| Capture-mode unlock | Needs a development build; the variable is also blocked by the preflight | `services/demoMode.ts`; `scripts/release/beta-external-preflight.mjs` |

`beta-external` extends `production` and sets neither `EXPO_PUBLIC_INTERNAL_TESTFLIGHT` nor `EXPO_PUBLIC_DEMO_MODE`. The existing preflight blocks both variables.

### Fix made

The three known controls were each guarded on their own screen. The store action underneath them, `setFeatureFlags`, accepted any flag set in any build, so the next caller added would have reopened the unlock. It now returns without writing when the build has no developer controls. The same call no longer reaches the server's Clutch mirror in those builds.

Internal, internal-social, beta-staging, demo and local development builds are unchanged.

## SS-02 — server entitlement

### Fix made

`POST /api/aforce/flags` stored whatever `clutchActive` the client sent. `POST /api/aforce/confirm` also accepted a client `inClutch` claim and used it to apply the Clutch decay boost. Any signed-in member could put their server state into Clutch, an enterprise capability, by sending a request body.

- Turning Clutch **on** now requires a server-resolved Clutch plan (`clutch_grid`: `clutch_starter`, `clutch_pro`, `clutch_elite`, in an entitling status). It reuses `requireEntitlement`, so it fails closed: 401 with no member, 403 without the plan, 503 if the lookup fails. `routes/aforce/status.ts:160-174`.
- Turning Clutch **off** is always allowed, so nobody is left stuck in it.
- `/confirm` reads Clutch from the server row only. The `inClutch` field is still accepted so older builds validate, and is ignored. `status.ts:128`.

No scoring math, band or status-colour code was touched.

**Behaviour change to know about.** In an internal build, a tester who switches Clutch on in the Developer tab without a Clutch plan now gets a 403 from the server mirror. The client flag still flips and the Clutch screens still open, but the server row stays off, so the Clutch decay multiplier does not apply for that tester. Development servers with no Clerk configured are unaffected.

### Still open

| # | Gap | Why it is not fixed here |
|---|---|---|
| 1 | Battles and Circle routes are sign-in only, with no plan check. | The client ships them ungated. A server plan gate removes a live feature. Founder ruling still open (register, Wave 2). |
| 2 | `GET /api/cruise/ports` and `/cruise/environment` need no sign-in. The second spends the server's weather key for anonymous callers, bounded to 7 ports and a 10-minute cache. | The app calls them without a token (`services/cruiseEnvService.ts`). Adding sign-in breaks that client until it is changed in the same release. |
| 3 | `requireEntitlement` has two call sites: Voyage Shield and now Clutch state. Guardian has no server route to gate; it is client-flag only and clamped off in member builds. | Nothing to enforce on the server until Guardian has a server surface. |
| 4 | M64 asks that every unapproved capability be disabled server-side. Concierge, Spatial Studio, voice and Smart Capture are sign-in only plus operator kill switches that default to off. | Switching them off by default is a feature-state decision. This was a guard survey, not a route-by-route audit. |
| 5 | Members whose server row already has `clutchActive = true` keep it until they turn it off. | No database work in this sprint. The count is unknown. |
| 6 | Journal snapshots store a client-sent `clutchActive` label. | History label only; it grants nothing. Left alone. |
| 7 | The Shopify web-entitlement rail noted in the register was not re-audited. | Out of scope. |
| 8 | Internal profiles extend `production`. Submitting the wrong profile ships the Developer tab. | The preflight guards `beta-external`; the human step of choosing the profile remains. |
| 9 | Nothing was verified on a device or against the production Clerk instance. | No builds or live calls permitted. M64 requires both before outside testers. |

## Evidence

Run from the repository root after `pnpm install --frozen-lockfile`.

| Command | Result |
|---|---|
| `npx vitest run artifacts/api-server/src/routes/aforce/__tests__/clutchStateEntitlement.test.ts artifacts/aforce-os/featureFlags/__tests__/ss01ClientFlagWrites.test.ts` | 2 files, 39 tests passed |
| Same command with the three source changes stashed | 21 of 39 failed, as expected |
| `npx vitest run artifacts/api-server/src/routes/aforce artifacts/api-server/src/__tests__/requireEntitlement.test.ts artifacts/api-server/src/lib/__tests__/entitlementFeatureParity.test.ts artifacts/aforce-os/featureFlags artifacts/aforce-os/store artifacts/aforce-os/components/__tests__/featureGate.render.test.tsx artifacts/aforce-os/components/profile scripts/release` | 74 files passed, 2 skipped; 835 tests passed, 14 skipped |
| `pnpm run typecheck:libs`, then `npx tsc -p tsconfig.json --noEmit` in `artifacts/api-server` and `artifacts/aforce-os` | exit 0 in both |

The full repository suite and the database-backed suites were not run.

### New regression tests

- `artifacts/api-server/src/routes/aforce/__tests__/clutchStateEntitlement.test.ts` (21 tests). Drives the real status router over local HTTP with the resolver, state helpers and database mocked. Covers refusal for no plan, consumer, team, Guardian, canceled, paused and unknown plans; allowance for the three Clutch plans; forged plan, flag and user claims in the body and headers; lookup failure; no member; turning off; malformed bodies; and `/confirm` with and without a client claim.
- `artifacts/aforce-os/featureFlags/__tests__/ss01ClientFlagWrites.test.ts` (18 tests). Resolves each build profile from `eas.json` and proves `production`, `beta-external` and `beta-external-apk` have no developer controls, refuse flag writes and offer self-activation for no flag. Confirms internal and demo builds keep them. Pins that the store checks before it dispatches or calls the server, that `SET_FLAGS` is dispatched from one place, and that flags never start from device storage.

## Changed files

- `artifacts/api-server/src/routes/aforce/status.ts`
- `artifacts/aforce-os/featureFlags/flags.ts`
- `artifacts/aforce-os/store/app/actions.ts`
- the two test files above
- this document
