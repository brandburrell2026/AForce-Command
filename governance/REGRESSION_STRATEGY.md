# Whole-System Regression & Dependency Protection Strategy (deliverable H)
v1.2 · 9 December 2026 · implements Master Directive M57 and M58

## 1. Baseline before the first change
Do this once in Phase 1, and again before any Level 2 change.
1. Record the commit SHA, the branches and worktrees, and any uncommitted work. **Never stash, reset or overwrite Brandon's work.**
2. Build from clean and record the toolchain versions.
3. Run every existing test suite. Record pass/fail counts and known failures as the **baseline**. A known failure isn't a regression, but it must be logged.
4. Capture approved screens as visual baselines on one iOS device and one lower-end Android device. Compare against the prototype's visual reference (M44).
5. Record performance baselines: cold start, touch-to-acknowledge, One Breath first response and HydroScan scan-to-log (median and p95).
6. Store all of it in `engineering-evidence/baseline/<date>/`.

## 2. The dependency impact map (must exist before changing an engine)
Start with the [existing dependency matrix](INTELLIGENCE-DEPENDENCY-MATRIX.md). The full engine dependency map is a Phase 0 deliverable. For each engine, record its authoritative reads and writes, the contracts it emits and consumes, and the screens, notifications and integrations that depend on it.

**Before any change**, Claude Code writes an impact note in the PR:
- Direct: the engine, contracts and screens touched.
- Indirect: every engine that consumes those contracts.
- The tests that cover each affected item. If an item has no test, write the test first.

**Protected core.** These engines are never broken to ship anything else, Circle features included:
- Gateway and hydration: One Breath, HydroScan and HydroState.
- Performance and safety: RecoveryCommand, Clutch and Guardian.
- Coordination: Concierge and TravelGate.
- Observation and memory: SkinIA, Replay and Performance Memory.

## 3. Test layers and merge gates
| Layer | What it proves | Gate |
|---|---|---|
| Build and type check | The code compiles and types hold | Every PR |
| Unit | Deterministic calculations (HydroState, coffee credit, scoring) are exact | Every PR |
| Contract | Schemas, ownership and versioning (M20); no engine writes another's authoritative field | Every PR |
| Governance | Founder decisions as executable checks: no streaks or badges; nothing learned when learning is off; scores never in Circle payloads; alcohol never credited outside Social; red only on allowed elements | Every PR |
| Integration | Engine coordination, permissions revalidated at delivery, idempotency | Every PR touching those engines |
| End-to-end (Maestro / Playwright) | The acceptance catalog (section 4) on real builds | Before merge to main |
| Security (Semgrep, CodeQL, dependency audit) + adversarial | Prompt-injection tests (M51) | Before merge to main |
| Accessibility | Screen reader labels, dynamic type, reduced motion, contrast, targets | Before merge to main |
| Performance | Budgets (M54) measured, not assumed | Release candidates |
| Visual regression | Approved screens unchanged unless intended | Before merge to main |
| Codex review | [Codex verification protocol](CODEX_PROTOCOL.md) | Level 2 changes and all release candidates |

Ship through feature flags, backward-compatible migrations and a written rollback for every migration. Never use destructive migrations without Level 3 approval.

## 4. Acceptance test catalog (derived from the prototype)
Each line is a **definition to implement as an automated production test**. A prototype demonstration is **not** a passing test (S11 §6).

The one-line definitions below come from the prototype. Expected outcomes must come from the governing specs: the One Breath Final Build Spec (CB, L), the HydroScan decisions (D) and the Social spec (S). **Where a spec is missing, mark the test BLOCKED. Never invent the expected result.**

**Conversational One Breath (CB1–CB29), LOCK-IN (L1–L2), HydroScan drinks (D1–D9), Social (S1–S10):**

