# AFORCE OS — Final Engineering Package
v1.4.2 · 9 December 2026 · prepared for Brandon Burrell (Founder & CEO) and Julius Burrell (Co-Founder & COO)

Start with **HANDOFF_CHECKLIST.md**, then read **CHANGELOG_AND_WEAK_SPOTS.md**.

**v1.2:** aligned with Brandon's repository (S14). The repository's existing governance (Constitution, build rules, stop-ship register, beta checklist, decision register, proof tracker) stays authoritative. This package merges into it; it creates no parallel files.

| Deliverable | File |
|---|---|
| A. Canonical master engineering directive | `governance/MASTER_DIRECTIVE.md` (M1–M68) |
| B. Requirement traceability matrix | `governance/TRACEABILITY_MATRIX.csv` (row count in `verification/CONSISTENCY_REPORT.md`), source sections across S01–S33, each with a disposition and Master Directive mapping |
| C. One-page handoff checklist | `HANDOFF_CHECKLIST.md` |
| D. Claude Code startup instruction | `CLAUDE_CODE_STARTUP.md` |
| E. Repository governance structure | `governance/REPO_STRUCTURE.md` plus `templates/CLAUDE.md` and `templates/AGENTS.md` |
| F. Codex verification protocol | `verification/CODEX_PROTOCOL.md` |
| G. Roadmap protecting the January launch | `roadmap/ROADMAP.md` |
| H. Regression and dependency protection | `verification/REGRESSION_STRATEGY.md` (includes the CB/L/D/S and journey test catalog) |
| I. Unresolved founder decisions | `governance/FOUNDER_DECISIONS.md` Part 2 (U1–U32) |
| J. Source inventory, including what's missing | `governance/SOURCE_INVENTORY.md` |
| Signature experiences (One Breath operator, HydroScan "The Drop") | `design/SIGNATURE_EXPERIENCES.md` |
| Everything agreed in the prototype | `design/PROTOTYPE_INVENTORY.md` |
| Screen-level visual map | `design/VISUAL_REFERENCE_MAP.md` |
| Recommended AI stack and activation order | `governance/AI_STACK.md` |
| Beta requirement-level traceability | `verification/BETA_TRACE.md` |
| Prototype source and screenshots | `reference/prototype/`, `reference/screenshots/` |
| Sources | `sources/S01–S13`: the original documents, unedited |

## Read this before relying on the package
- **Traceability is at section level** (see the generated report for the count). The requirement-level extension, one row per individual requirement linked to code and tests, can only be done against the actual repository. It is Phase 0 work for Claude Code (Master Directive M67 #2). Beta sections come first.
- **Two named documents were never supplied:** the 54-section Circle Infinity directive and the 33-section Architecture Reconciliation Protocol. Neither was reconstructed. Circle currently rests on the 20-section directive plus the two refinement reviews.
- **Founder decisions** were compiled from what the founders have stated over time. Both founders should read `FOUNDER_DECISIONS.md` Part 1 once and correct anything that's off before it's treated as locked.
- **Restored detail:** several concrete Section 0 requirements had been dropped from the 62-section Master Authority. They are back in the canonical directive: the emergency-escalation list, the legal register, latency targets, the notification budget, cost ceilings, the beta release gate and the Parking Lot.
- **Still not included, because they were never supplied:** the 54-section Circle directive, the 33-section reconciliation protocol and the Intelligence Core formulas. If ChatGPT or the founders have them, add them; they are not assumed.
- **v1.1:** NEXUS is now the name of the engineering system, not a new directive. The package adds runtime independence, engineering memory, and the January beta / February 2027 commercial-launch milestones (kept distinct from public software release).
- **The specification set is closed.** No new features were added. Next is engineering execution.
