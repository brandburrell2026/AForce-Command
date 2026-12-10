# Independent Codex Verification Protocol (deliverable F)
v1.2 · 9 December 2026 · implements Master Directive M59

## Role
Codex is the **independent** engineering reviewer. It does not build the change it reviews. It verifies Claude Code's work against evidence, not against Claude Code's explanation of it.

## When Codex review is required
- Every Level 2 change (M12): approved features, AI integrations, architecture changes and material performance changes.
- Every release candidate, the January beta included (M64).
- Any change to permissions, consent, sync and offline, notifications, or a protected-core engine (REGRESSION_STRATEGY §2).
- **Evidence traceability (M52A):** every cited study exists at its source (DOI or PMID), says what it is claimed to say, and applies to the population. A Level 3 change has a named reviewer's sign-off on record.
- **Every technology selection and activation plan** (M13): is it the strongest appropriate choice, is the data flow acceptable, and is there real activation evidence?
- On request, whenever Claude Code and a founder disagree on a technical point.

Level 1 changes need passing automated gates only. Codex samples them weekly.

## Inputs Codex must receive
1. The PR diff and its impact note from the [regression strategy](REGRESSION_STRATEGY.md#2-the-dependency-impact-map-must-exist-before-changing-an-engine).
2. The [Master Directive](MASTER_DIRECTIVE.md), [founder decision register](FOUNDER-DECISION-REGISTER-2026-11-18.md) and the relevant canonical contracts.
3. Test results, including the baseline comparison.
4. The acceptance tests the change claims to satisfy.

## What Codex checks, in order
1. **Authority.** No founder decision is altered, scope is not expanded, and nothing that was flagged off is released.
2. **Deterministic authority.** No AI path writes or overrides scores, hydration or recovery calculations, permissions, consent or entitlements.
3. **Correctness.** It actually does what the acceptance test says. Codex runs the tests itself; it doesn't trust reported results.
4. **Privacy and permissions:**
   - Scores never leave the member.
   - Permissions are revalidated at delivery.
   - No leakage through summaries, embeddings, notifications or media.
   - Guest isolation holds.
5. **Reliability.** Idempotency, no duplicates, a revoked or canceled item never reappears, and no last-write-wins on sensitive data.
6. **Security.** Untrusted-input handling, prompt-injection tests, secrets, dependency risk and least privilege.
7. **Truthfulness.** No fabricated confidence, completion, sync state or "connected" claims. Simulations are labeled.
8. **Accessibility, performance and design.** Measured against M48, M54 and M44.
9. **Complexity.** Codex challenges unnecessary dependencies, duplicate engines and scope that isn't required.

## Required finding format
Every finding has: **ID · severity (Critical / High / Medium / Low) · file and line · requirement violated (M-section or founder-decision ID) · reproduction steps or a failing test · expected vs actual · suggested smallest fix.**

Findings without reproducible evidence are labeled "Observation" and don't block a merge.

## Resolution loop (bounded)
1. Claude Code reproduces each finding. If it can't, it replies with evidence and Codex re-checks.
2. Claude Code fixes verified defects with the smallest correction, then reruns the affected and regression tests.
3. Codex re-verifies only the changed areas.
4. There are at most **3 rounds** per PR. Then, **before any founder sees it (v1.3.8):**
   - **Reproduce:** turn the disagreement into a failing or passing test, a benchmark or an independent reference implementation. Most disputes end here.
   - **Specialist challenge:** a third model from a different provider, or a domain tool (security scanner, profiler, Python reference), reviews the evidence only.
   - If it is still unresolved, the change stays **blocked** and the founders get a one-page decision package: both positions, the evidence and a recommendation. Routine technical disagreements should almost never reach the founders.
5. Disagreements are settled by evidence, never by which model prefers what.

## Verdict
Codex issues one of **PASS · PASS WITH CONDITIONS (listed) · FAIL · BLOCKED**. A verdict without evidence attached is invalid.

## Non-negotiables
- **Never fabricate Codex results.** If Codex is unavailable, the review status is **BLOCKED**, and the change doesn't proceed past Level 1.
- If a review is done by another model as a stopgap, it must be labeled as such and cannot satisfy the Definition of Done item "Independent Codex review completed".
- Store Codex reports in `engineering-evidence/codex/<PR-or-release>/`.

## Known state at handoff
- The Circle Infinity prototype refinements of 9 Dec 2026 have **not** had a Codex review. Codex was unavailable in the prototype environment, and the backup independent reviewer hit a usage limit.
- **Status: BLOCKED.** The first Codex task after setup is to review the prototype's Circle behaviors list (MASTER_DIRECTIVE M37) as a specification for production.