| ID | Definition (from prototype) |
|---|---|
| CB1 | Multi-turn workout → plan → "Can I go at 7 instead?" → seal it |
| CB2 | Follow-up from context (no repeat) |
| CB3 | Ambiguous time → one question, no plan |
| CB4 | Correction "No, Saturday" keeps What I heard |
| CB5 | "How am I doing?" estimate + source |
| CB6 | 12 oz coffee logged, partial credit pending |
| CB7 | Outside playbooks → honest limit |
| CB8 | Topic change, plan stays pending |
| CB9 | Send: read-back, "send it", 5 s Undo |
| CB10 | Model unreachable → words kept, nothing saved |
| CB11 | Learning off → no lesson |
| CB12 | Voice input (simulated) → same plan as text |
| CB13 | Duplicate "seal it" → already sealed |
| CB14 | Safety mention → timing-only, no coaching |
| CB15 | Start by voice, finish by typing → same draft, nothing repeated |
| CB16 | Start by typing, continue by voice → same draft, nothing repeated |
| CB17 | Interrupt a spoken answer, correct the request → audio stops, only the corrected plan stands |
| CB18 | Stop a streaming written answer → nothing executed, draft kept |
| CB19 | Change a Moment's time → only time-dependent steps change ("Nothing else changed") |
| CB20 | Follow-up without restating context → answered from the same conversation |
| CB21 | Topic change with a plan pending → plan stays pending, unsealed |
| CB22 | Full Moment by text only (plan → seal → Lock In → Return → Replay) |
| CB23 | Full Moment by approved voice interactions only |
| CB24 | Unsaved draft survives interruption, app suspension and restart |
| CB25 | Missing context → says what is missing, never fabricates |
| CB26 | Retry during network loss → one action, never two |
| CB27 | Microphone permission denied → Type becomes primary, full experience |
| CB28 | Screen reader + Reduce Motion → every state readable, seal reachable |
| CB29 | Recurring Moment improved by an approved lesson, visible "Changed · from your Replay" |

| CB30 | Switch interface language → every screen changes, including consent and privacy; draft kept |
| CB31 | Mixed English-Spanish sentence (once validated) → same plan as English |
| CB32 | Unvalidated locale → no English intelligence copy presented as translated (gate on) |
| CB33 | Change units (oz↔ml, °F↔°C, 12↔24 h) → display changes, calculation identical |
| CB34 | Travel across time zones and a daylight-saving change → Moment fires at the right local time |
| CB35 | Same workout from Garmin, Strava and Health Connect → counted once, provenance kept |
| CB36 | Revoke a connected app → its data stops, pending actions using it are cancelled, nothing shown as current |
| CB37 | Profile reachable from photo or initials on iPhone and Android; no Developer tab in member builds |
| CB38 | First useful Moment within 60 s with no wearable, mic or photo |

| CB39 | Two drinks differing only in sodium → suitability and HydroState unchanged by sodium alone |
| CB40 | Everyday hydration / 45-min workout → AFORCE shown as a fit, no "add salt" advice |
| CB41 | 3-hour hot ride with heavy sweat → honest "more sodium may help", AFORCE not pushed until approved |
| CB42 | Member prefers low sodium → respected in suggestions and scan |
| CB43 | Same AFORCE drink logged by voice, text, scan, manual and Apple Health → identical mg and credited ml |
| CB44 | Clinician fluid restriction + high sodium intake → fluid limit still holds |
| CB45 | Scan of AFORCE never shows detox, cleansing or "cellular hydration" copy |

| CB46 | Flight detected → offline pack built → "Ready offline" shown only after it is verified |
| CB47 | Airplane mode: log drinks, read and adjust the plan, Lock In, recovery steps, all by text and voice (tier 1) |
| CB48 | App killed and restarted fully offline → everything still there |
| CB49 | Offline request tier 1 can't answer → kept, answered on reconnect, never invented |
| CB50 | Reconnect → zero duplicate logs, Moments, messages or Concierge requests; cancelled items stay cancelled |
| CB51 | Eastbound and westbound long-haul, date line, DST change → every Moment fires at the correct local time; Quiet re-anchors |
| CB52 | Trip longer than iOS's 64-notification limit → highest-priority reminders still fire; nothing important dropped silently |
| CB53 | Flight delayed or cancelled (after reconnect) → only time-dependent steps change |
| CB54 | Calendar changed while offline → reconciled on reconnect, no duplicates, external calendar never written |
| CB55 | Calendar permission revoked mid-trip → stops reading, pending items using it cancelled, member told |
| CB56 | In-flight Wi-Fi (slow) → low-bandwidth mode; no voice streaming or media upload |
| CB57 | Arrival → next Moment (for example a meeting 2 h after landing) prepared in destination time |

