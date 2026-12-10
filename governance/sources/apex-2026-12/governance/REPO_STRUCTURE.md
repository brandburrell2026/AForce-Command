# Repository Governance: Merge Map (deliverable E)
v1.2 · 9 December 2026 · implements Master Directive M14

**Brandon's repository already has mature governance** (S14, main@85e8fcd5): a Constitution, build rules, an architecture appendix, a phase roadmap, a stop-ship register, a beta checklist, a founder decision register, a proof tracker, a claims register and a terminology registry.

**Rule: KEEP every existing file.** This package adds to them. Nothing here creates a second register. Where a package file and a repository file cover the same thing, the content **merges into the repository file**, and the repository file stays authoritative.

## Where each package item goes
| Package item | Merge into (existing repo file) | How |
|---|---|---|
| `governance/MASTER_DIRECTIVE.md` | **New:** `governance/MASTER_DIRECTIVE.md` | The only new top-level governance document. It cites the existing files rather than restating them. |
| `FOUNDER_DECISIONS.md` Part 1 (locked) | `governance/FOUNDER-DECISION-REGISTER-*.md` | Add only the decisions the register doesn't already hold. Conflicts go to the founders; they are never overwritten. |
| `FOUNDER_DECISIONS.md` Part 2 (open, U1–U32) | The same register's open rows, plus `docs/JULIUS-DECISIONS-*.md` | Add the U-items as new rows after the existing D1–D17 queue. |
| `DECISION_LOG.md` (9 Dec entries) | `governance/FOUNDER-DECISION-REGISTER-*.md` "Recorded" column | Recorded only after both founders confirm. |
| `PARKING_LOT.md` | Existing parking lot, if one exists; otherwise new `governance/PARKING_LOT.md` | — |
| Engine registry (M16) | `governance/Architecture-Appendix.md` | Extend its per-section Status tags. Don't start a new registry. |
| Release gate (M64) | `governance/BETA-RELEASE-CHECKLIST.md` and `governance/AFORCE_OS_STOP_SHIP_REGISTER.md` | Add the missing M64 lines: two-investor-call test, health-integration device proof and Codex review. |
| Phases (`roadmap/ROADMAP.md`) | `governance/Phase-Roadmap.md` | Reconcile. The repo's Phase 0–4 naming stays. The package's Track A/B/C plus the February milestone are added. |
| Acceptance catalog (REGRESSION_STRATEGY §4) | `governance/PROOF-TRACKER.md` | CB/L/D/S rows already live here. Add the Apex and Circle journey rows. |
| Claims rules (M52) | `governance/CLAIMS-REGISTER.md` | Add any missing never-claim lines. |
| Terminology (header list) | `TERMINOLOGY-REGISTRY.md` | Add NEXUS. LOCK-IN spelling waits on ruling D6. |
| AI voice and model rules (M17, M21) | `governance/AFORCE_OS_AI_VOICE_SPEC.md` and `Architecture-Appendix.md` §64 | Only through the D1 amendment process. |
| `CODEX_PROTOCOL.md`, `REGRESSION_STRATEGY.md` | **New:** `governance/CODEX_PROTOCOL.md`, `governance/REGRESSION_STRATEGY.md` | They reference the existing CI checks: typecheck, tests-baseline, focused-health, governance-drift and integration. |
| `ENGINEERING_MEMORY.md` (M14, NEXUS) | **New:** `governance/ENGINEERING_MEMORY.md` | An index over `governance/decisions/`, `governance/reviews/`, the stop-ship history and `docs/pr-evidence/`. It points to them; it never copies them. |
| `templates/CLAUDE.md` | Existing root `CLAUDE.md` | Merge. Also fix its outdated brand section (ruling D11: `#E51E2A`, `#090A0A`, Inter). |
| `templates/AGENTS.md` | Existing `AGENTS.md`, or new | — |
| `sources/` | **New:** `governance/sources/apex-2026-12/` | Reference copies only. Never authoritative over repository files. |
| `design/SIGNATURE_EXPERIENCES.md`, `design/VISUAL_REFERENCE_MAP.md`, `design/PROTOTYPE_INVENTORY.md` | **New:** `docs/design/apex/` beside `docs/visual-parity/` | Design references; v7.1 stays the design of record for the screens it covers |
| `governance/AI_STACK.md` | **New:** `governance/AI_STACK.md` | Starting point for the activation plan; statuses tracked in `INTEGRATION_REGISTRY.yaml` |
| `verification/BETA_TRACE.md` | `governance/PROOF-TRACKER.md` | Add rows; keep the Proof Tracker as the single tracker |
| `reference/prototype/`, `reference/screenshots/` | **New:** `reference/apex-prototype/` (outside the app build) | The exact prototype source and screenshots. Never imported into the app. The reviewer panel never ships. |

## Rules
1. Repository files outrank package files on anything they already decide (M2 level 3), unless the founders rule otherwise in the register.
2. Existing protected files (e.g. `theme/statusColor.ts`, `utils/scoring/copy.ts`, `config/hydroStateModel.ts`) keep their protection. Thresholds stay in `config/hydroStateModel.ts`.
3. Existing build rules stay in force. Two in particular:
   - Rule 14: no navigation redesign, no new tabs, no system rebuilds.
   - The evidence-only checkbox rule.
4. Integration statuses: `proposed | approved | installed | authenticated | operational | tested | unavailable | deferred`. Only `operational` or `tested` counts as "connected".
