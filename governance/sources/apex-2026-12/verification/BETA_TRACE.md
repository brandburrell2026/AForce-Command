# Beta-Critical Requirement Traceability (requirement level)
v1.3 · 9 December 2026 · answers ChatGPT review item 12. Extends the section-level matrix for beta scope first.

**Status column:** every row starts **NOT VERIFIED**. Claude Code fills in *Build state* (exists / partial / missing) during Phase 0, and *Evidence* (test run, PR, device run) as each row passes.

**How each row is satisfied:** the requirement maps to a repository file, then to a test, then to evidence. No row is DONE without evidence (M63).

## A. Mandatory before outside testers. Must be **fixed**; written acceptance can't waive these (M64).
| ID | Requirement | Source | Repo anchor | Test / evidence | Status |
|---|---|---|---|---|---|
| B-S1 | No client-reachable developer or "unlock all" control in any member build | SS-01 | `ProfileScreenV2.tsx` PROFILE_TABS, `services/devMode.ts` | Production-profile build inspection plus a test | NOT VERIFIED |
| B-S2 | Paid and enterprise features gated on the **server** | SS-02 | api-server entitlement routes, `data/subscriptionPlans.ts` | Modified-client test is refused | NOT VERIFIED |
| B-S3 | Wearable OAuth tokens encrypted at rest; plaintext columns dropped | SS-03 | `lib/db/src/whoopTokenStore.ts`, `lib/whoopFetchWorker.ts` | Production key check plus migration evidence | NOT VERIFIED |
| B-S4 | In-app account deletion and data export | SS-04, M52 | `api-server/src/routes/accountDeletion.ts`, `lib/db/src/accountDeletionExecutor.ts`, `accountDeletionRegistry.ts` | End-to-end deletion test, including `aforce_recorded_drinks` | NOT VERIFIED |
| B-S5 | BAC, impairment and "do not drive" logic and strings removed | SS-05, M52 | `services/socialModeEngine.ts`, `locales/*.json` | Claims lint (`consumerCopyClaimsLint.test.ts`) | NOT VERIFIED |
| B-S6 | Server refuses alcohol entries (off for beta) | SS-26, H2 | `api-server/src/routes/aforce/intake.ts` | API test | NOT VERIFIED |
| B-S7 | Score history written only through the server guard | SS-15, M18 | `api-server/src/lib/scoreWriteGuard.ts` | A modified score is rejected | NOT VERIFIED |
| B-S8 | Per-member storage isolation on | RA-N2 | `services/userScope.ts` | Two-member device test | NOT VERIFIED |
| B-S9 | Consent step before any photo leaves the phone; privacy policy matches | SS-10 | `components/SmartCaptureModal.tsx`, `services/smartCaptureApi.ts` | UI test plus counsel wording | NOT VERIFIED |
| B-S10 | Production Clerk instance | Beta checklist | `governance/PRODUCTION-CLERK-MIGRATION-PLAN.md` | Production sign-in on device | NOT VERIFIED |

## B. One Breath
| ID | Requirement | Source | Repo anchor | Test | Status |
|---|---|---|---|---|---|
| B-OB1 | The conversation layout is One Breath; step screens stay only where the app uses them today | 6 Dec ruling 1, O-rulings | `MomentPreparationScreen.tsx` | Screen test | NOT VERIFIED |
| B-OB2 | Mirror ("What I heard"), with the exact "Sealing will" list before seal | O4/D11, M21 | `oneBreathDraft.ts` | CB1, CB5 | NOT VERIFIED |
| B-OB3 | Hold to seal (1.2 s ring; seal bar per spec), "Seal it" by voice or typing, and one-tap seal with confirm | 6 Dec ruling 2, M21 | `SealRing.tsx` (replace the forbidding test) | L1, CB3, new one-tap test | NOT VERIFIED |
| B-OB4 | 5-second Undo after a typed, spoken or one-tap seal | 6 Dec Q, U5 | `confirmationWindow.ts` | CB9 (not built yet) | NOT VERIFIED |
| B-OB5 | 7-second confirmation window with an honest close line | Prototype, M45 | `confirmationWindow.ts` | Device row | NOT VERIFIED |
| B-OB6 | Follow-up answered from the plan without repeating | CB2 | `oneBreathDraft.ts` | CB2 (not built yet) | NOT VERIFIED |
| B-OB7 | Nothing learned when learning is off | L2, CB11 | Learning store | CB11 (not built yet) | NOT VERIFIED |
| B-OB8 | Provider-failure state keeps the member's words, saves nothing and duplicates nothing | CB10, M53 | `oneBreathDraft.ts` | CB10 | NOT VERIFIED |
| B-OB9 | Safety: surgery and injury mentions give timing-only advice and refer to a clinician; chest pain takes the safety branch | CB14, D3, M26 | `workoutFocus.ts`, CLAIMS-REGISTER | CB14 plus reviewed wording | NOT VERIFIED |
| B-OB10 | Understanding architecture per **D1**: CB tests that need a model are **conditional**, not failing, under D1-A | D1, M21 | `conversationRoute.test.ts` (no-network test) | CB matrix marked by D1 | NOT VERIFIED |
| B-OB11 | The machine look: orb states, bezel, status line, system strip showing only connected sources, reduced motion | `SIGNATURE_EXPERIENCES.md` §1 | Skia/Reanimated port | Visual regression plus device FPS | NOT VERIFIED |
| B-OB12 | The two-investor-call test passes | M64, U9 (journey "Business · two-call test": speak a Moment, change the time, exact seal consequences) | — | Founder-run device test | NOT VERIFIED |
| B-OB13 | LOCK-IN only within a Moment's window; spelling per D6 | L2, D6 | Locales | L2 | NOT VERIFIED |