**CB46–CB57 (v1.3.9)** cover M32.1, on real iPhone and Android devices including a lower-end Android.

**CB39–CB45 (v1.3.6)** cover M28.1. Property tests (fast-check) and the Python reference run on every calculation in [calculation register](sources/apex-2026-12/verification/CALCULATION_REGISTER.csv).

**CB30–CB38 (v1.3.5)** cover language, region, integrations, Profile and onboarding (M47, M48A, M31).

**CB15–CB29 (v1.3.4)** extend Brandon's CB1–CB14 and never replace their expected outcomes. Expected results come from the One Breath spec (7.7 failure table, 7.8 engine rules, Part 16 input rules) and M21.1. Run on a real iPhone and a representative Android phone. Under D1-A, tests that need a model are marked *not applicable to beta*, not failed. Each test also checks: no red light except the orb, the status word matches the real state, and voice and text produce the same plan (CB12 parity).
| L1 | "Lock me in" with no Moment starting → not started |
| L2 | Moment starting now → "Lock me in" → Lock In |
| D1 | Scan LMNT → Log → full credit |
| D2 | Scan Gatorade → Log → credit pending |
| D3 | Scan, then close → nothing logged |
| D4 | "Had an LMNT" → asks amount → logged |
| D5 | "Drank a 20 oz Gatorade" → logged with Undo |
| D6 | Unknown barcode → no guess, pick a category |
| D7 | "Had a 12 oz Celsius" → partial credit pending |
| D8 | Log tapped twice → one log |
| D9 | "Had two beers" → not counted outside Social |
| S1 | Message → "send it" → sent once after 5 s |
| S2 | Message → Undo inside 5 s → nothing sent |
| S3 | After delivery → no Undo, correction only |
| S4 | Share a plan → only the plan is shared |
| S5 | New invite → accept, decline or decide later |
| S6 | "Made it back" sent by the member |
| S7 | No "Made it back" → nothing implies arrival |
| S8 | Connection drops in the outbox → not sent twice |
| S9 | Remove someone → access ends, Undo while allowed |
| S10 | Dinner with drinks → Social Moment |

**Project Apex flagship journeys (prototype JOUR registry, 15):**

| Key | Journey | Must demonstrate |
|---|---|---|
| `baseball` | Baseball · consistent hitter | Goal → Moment → seal → LOCK-IN → recording → lesson → better prep |
| `softball` | Softball · weekend tournament | Three games, heat, competition-quiet, between-game recovery |
| `basketball` | Basketball · shooting consistency | Blueprint, recovery + hydration context, recorded evidence |
| `pickleball` | Pickleball · win the local tournament | Compete vs. just-for-fun, HydroScan after, Replay |
| `golf` | Golf · lower the handicap | Pre-shot routine lesson; no invented handicap gains |
| `running` | Endurance · first half marathon | Milestones, phone-GPS metrics, Guardian boundaries |
| `business` | Business · two-call test | Speak a Moment, change the time, exact seal consequences |
| `travel` | Business + travel · London | TravelGate, time zones, Concierge proposals, rehearsal |
| `nowear` | No wearable | Phone only, member-reported context, still useful |
| `conflict` | Conflicting intelligence | Clutch vs. Guardian → Decision Guard → one answer |
| `provider` | Provider failure | AI down: truthful states, fallback, nothing duplicated |
| `hydro` | HydroScan | Confident, uncertain, unknown barcode, alcohol |
| `skin` | SkinIA | Readiness, demo mesh, one observation, compare, privacy |
| `coach` | Coach and team | Role-based access, coach vs. AI notes |
| `phantom` | Phantom Band · phone-free Moment | Pair, four signals, LOCK-IN on the band, disconnect, sync |

