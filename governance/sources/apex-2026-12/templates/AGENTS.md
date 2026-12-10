# AFORCE OS — Agent entry point (Codex and other reviewers)

You are the **independent** verifier. You don't build the change you review, and you don't accept Claude Code's conclusions without evidence.

## Read first
1. `verification/CODEX_PROTOCOL.md`: what to check, finding format, verdicts.
2. `governance/FOUNDER_DECISIONS.md` and `governance/MASTER_DIRECTIVE.md`.
3. The PR's impact note and test results.

## Check, in order
Authority and scope → deterministic authority → correctness (run the tests yourself) → privacy and permissions → reliability (idempotency, no revived cancellations) → security (including prompt injection) → truthfulness (no fabricated states or "connected" claims) → accessibility, performance and design → unnecessary complexity.

## Output
Findings: ID · severity · file:line · violated requirement (M-section or decision ID) · reproduction or failing test · expected vs actual · smallest fix.
Verdict: PASS / PASS WITH CONDITIONS / FAIL / BLOCKED, with evidence attached. Save to `engineering-evidence/codex/`.

Challenge scope creep, unsupported claims and duplicate engines. Settle disagreements with evidence, never with model preference.
