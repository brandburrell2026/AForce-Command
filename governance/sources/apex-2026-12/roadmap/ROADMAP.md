# Prioritized Implementation Roadmap — January Launch Protected (deliverable G)
v1.3.1 · 9 December 2026 · implements Master Directive M5 and M65

## Protected milestones
| Milestone | Window | What it is | What it is not |
|---|---|---|---|
| AFORCE OS beta | **January 2027** | Track A scope to beta testers | Not a public software release |
| AForce commercial launch | **February 2027** (Super Bowl activation) | Beverage commercial launch; AFORCE OS Core "included" messaging only where it has actually shipped | Not automatic public release of AFORCE OS. That needs a separate founder decision (R6). |
| Full public AFORCE OS release | Not yet set | Founder decision after beta evidence | — |

### February commercial-launch readiness checkpoint (before the Super Bowl activation)
- [ ] **Website and marketing claims:** match the claims register; "provisional patent filed"; ™ per counsel (D9, D14); no app capability claimed that isn't shipped and verified.
- [ ] **Licensed imagery** in every public asset (D8). AI sample photos are for demos only. This includes the investor and social films.
- [ ] **Membership:** OS Core "included" messaging only if the Core is actually available to buyers. No OS Performance price or billing until U11. Server entitlements live (SS-02).
- [ ] **Store and fulfilment:** commerce chain verified (beta checklist §3: Stripe test purchase, Shopify webhook).
- [ ] **Support and privacy:** privacy policy matches behavior; account deletion works (SS-04); support contact ready.
- [ ] **Explicit founder decision:** the beverage launch does **not** authorize public release of AFORCE OS (R6).

**NEXUS** (the engineering system) is built **alongside**, never ahead of, these milestones. The essential NEXUS capabilities are the governance files, CI gates, the Codex protocol and engineering memory, using existing tools. A NEXUS visual command center or standalone NEXUS product work is never a prerequisite for beta or launch work (F5).

## The rule that governs this roadmap
**The January beta ships on Brandon's current track.** Everything else runs in parallel, behind flags, or after the beta. If any phase below competes with beta work for Brandon's time, the beta wins (FOUNDER_DECISIONS R3).

## The build-ahead lane (v1.3.10, U32)
**Build it now if it's ready; ship it when it's proven.** Anything already specified in this package may be built **before** its phase, in parallel with the beta, when all of these hold:
1. Beta-critical work is green first: S1 stop-ship items, the beta checklist and the workout spine (M64).
2. It is built behind a **feature flag that is OFF in the beta build**, on its own branch, with no change to beta behaviour, data or the release date.
3. It needs no new architecture (new architecture still goes to the Parking Lot, M6) and no missing source (Phantom v1.0, Voice Build Spec, Intelligence Core formulas, nutrition panels).
4. Its Tier B gates still apply: building isn't shipping. Claims, medical-device questions, privacy and U-decisions are cleared before members see it.
5. It passes the same quality gates (QUALITY_GATES) before the flag is turned on for anyone.

**Beta-mandatory, not build-ahead** (they ship in January): offline tier 1 (log, plan, Lock In, recovery without internet), reconnection without duplicates, correct time zones, calendar reading, the TravelGate connection, the S1 stop-ship fixes, the local-midnight day fix if U28 is approved.

**Good build-ahead candidates** (already specified, no outside blocker): text-mode orb and Stop (M21.1, after U23), streaming text replies, HydroScan Fit contextual suitability (M28.1), the product nutrition registry (once panels arrive), the verified "Ready offline" pack and last-minute-trip preparation (M32.1), jet-lag plan (M32.1 §6), on-device model tier 2 (M32.1), locale readiness (M48A).
**Build-ahead only after its source is recovered:** hands-free conversation and any advanced voice work need the **Nov 10 Voice Build Spec** (or a founder-approved replacement) and D1; then built behind a flag, shipped only after U24.
**Not build-ahead:** Phantom haptics (Phantom v1.0 spec missing), Intelligence Core formula work (formulas missing), SkinIA v2 (U21, regulatory), sweat-sensor calculations (Phase 2 partners), live flight data and Concierge booking (vendor contracts under U31 first).