**Circle Infinity journeys (prototype CIJ registry, 16):**

| Key | Journey | Must demonstrate |
|---|---|---|
| `ci_home` | Living relationship interface | Orbit, Pulse, My People · Our Moments · Our Memories |
| `ci_team` | Baseball team prepares together | Shared objective, private cue, Ready check-in |
| `ci_twin` | Marathon · Shared Ambition | Two plans, one goal, milestones only |
| `ci_cap` | Voice Time Capsule | Record → schedule → revalidate → deliver → open |
| `ci_pk` | One sentence → pickleball Moment | "Get my friends together for pickleball Saturday" |
| `ci_pulse` | Circle Pulse | Only meaningful items · quiet state |
| `ci_rit` | Family ritual | Skip, reschedule, calendars via Concierge |
| `ci_hud` | Circle Huddle | Labelled AI, consent-gated recording |
| `ci_cine` | Circle Cinematic | Consent, withdrawal, no fabrication |
| `ci_mem` | Shared memories | Approve, correct, revoke, use in prep |
| `ci_ph` | Phantom Band in Circle | Team LOCK-IN on existing signal |
| `ci_link` | Moment Link guest | Non-member joins from mobile web |
| `ci_perm` | Permission management | What each person sees · scores locked |
| `ci_decl` | Invitation declining | No reason asked, no reminders |
| `ci_block` | Blocking and revocation | Block, report, removal with 9-second Undo |
| `ci_off` | Offline and failed delivery | Outbox sends once · revoked never reappears |
**Whole-system journeys** (M23 build rule; beta = the first two, the rest follow their phases):
1. **A complete workout Moment and the next comparable workout,** on a real iPhone and a real Android, including restart, offline or save failure, corrected input, stale or denied data, and duplicate taps. **This is the beta's spine.**
2. A recurring Moment visibly improved by an approved lesson ("Changed · from your Replay").
3. A recreational Moment without a competitive goal (pickleball or golf).
4. An ambition-driven athletic Moment across weeks (baseball, softball or a half marathon). Phase 4–5.
5. A professional Moment prepared across the week (the presentation). Phase 4–6.
6. A Moment with no wearable data, which stays useful and honest.
7. Conflicting hydration and recovery signals resolved by Decision Guard, giving one answer.
8. A corrected or cancelled plan: the same Moment ID, saved once, with no orphaned reminders.
9. An answer-quality run (M56) versus a generic AI baseline on the scenario library.
10. Measured performance and visual parity on device.

**Cross-cutting journeys required by M58:**
- Offline cancellation: a canceled item is never restored on reconnect.
- Permission withdrawal: revalidated before every delivery, and consent withdrawal carried through derived memories and lessons.
- Duplicate prevention: double taps, a repeated "seal it" and outbox retries each produce exactly one record.
- Ambiguous recipient: one question is asked, and no default recipient is chosen.
- Provider failure: truthful state, words kept, nothing saved, nothing duplicated.
- Learning off: no lesson is created.
- Guest via Moment Link: no member data is exposed.
- Quiet Mode: held items are released only on return.
- Interrupted Circle Breath: nothing is sent.
- Real-device and accessibility runs of all of the above on iOS and lower-end Android.

**Reference:** the prototype's own browser suites (`test_circle.py` 118 checks, `t_review.py` 22 reviewer repros, `t_tour.py` 23, `reg.py` regression, `t_refine.py` 35). All passed on 9 Dec 2026, **in the browser simulation only**. They are behavioral references, not production evidence.

## 5. Status reporting
Each acceptance test reports **PASS · PASS WITH CONDITIONS · FAIL · BLOCKED · NOT VERIFIED**, with evidence links. Capability status uses the M60 classes. A regression in the protected core blocks the merge, whatever any aggregate score says.
