# AFORCE OS — Engineering Handoff Checklist for Brandon
One page · Master Directive v1.4.2 · 9 December 2026

**Your repo's governance stays in charge.** Your Constitution, build rules, stop-ship register, beta checklist and decision register all remain authoritative. This package **merges into them**; it doesn't sit beside them (see `governance/REPO_STRUCTURE.md`).

**The specs are closed.** This package is the single source of truth: one Master Directive (v1.4.2). NEXUS is the name for our engineering system (Claude Code builds, Codex verifies). It is not another directive. Next comes execution.

**Milestones:** AFORCE OS beta **January 2027** · AForce commercial launch window **February 2027** (Super Bowl). The beverage launch and the public software release are separate milestones. Nothing here may put either at risk.

## 1. Before anything else
- [ ] Commit or push all of your current work. Claude Code must never touch uncommitted work or active branches.

## 2. Copy into the repository
- [ ] Follow the merge map in `governance/REPO_STRUCTURE.md`. Only the Master Directive, Codex protocol, regression strategy and engineering memory index are new files; everything else merges into your existing files. Put `sources/` under `governance/sources/apex-2026-12/` as reference.
- [ ] `templates/CLAUDE.md` and `templates/AGENTS.md` → repo root (merge with existing; keep them short).

## 3. Add the documents only you and Julius have
| Document | Why | Status |
|---|---|---|
| ☐ Social v0.4.1 and HydroScan v2 specs | Your ruling D16; Social and HydroScan can't be specified without them | Exist as Claude artifacts; add to `docs/` |
| ☐ HydroScan formula table | Coffee and other coefficients (D tests) | You have it |
| ☐ Intelligence Core definitions | Performance Age™, etc. | **Missing** |
| ☐ 54-section Circle directive | Primary Circle spec | **Missing** (post-beta) |
| ☐ 33-section Reconciliation Protocol | Named, never produced | **Missing**, or retire it |
| ☐ Nov 10 Voice Build Spec | **Blocks some beta voice work** (see SOURCE_INVENTORY voice table). First check whether the repo's `governance/AFORCE_OS_AI_VOICE_SPEC.md` is it or replaces it | Phase 0A |
| ☐ Phantom v1.0 spec | Phantom haptics only | When ready |

## 3b. The look and the machine
- [ ] Read `design/SIGNATURE_EXPERIENCES.md`: the One Breath operator and HydroScan "The Drop", with exact values and your file paths. Build both in Skia and Reanimated.
- [ ] Read `design/VISUAL_REFERENCE_MAP.md`: one visual reference per screen. v7.1 stays in charge for the screens it covers.
- [ ] The exact prototype source is in `reference/prototype/` and is never imported into the app.

## 4. Start Claude Code (Phase 0A, read-only; Phase 0B after U31)
- [ ] Paste `CLAUDE_CODE_STARTUP.md`. Claude Code will:
  1. Baseline the repo.
  2. Audit the beta features first.
  3. Map engines and dependencies.
  4. Start the engineering memory.
  5. Map the CB/L/D/S acceptance tests.
- [ ] It also delivers an **AI activation plan** (`governance/AI_STACK.md`) and fills in `verification/BETA_TRACE.md`.
- [ ] It **stops** with a Phase 0 report and one decision list. No production code changes until you approve.

## 5. Set up Codex
- [ ] Point Codex at `AGENTS.md` and `verification/CODEX_PROTOCOL.md`.
- [ ] First Codex job: review the Phase 0 report and the prototype's Circle behaviors (never reviewed yet).

## 6. Keep open for reference
- [ ] Prototype: https://claude.ai/artifact/NitKtbdBg48iiCrCQBx4SF. It is the reference for One Breath (conversation layout), Circle, HydroScan v3 and the Apex journeys. Use **"Watch Circle work"** and the reviewer demos. Your **v7.1 design of record stays in charge** for the screens it covers. Never ship the reviewer panel, the simulated engines or the AI sample photos.
- [ ] Circle integration plan: https://claude.ai/artifact/Tf9ArA69TxsBnpiuTGDLPU

## 7. Decisions you and Julius owe (one sitting): `FOUNDER_DECISIONS.md` Part 2
Beta-critical, and your repo's own queue first:
- [ ] **Open S1 stop-ship items** (SS-01, 02, 03, 04, 05, 26) and production Clerk: **must be fixed.** They can't be signed off instead, and they come before any polish.
- [ ] **D1 (U15):** conversational model and cloud voice in One Breath. A, B or C?
- [ ] **D6 (U16):** LOCK-IN spelling. Julius's rule is LOCK-IN.
- [ ] **D12/K8 (U17):** retire the leaderboard and achievements screens.
- [ ] **U4:** is basic Social in the January beta?
- [ ] **U9:** write down the two-investor-call test.
- [ ] **U12:** HydroScan coefficients.
- [ ] **C2/U11:** OS Performance price and bundle terms.

Also: the rest of D2–D17, and confirm the 9 Dec entries in `DECISION_LOG.md` (titles, NEXUS, milestones, red rule).

## 7b. Timeline reality
By **4 January**: beta scope only. The full Apex and Circle vision is the 2027 phased roadmap. Before the **February** launch, complete the commercial-launch checkpoint in `roadmap/ROADMAP.md`.

## 8. What "done" means
**Routine engineering (M12 Levels 1–2) is done** when tests pass on real builds, Codex gives a PASS and the evidence is in `engineering-evidence/`. No founder sign-off needed. **Your sign-off** is only for Level 3 and Tier B decisions (M12, M52B) and for production release authorization (M64). AI saying it's done doesn't count. A prototype passing in a browser doesn't count.

**Beta first. Everything else behind flags. Nothing restarted. NEXUS never blocks AFORCE OS.**