Dates are targets. Adjust them to the actual repository dependencies found in Phase 0.

---

## Track A — January beta (critical path)
Scope (R1, to confirm): One Breath, HydroScan, TravelGate connection, Apple Health, Samsung Health and WHOOP, plus the engines these depend on.

| Step | Work | Exit evidence |
|---|---|---|
| A0 | **Security and privacy before polish.** **Fix and verify** the open S1 stop-ship items: SS-01, SS-02, SS-03, SS-04, SS-05 and SS-26. Also move to the production Clerk instance. These are legal, platform, security or safety obligations, so they **cannot be accepted in writing instead of fixed** (M64). Founder acceptance applies only to non-mandatory business risks. These gate outside testers (repo spec Part 19, Part B). Visual work that needs no decision continues in parallel. | Stop-ship register rows closed with evidence |
| A0b | **Engineering essentials before beta:**<br>• **One complete Moment on real iPhone and Android first.** Speak → plan → seal → LOCK-IN → log a drink with The Drop → Return → Replay. Breadth comes after.<br>• **Server-side kill switches and remote flags** for One Breath and every AI feature. The repo notes One Breath can't currently be switched off without a new build.<br>• **Over-the-air updates** (EAS Update) for fast beta fixes, with: runtime-version compatibility with the installed native build, staged rollout, one-step rollback, signed updates, and the full CI, security and Codex gates. Scoring, safety and clinical changes **never** ship OTA without their Level 3 approval.<br>• **Consented beta measurement from day one:** completed Moments with Replay, crash-free sessions, real latency.<br>• **D1 decided by evidence:** run about 100 real founder phrasings through the fixed rules and through a candidate model; compare accuracy and latency.<br>• **HydroScan quality set:** about 200 real drinks. Track first-try recognition, time to log (target ~3 s), and correction rate. Read labels on the phone itself (fixes SS-10). Choose the barcode database source and its licence. | Evidence for each item |
| A1 | Confirm the locked beta scope, and answer U4 (Social in or out) and U15/D1 (model in One Breath) | Founder entry in the repo decision register |
| A2 | Freeze beta scope. Put every non-beta capability behind **server-enforced** flags, after checking its wiring so nothing in the beta breaks | Flag inventory, all off in beta config |
| A3 | One Breath to its spec, including the machine look (`design/SIGNATURE_EXPERIENCES.md` §1): Capture → Mirror → Plan → Seal → LOCK-IN → Perform → Return → Replay. Decisions O1–O5 | The **applicable** CB1–CB14 (per D1) and L1–L2 automated and passing, the two-investor-call test (U9), and `verification/BETA_TRACE.md` §B |
| A4 | HydroScan v3 production: recognition, uncertainty, logging, Undo, duplicate prevention, coffee partial credit, no alcohol | D1–D9 passing (coefficients per U12) |
| A5 | Health integrations actually verified on device: Apple Health, Samsung Health, WHOOP | Real-device evidence, no simulated data |
| A5c | **First-time member test:** unfamiliar users reach a first meaningful plan within 60 s (M47). Measure touch, voice and first-response latency, and FPS on a representative iPhone and a lower-end Android (M54). | Timed sessions plus Sentry/OTel evidence |
| A5b | **Device run sheet on iPhone and Android, run by the founders.** As of 6 Dec, 3 rows have passed on iPhone and none have run on Android. The One Breath spec makes this the gate for founder review. | `docs/one-breath/DEVICE-TEST.md` and the run sheet, completed |
| A6 | TravelGate connection behaves as approved | Integration test plus device run |
| A7 | Beta hardening: accessibility, performance budgets, security scan, privacy review | M48, M54 and M51 evidence |
| A8 | Codex review of the release candidate, then founder release authorization | Release gate M64 all PASS |

