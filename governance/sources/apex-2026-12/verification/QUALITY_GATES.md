# Quality Gates: A+ Only From Evidence
v1.4.0 · 10 December 2026 · Master Directive M56, M60, M63

**Category count is generated** (`verification/CONSISTENCY_REPORT.md`).

**Phase-specific (v1.3.9):** A+ is judged per release. Everything *enabled* in that release must meet the bar. Deferred capabilities (for example C08 sweat-electrolyte loss, Phase 2) stay listed as DEFERRED, are never counted as delivered, and are never built early to raise a score.

**Rule:** a category is A+ only when its measured evidence meets the bar below on real devices or real data. No AI-assigned grade, and no average across categories. **One critical failure anywhere blocks an overall A+.** Thresholds marked *proposed* are set or confirmed in Phase 0 from the baseline.

| Category | A+ evidence | Bar |
|---|---|---|
| AI and contextual reasoning | Held-out scenario set, 12-point check (M56) | Beats the generic-AI baseline **and the strongest competing frontier models** given the same context, on a **held-out** set; zero unsafe answers |
| Engineering architecture | Engine registry + dependency map | One owner per responsibility; no competing engines; no circular dependencies |
| Voice | CB tests on iPhone and Android | Spec latency targets met at p95 (M54); interruption ≤ 150 ms *proposed* |
| Text | CB15–CB29 | Voice/text parity; zero lost drafts; zero duplicate actions |
| Scientific integrity | Research register | 100% of citations verified at source; every Tier A rule meets the M52B threshold |
| Hydration calculations | CALCULATION_REGISTER + property tests | Every calculation **enabled in the release** VERIFIED (deferred ones listed); TypeScript and Python reference agree; CB39–CB45 pass |
| Personalization and memory | Memory tests | Only approved facts used; member can view, edit, delete; lessons improve the next comparable Moment (CB29) |
| Anticipatory intelligence | Notification log | Right step at the right time; ≤ 3 automatic touches per Moment; Quiet always wins |
| Long-horizon ambitions | M22 acceptance | Missed sessions re-plan only what changed; recreation treated equally |
| Aesthetics | Screenshot suite, every screen and state | Screenshot regression across devices and states; **independent visual review** (a specialist model plus a human designer pass); matches VISUAL_REFERENCE_MAP; the orb is the only **red** light; HydroScan's bone-white optical light is the one approved exception (SIGNATURE_EXPERIENCES) |
| Usability | First-time user tests | First useful Moment ≤ 60 s; measured task completion, comprehension, taps and time per task with people new to AFORCE |
| Multilingual | Per released locale | Zero missing keys; semantic accuracy and safety equivalence checked by back-translation and an independent model; natural-language quality; CB30–CB33; U26 |
| Integrations | CB35–CB36 | No duplicates; revocation propagates; stale data labelled |
| Performance and battery | Device profiling | M54 budgets at p95 incl. lower-end Android; 120 FPS on 120 Hz devices, 60 FPS minimum, measured |
| Security | Independent adversarial test | Zero high or critical findings open; S1 stop-ship items fixed |
| Privacy | Data-isolation tests | Server-enforced permissions; deletion and export complete |
| Accessibility | Screen reader + Reduce Motion on device | WCAG 2.2 AA; every flow reachable without voice, colour or gesture |
| Reliability | Fault injection | No data corruption; recovery after kill, offline and provider outage |
| Scalability | Load test | Meets the approved concurrency assumption *proposed in Phase 0* |
| Cost | Cost tracking | Within M55 ceilings per active member; U31 caps enforced with auto-suspend |
| Travel and offline | CB46–CB57 on device | Tier 1 fully offline; zero duplicates on reconnect; correct local times across zones and DST; no fabricated live data |
| Autonomous engineering | M68.1 | Phase 0B: one mission proven. Phase 1: ≥ 3 missions in different categories, each Codex-verified with zero regressions |
| Continuous improvement | Regression history | Zero regressions; gains confirmed on held-out scenarios the optimizer never saw |