## C. HydroScan and hydration
| ID | Requirement | Source | Repo anchor | Test | Status |
|---|---|---|---|---|---|
| B-H1 | "Log a drink"; hydration-first wording | H1 | Locales | Copy test | NOT VERIFIED |
| B-H2 | Barcode match, label read, manual entry; an unknown barcode means no guess | M27, D-series | `HydrationScanScreenV2.tsx`, `data/drinkCatalog.ts` | D1–D9 | NOT VERIFIED |
| B-H3 | Coffee and energy drinks: partial credit **pending**, HydroState doesn't move until the coefficient is approved | H3, U12 | `drinkRoute.ts`, `config/hydroStateModel.ts` | D2, D5 | NOT VERIFIED |
| B-H4 | Duplicate prevention and Undo | M27, M50 | `services/drinkLogIdempotency.ts`, `intake.ts` | Idempotency test, Undo test | NOT VERIFIED |
| B-H5 | Drink-record edit window | D17 | `intake.ts`, new migration | After the D17 ruling | NOT VERIFIED |
| B-H6 | "Water goal met" with one reason line; scoring untouched | 21 Nov brief | `utils/scoring/copy.ts`, `waterGoal.ts` | Examples approved by Julius | NOT VERIFIED |
| B-H7 | One status-colour band table | D7, SS-11 | `theme/statusColor.ts` (protected) | Cross-screen test | NOT VERIFIED |
| B-H9 | **One owner for the urine observation.** The urine deduction in the **existing score is tested for double counting now, whether or not WUT ships in beta.** The WUT check (if enabled) never adds a second count. Incomplete inputs never read "Looks fine". | M28, repo §2.7, P2-4, 21 Nov brief | `utils/scoring/breakdown.ts`, `config/hydroStateModel.ts`, `wut_checks` | Scoring test plus clinical review | NOT VERIFIED |
| B-H10 | Overdrinking rule (#53) caps every hydration recommendation; dark urine never triggers automatic extra fluid or sticks | M28, register #53, P1-2 | `utils/hydration/intakeSafety.ts`, `decisionGuard.ts` | Safety tests | NOT VERIFIED |
| B-H8 | The Drop: animation only after a saved log; rise = real credited amount; reduced-motion path | `SIGNATURE_EXPERIENCES.md` §2 | Skia port | Visual plus device FPS | NOT VERIFIED |

## D. Connections, platform and experience
| ID | Requirement | Source | Repo anchor | Test | Status |
|---|---|---|---|---|---|
| B-C1 | Apple Health on device, real data, nothing simulated | R1, M31 | Health integration | Device evidence | NOT VERIFIED |
| B-C2 | Samsung Health / Health Connect on Android | R1 | Health Connect | Android device evidence | NOT VERIFIED |
| B-C3 | WHOOP connection with encrypted tokens | R1, SS-03 | `whoopFetchWorker.ts` | Device plus DB evidence | NOT VERIFIED |
| B-C4 | TravelGate connection behaves as approved | R1, M32 | TravelGate integration | Integration test | NOT VERIFIED |
| B-X1 | First meaningful plan within 60 s for a first-time member | M47 | Onboarding | Timed test with unfamiliar users | NOT VERIFIED |
| B-X2 | Accessibility: VoiceOver/TalkBack, dynamic type, reduced motion, contrast, targets | M48 | All beta screens | Accessibility checks | NOT VERIFIED |
| B-X3 | Performance budgets measured: touch 100 ms, voice acknowledgment 150 ms, 60 FPS on supported devices; median and p95 | M54 | — | Sentry/OTel plus device runs | NOT VERIFIED |
| B-X4 | Device run sheet complete on **iPhone and Android** | Roadmap A5b | `docs/one-breath/DEVICE-TEST.md` | Founder run | NOT VERIFIED |
| B-X5 | Reviewer panel and simulations absent from member builds | VISUAL_REFERENCE_MAP | `oneBreathContainment.test.ts` | Production-build test | NOT VERIFIED |
| B-X6 | Leaderboard and achievements retired (per U17) | L1, D12 | `app/leaderboard.tsx`, `app/achievements.tsx` | Route test | NOT VERIFIED |
