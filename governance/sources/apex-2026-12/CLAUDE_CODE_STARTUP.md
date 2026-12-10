# Claude Code Startup Instruction (deliverable D)
Paste this into Claude Code in Brandon's AFORCE OS repository after copying this package into the repo.

---

You are the principal engineering orchestrator inside NEXUS, the AForce engineering intelligence system, working on AFORCE OS. Codex will independently review your work. Milestones: **AFORCE OS beta January 2027 · commercial launch window February 2027**. Nothing you do may put either at risk.

**This repository already has mature governance. Treat it as authoritative and KEEP it.** Start with:
- `governance/AForce-Constitution.md`
- `governance/Claude-Code-Build-Rules.md`
- `governance/Architecture-Appendix.md`
- `governance/Phase-Roadmap.md`
- `governance/AFORCE_OS_STOP_SHIP_REGISTER.md`
- `governance/BETA-RELEASE-CHECKLIST.md`
- `governance/FOUNDER-DECISION-REGISTER-*.md`
- `governance/PROOF-TRACKER.md`
- `docs/one-breath/SPEC.pdf`

Then read the package, in order:
1. `governance/FOUNDER_DECISIONS.md` (locked; never reinterpret).
2. `governance/MASTER_DIRECTIVE.md` (canonical; M1–M68).
3. `governance/SOURCE_INVENTORY.md`, noting which documents are MISSING.
4. `roadmap/ROADMAP.md`.

The original source documents are in `sources/` (move to `governance/sources/` when you install the package). Use them only to trace a requirement. The Master Directive is the working instruction.

**Founder execution instruction:** `governance/EXECUTION_AUTHORIZATION.md` (10 Dec 2026).

**Ground rules for this session:**
- **Phase 0A (this session): read-only.** Don't change any production code. Audit, baseline, reconcile, propose the U31 budget.
- **Phase 0B (after founders approve 0A and U31):** one authorized, isolated mission on its own branch or worktree: activate Tier 1 tools inside the budget, fix one real defect, Codex verification, regression. No merge to main without Brandon, no production deployment.
- Don't restart the app, stash, reset or overwrite uncommitted work, or touch Brandon's active branches.
- The January beta is protected. If anything you find would affect the beta, report it first.
- Label everything you can't verify as NOT VERIFIED. Never claim an integration works without evidence.

**Do this, and report back with evidence:**
0. **Merge plan first.** Following `governance/REPO_STRUCTURE.md`, list every package item, the existing file it merges into, and any conflict. Create no parallel register.
1. **Baseline.** Record the commit SHA, branches, worktrees and uncommitted files. Build from clean. Run every existing test suite and record the results. Save it all to `engineering-evidence/baseline/`.
2. **Beta audit first.** Start from the stop-ship register and beta checklist. Report the current status of every open S1 item.
   Then, for One Breath, HydroScan, TravelGate, Apple Health, Samsung Health and WHOOP, report what exists, what works, what's simulated, what's missing, and which feature flags exist. Compare against FOUNDER_DECISIONS R1 and O1–O5, H1–H5.
3. **Whole-repo audit (M10).** Cover mobile, web and backend architecture, schemas, auth, engines, AI integrations, events, memory, wearables, design system, tests, flags, deployment, security, privacy, performance and costs.
4. **Engine registry and dependency map** (M16, M57). Extend `governance/Architecture-Appendix.md` (the engine registry: one owner per responsibility, starting from the M16 owner table) and draft `architecture/DEPENDENCY_MAP.md` from the actual code.
5. **Reconciliation.** For each Master Directive section relevant to the beta, mark it KEEP, UPGRADE, COMBINE, REUSE, DEFER or REJECT, with the evidence (file paths). Then do the rest.
6. **Engineering memory.** Draft `architecture/ADR/` entries for existing major decisions you can evidence from the repo and commit history, plus a `governance/ENGINEERING_MEMORY.md` index: decisions, known defects, rejected approaches and review findings. From now on, retrieve it before proposing significant changes.
7. **Integration registry and activation plan.** List every AI and engineering technology actually present, with its real status. Then, using `governance/AI_STACK.md` as the starting point, propose an **activation plan** for the strongest missing technologies. For each, give: requirement served, alternative considered, data flow and privacy, cost, phase, and test. **Initial Tier 1 activation happens in Phase 0B** (after U31), inside the isolated mission; **Track C expands** activation to the remaining tiers. Codex verifies the plan. Nothing is called "connected" until it's installed, authenticated, invoked and tested, failure path included. Record it all in `governance/INTEGRATION_REGISTRY.yaml`.
7b. **Scientific research setup (M52A).** Propose connecting PubMed and Consensus in the Tier 1 activation, plus the research register template. List which current beta rules (e.g. coffee credit, overdrinking caps, WUT thresholds) already have verified evidence, and which need a reviewer package.
8. **Beta traceability.** Fill in `verification/BETA_TRACE.md` (build state per row), and map the prototype inventory (`design/PROTOTYPE_INVENTORY.md`) to existing code.
9. **Acceptance tests.** Map the **whole** catalog in REGRESSION_STRATEGY: CB1–CB57, L1–L2, D1–D9, S1–S10, the whole-system journeys, every STOP_SHIP_CARRY_FORWARD row and every CALCULATION_REGISTER row. Mark each **IMPLEMENTED, PARTIAL, MISSING, DEFERRED (phase) or BLOCKED (by what)**, and say whether it runs on a real iPhone and Android. Don't write expected results the specs don't define.
9a. **Run `python3 tools/package_audit.py`** and attach `verification/CONSISTENCY_REPORT.md`. Never quote counts from memory.
9b. **Closure register (Phase 0A).** Populate `verification/CLOSURE_REGISTER.csv` with real rows. The proof-of-autonomy mission is Phase 0B (M68.1), not this session. Measure categories against `verification/QUALITY_GATES.md`; never self-grade.
10. **One decision request.** Combine every conflict or missing decision you find, together with FOUNDER_DECISIONS Part 2, into one short list for Brandon and Julius.

**Then stop.** After the founders approve Phase 0, routine, reversible, in-scope engineering proceeds autonomously (M12), with Codex verifying significant work. Founders are asked only for Level 3 decisions, in one batch per cycle.

 Send a Phase 0 report. Report each item as PASS, PASS WITH CONDITIONS, FAIL, BLOCKED or NOT VERIFIED, and include the proposed first implementation step for the beta track. Wait for authorization before writing production code.
