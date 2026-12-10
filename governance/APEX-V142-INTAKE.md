# AFORCE OS Engineering Package v1.4.2

Imported from Julius Burrell’s six December 10, 2026 messages in Apple Mail. The original package remains [intact in the source archive](sources/apex-2026-12/README.md). The import is based on AForce-Command main at `68082833`.

| Apple Mail message, ET | Imported material |
|---|---|
| 12:33 a.m. · Package email 2 of 2 | 50 JPEGs and their [index](../reference/apex-prototype/screenshots/INDEX-JPEG.md) |
| 12:38 a.m. · Lossless images, part 1 | PNG references |
| 12:39 a.m. · Lossless images, parts 2, 3 and 4 | PNG references. The complete set contains 50 PNGs and their [index](../reference/apex-prototype/screenshots/INDEX.md). All 50 stems also exist as JPEGs. |
| 9:29 a.m. · Resent package email 1 of 2 | Specs, source documents, tools, and the frozen [Apex prototype](../reference/apex-prototype/prototype/HOW_TO_RUN.md), including 46 scripted voice clips |

## Repository destinations

- [Master Directive](MASTER_DIRECTIVE.md), [AI stack proposal](AI_STACK.md), [Parking Lot](PARKING_LOT.md), [Codex protocol](CODEX_PROTOCOL.md) and [regression strategy](REGRESSION_STRATEGY.md).
- [Decision register](FOUNDER-DECISION-REGISTER-2026-11-18.md) for U1–U32 and the [locked-decision reconciliation](FOUNDER-DECISION-REGISTER-2026-11-18.md#part-d--v142-locked-decisions-reconciliation), [Proof Tracker](PROOF-TRACKER.md) for beta requirements and prototype journeys, [architecture appendix](Architecture-Appendix.md) for engine ownership, and [phase roadmap](Phase-Roadmap.md) for milestones.
- [Beta checklist](BETA-RELEASE-CHECKLIST.md), [stop-ship register](AFORCE_OS_STOP_SHIP_REGISTER.md), [claims register](CLAIMS-REGISTER.md) and [terminology registry](TERMINOLOGY-REGISTRY.md).
- [Design inventory](../docs/design/apex/PROTOTYPE_INVENTORY.md), [visual reference map](../docs/design/apex/VISUAL_REFERENCE_MAP.md), [signature experiences](../docs/design/apex/SIGNATURE_EXPERIENCES.md) and [formulation claims reference](../docs/design/apex/FORMULATION_CLAIMS.md). The prototype and media are engineering references outside the mobile app build.
- [Original handoff checklist](sources/apex-2026-12/HANDOFF_CHECKLIST.md), [Phase 0A startup brief](sources/apex-2026-12/CLAUDE_CODE_STARTUP.md), [execution brief](sources/apex-2026-12/governance/EXECUTION_AUTHORIZATION.md), [source inventory](sources/apex-2026-12/governance/SOURCE_INVENTORY.md), [traceability matrix](sources/apex-2026-12/governance/TRACEABILITY_MATRIX.csv) and [calculation register](sources/apex-2026-12/verification/CALCULATION_REGISTER.csv).

The four supplemental One Breath views are present in both formats alongside the original indices. Their filename stems are `ob_v134_compact_orb_plan`, `ob_v134_golf_question`, `ob_v134_text_mode` and `ob_v134_voice`.

The imported requirements await reconciliation against current code and evidence. Existing approved decisions govern conflicts. New approvals and app behavior are outside this document and asset intake.

The integration registry and the full dependency map are Phase 0 deliverables. The [existing dependency matrix](INTELLIGENCE-DEPENDENCY-MATRIX.md) and [package closure-register seed](sources/apex-2026-12/verification/CLOSURE_REGISTER.csv) provide starting evidence. No integration status or closure is inferred from this import.

## Verification

From `governance/sources/apex-2026-12` run `python3 tools/package_audit.py`. The [consistency report](sources/apex-2026-12/verification/CONSISTENCY_REPORT.md) records the result. Its screenshot entry count includes the two index files.

All 72 prototype files match the [frozen checksums](../reference/apex-prototype/PROTOTYPE_BASELINE.sha256). The separately supplied [CSV manifest](../reference/apex-prototype/PROTOTYPE_MANIFEST.csv) retains an earlier checksum for `HOW_TO_RUN.md`. It is preserved as delivered.