## Track B — Phase 0 (in parallel; beta scope first)
**Phase 0A is read-only** (production code untouched). **Phase 0B**, authorized separately with U31, activates Tier 1 tools and runs one isolated mission with Codex verification (M68.1); no production deployment.

Phase 0A: **Much of this already exists in the repo:** the stop-ship re-audit (17 Nov), the specification reconciliation register and the 18 Nov compilation. Claude Code produces a **gap analysis** of the Master Directive against the existing governance. It doesn't redo the audit. No production code changes.
1. Source inventory confirmed and missing documents requested (U1–U3).
2. Repository audit: architecture, engines, contracts, flags, tests, integrations and costs.
3. Requirement-level traceability, extending `TRACEABILITY_MATRIX.csv` from section level to requirement level, **beta sections first**.
4. KEEP / UPGRADE / COMBINE / REUSE / DEFER / REJECT decisions with evidence.
5. Engine registry, dependency map and integration registry (actual statuses only).
6. One consolidated founder decision request (FOUNDER_DECISIONS Part 2).

## Track C — Phase 1: governance, baseline and engineering intelligence (in parallel; low risk)
- Install the repository governance structure (REPO_STRUCTURE.md): CLAUDE.md, AGENTS.md, DECISION_LOG, PARKING_LOT.
- Regression baseline (REGRESSION_STRATEGY §1). CI gates start in report-only mode for one week of tuning. **Security (Semgrep/CodeQL, secrets), regression and contract gates become blocking before any beta release candidate.**
- **Activate NEXUS engineering intelligence now** (Tier 1 in `governance/AI_STACK.md`): Context7, engineering memory index, Semgrep/CodeQL, Maestro, Sentry/OpenTelemetry and the Codex review loop. None of it is member-facing, and none of it may slow beta-critical work.
- **Missing specifications block only the affected capability.** Example: the missing Circle directive blocks Phase 7 Circle work, not the beta or other engines.
- Governance tests that encode founder decisions (no streaks, scores never shared, no alcohol credit, and so on).

---

## After the beta (dependency order; each phase gated by Definition of Done)
| Phase | Scope | Depends on |
|---|---|---|
| 2 | Approved engineering integrations and canonical contracts (M13, M20). Integration registry made real. | Phase 0 decisions, U31 budget and vendor policy |
| 3 | Intelligence Core and engine coordination: Cognitive Core, Intelligence Router, Context Arbitration, Decision Guard and Decision Ledger (M17–M19, M36) | Contracts |
| 4 | Remaining One Breath capabilities outside the beta (multi-intent, fast paths, voice per the Voice Build Spec) | Phase 3 |
| 5 | Performance, hydration, recovery and activity: AutoPilot, Heat Mode, RecoveryCommand, Navigator and wider wearables | Phase 3 |
| 6 | Clutch, Guardian (clinically reviewed escalation first), SkinIA (biometric safeguards and legal review first), Concierge and TravelGate depth | Legal and clinical reviews (M52) |
| 7 | **Circle Infinity:** permission and event contracts → Shared Moments and Shared Ambition → Presence and Time Capsules → Rituals and scheduling → evaluate Huddle → evaluate Cinematic and shared memory → full verification. Needs the 54-section directive (U1). | Phases 2–3. OpenFGA/Temporal decisions. |
| 8 | Phantom Band (after EVT hardware exists), coach and team, Cruise Mode | Hardware, youth safeguards |
| 9 | Unified experience refinement and performance optimization | — |
| 10 | Independent verification and authorized release of each phase | Codex and founder authorization |

Phase 6 also covers **SkinIA v2** (M29), only after founder go/no-go U21, dermatology and regulatory review, and skin-tone fairness gates. Post-beta: optional WUT camera colour matching (M28).

Parking Lot (no authorization): skincare ingredient scanning, intelligence beyond the app (M49), peptides in HydroScan (U13), "Mark" on Phantom, advanced sports analysis, and anything else new.

## What the founders will see each week
A short control-center summary (M15): objective, phase, what shipped with evidence, test status, Codex findings, blockers, and decisions needed. Nothing is reported as done without evidence.
