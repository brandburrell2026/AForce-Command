# AFORCE OS · Proof Tracker (Complete App Spec v1.8.2)

**Status:** Open · **Owner:** Brandon (build evidence), Julius (decisions) · **Created:** 2026-11-12 against `main@0f68f387`
**Source:** AFORCE OS Complete App Spec v1.8.2 (Nov 11, 2026). Appendix A §7 defines the rows and columns; Part 6.7 adds V1–V12, Part 7.9 adds CB1–CB14 and Part 8.7 adds V13–V18.

**Rule:** nothing is built or proven until this file has evidence for it. A row is **PASS** only when the
*Test evidence* column names a test file or a device run (device, OS, build, date, tester) and the *Platform*
column names both iPhone and Android where the row needs a device (`D`). The prototype proves no production
behavior.

**Columns:** ID · Requirement · Source spec · Prototype · Implementation location · Test evidence · Platform · Gap.
*Implementation location* lists only code that exists on `main` today, from the 2026-11-12 audit. "Partial"
means the code covers part of the row, not that the row passes. Empty means nothing exists yet.

**Gap tags:** P prototype · S sample data · B backend · D real-device validation (iPhone + Android) ·
X expert review · ? product decision (Julius).

---

## 1. Workout pilot (Appendix A §7)

| ID | Requirement | Source spec | Prototype | Implementation location | Test evidence | Platform | Gap |
|---|---|---|---|---|---|---|---|
| W1 | Workout: night-before prep → Seal | A §1; Loop 11.2 | P | Partial: `components/oneBreath/MomentPreparationScreen.tsx` (mirror → plan → hold to seal) | | | B, D |
| W2 | Before the Moment: current / changed → re-seal, same Moment ID | A §1 stage 2 | P | Partial: change re-review in `MomentPreparationScreen.tsx`; `services/momentPreparationLifecycle.ts` | | | B, D |
| W3 | One Breath by voice and by text produce the same Mirror | A §1 stage 3 | P (voice simulated) | Partial: `hooks/useOneBreathVoice.native.ts` (iOS only) feeds the same parser `services/oneBreathDraft.ts` | | | D |
| W4 | Corrected input (Adjust, unclear word) | Loop §2 | P | | | | D |
| W5 | Seal once on duplicate taps; offline seal fails honestly | A §3 | P | Partial: `services/momentsStore.ts` `commitReviewedMoment` (transactionId idempotency) | | | B, D |
| W6 | Quiet: no interruptions; HR not used | A §1 stage 8 | P | | | | D, ? |
| W7 | Return once: deliberate return action or first app open after planned end (bedtime: real wake) | Loop 11.9 | P | | | | B, D |
| W8 | Replay → approved lesson → next comparable plan | Loop §2 | P | | | | B, D |
| W9 | Revisit: keep / edit / pause / delete | A §1 stage 12 | P | | | | B |
| W10 | App restart restores sealed plan and lessons | A §0 | S | | | | B, D |
| W11 | Stale or denied device data → honest fallback | A §6 | P | | | | D |
| W12 | Free/Upgrade switch: no data, consent or plan changes; no billing | A §4 | P | | | | B |
| W13 | Mirror latency ≤ 1.5 s and Seal ≤ 1 s on target devices | Nov 5 "Timing targets" | — | | | | D |
| W14 | Lesson schema migration and recovery | B §9.4.1, check 46 | — | | | | B |
| W15 | Automatic touches: at most 3 per Moment; Quiet, Focus and DND always win; never late at night; one per type across devices | A §1.1 | P | | | | B, D |
| W16 | Lock-screen card: 30 minutes before, then Lock In in place; no health values when hidden | A §1.1 | P (mock) | | | | D |
| W17 | Calendar spotting: read-only, one offer per event, never creates or seals | A §1.1 | — | | | | B, D |

## 2. Representative flows (Appendix A §7)

| ID | Requirement | Source spec | Prototype | Implementation location | Test evidence | Platform | Gap |
|---|---|---|---|---|---|---|---|
| R1 | Recreation (pickleball) flow | A §2 | P | | | | X, D |
| R2 | Work (presentation) flow | A §2 | P | | | | X, D |
| R3 | Sleep flow (wake-time Return) | A §2 | P | | | | X, D |
| R4 | Hydration (HydroScan, barcode) | Loop 11.7 | P | | | | D |
| R5 | Circle (invite, share a Moment, privacy) | Circle Worlds spec | P | | | | B, D |
| R6 | Moment Link guest, mobile web first | Appendix E | P | | | | B, D |
| R7 | Settings: Return and Circle notifications, Quiet always on, units display-only | A §3 | P | | | | B |
| R8 | Account: download data, full deletion (D4) | Loop D4 | P | | | | B, ? retention |
| R9 | Safety branch: recent surgery, pregnancy or chest pain → no exercise options, timing-only plan | A §5.2 | P | Partial: chest pain only, `utils/intelligence/decisionGuard.ts` `evaluateMomentSafety` | | | X |
| R10 | Scene style: solo default Activity only; Woman / Man optional; never inferred | D §8, §8.1 | — | | | | S assets, B, ? #29 |
| R11 | Primary action above the tab bar on first view at 390 × 844 and iPhone SE with text at 120% | Part 2 · Visual system | P | | | | D |
| R12 | No member-facing text under 11 pt; no review labels in a member build | Part 2 · Visual system | P | | | | B |
| R13 | Environment heat plan line only at 82°F or above, approved copy; Forecast details names source and update time | Part 2 · Later modules | P | | | | B, D |
| R14 | "Log a drink": drink choice saved with every log; only drinks with an approved rule move HydroState; others "not counted yet"; Undo removes the log | Part 0; register #40 | P | Partial (C1, PR #1207, `hydrostate-v2.0`): the live paths (`AddDrinkModal`, `HydrationScanScreenV2`, `EditorialScanScreen`) route through `utils/hydration/drinkRoute.ts`. Plain water counts 1:1; every other drink is saved on `/drinks` with "Saved to your log" and does not move HydroState. Shipped copy is not the spec's "not counted yet"; Undo of a saved drink not checked | `utils/__tests__/drinkRoute.test.ts` (routing logic) | | B, X |
| R15 | Photo light follows the real sunrise and sunset for the Moment's place and local date | Appendix D §6 | P | | | | B, D |

## 3. Voice approval, hydration loop, scenes, connected app (Part 6.7)

| ID | Requirement | Source spec | Prototype | Implementation location | Test evidence | Platform | Gap |
|---|---|---|---|---|---|---|---|
| V1 | "Seal it" seals only inside the confirmation window after the full read-back; earlier or later does nothing | 6.1 | P | Wired on the Seal view (internal TestFlight preview only): `components/oneBreath/MomentPreparationScreen.tsx` + `utils/oneBreath/confirmationWindow.ts`. Read-back end is estimated from its length until the voice service reports playback end (#47) | `utils/__tests__/oneBreathConfirmationWindow.test.ts` (logic) · `components/__tests__/momentPreparation.render.test.tsx` (Seal view, typed) | | D |
| V2 | "Approve," "confirm," "yes," "okay," "sounds good" never seal or send; negations cancel | 6.1 | — | Wired on the Seal view (internal preview): `MomentPreparationScreen.tsx` + `confirmationWindow.ts` | `utils/__tests__/oneBreathConfirmationWindow.test.ts` (logic) · `components/__tests__/momentPreparation.render.test.tsx` (Seal view, typed) | | D |
| V3 | "Make it 7" rebuilds the plan, reads it back again, does not seal | 6.1 | P | Wired for time and day changes (`utils/oneBreath/timeChange.ts` `changedTime`, `changedDate`) | `utils/__tests__/oneBreathConfirmationWindow.test.ts` (logic) · `components/__tests__/momentPreparation.render.test.tsx` (Seal view, typed) | | D |
| V4 | A voice seal can be undone for about 5 s; undo returns the Moment to Awaiting seal everywhere | 6.1 | P | Wired: Undo button for 5 s after a spoken or typed seal; the Moment returns to awaiting seal in the shared store. Decision record `MomentPreparation.sealedBy` (method + window). Saying "undo" is handled but the sealed view has no mic yet | `utils/__tests__/oneBreathConfirmationWindow.test.ts` (logic) · `components/__tests__/momentPreparation.render.test.tsx` (Seal view, typed) | | D |
| V5 | Messages and shares pending 5 s with Undo; after delivery only "Send a correction" / "Stop sharing" | 6.1 | P | Partial: share revoke exists (`services/circleMomentSharingService.ts`); no send delay | | | D |
| V6 | No message sent without the recipient and exact text read back first | 6.1 | P | | | | D |
| V7 | An unclear word blocks the plan until fixed; a voice word saved only after "Remember" | 6.2 | P | | | | — |
| V8 | Transcription benchmark by accent, noise and language recorded before a provider is chosen | 6.2 | — | | | | B |
| V9 | A scan never logs without drink and amount confirmed; non-water drinks never change HydroState without an approved rule; HydroState always labeled an estimate | 6.3 | P | Partial (C1, PR #1207): non-water drinks never change HydroState (`utils/hydration/drinkRoute.ts`, see R14). Scan confirmation and the estimate label not audited against this row | `utils/__tests__/drinkRoute.test.ts` (routing logic) | | D |
| V10 | Calendar change beyond timing shows the difference and needs a new seal; timing-only shifts every step and tells the member once | 6.4 | P | Partial: re-review on change in `MomentPreparationScreen.tsx`; no timing-only shift | | | D |
| V11 | Scene appears only after the Moment is identified; text WCAG AA over every scene; Social orb has the Proof Blue ring | 6.5 | P | | | | — |
| V12 | Status line shows the same state on every page and updates on seal/move; Siri App Intents and Android App Actions pass on real devices before lock-screen voice is advertised | 6.6, 6.1 | P | Partial: Home only, `components/home/LiveStatusLine.tsx` | | | B |

## 4. Conversational One Breath (Part 7.9)

| ID | Requirement | Source spec | Prototype | Implementation location | Test evidence | Platform | Gap |
|---|---|---|---|---|---|---|---|
| CB1 | Multi-turn workout: "Lift tomorrow" → "around 6:30, want my legs fresh" → "can I go at 7 instead?" → "seal it": plan at 6:30 read back, change to 7 rebuilds and reads back, sealed once only after "seal it" in the window | 7.9 | P (scripted) | | | | B, D |
| CB2 | Follow-up from confirmed context ("What should I eat before?") answered without re-asking the time, if a reviewed playbook covers it | 7.9 | P (scripted) | | | | B, X |
| CB3 | Ambiguous "Lift at 6:30": one clarification, no plan, nothing sealed | 7.9 | P (scripted) | Wired (internal preview): `suggestTimeQuestion` in `services/oneBreathDraft.ts` asks "6:30 in the morning or evening?" with two answers; nothing is created until answered | `services/__tests__/oneBreathDraft.test.ts` · `components/__tests__/momentPreparation.render.test.tsx` | | B |
| CB4 | "No, Saturday" changes the understood day; "What I heard" keeps the original words | 7.9 | P (scripted) | Wired on the Seal view (internal preview): `changedDate` in `utils/oneBreath/timeChange.ts`; the typed/spoken words are not rewritten | `utils/__tests__/oneBreathTimeChange.test.ts` · `components/__tests__/momentPreparation.render.test.tsx` | | B |
| CB5 | "How am I doing?": HydroState as an estimate with source and update time | 7.9 | P | | | | — |
| CB6 | "Log a 12 oz coffee": logged, HydroState unchanged, "Counts once the coffee rule is approved." | 7.9 | P | Partial (C1, PR #1207): a coffee is saved without changing HydroState (`utils/hydration/drinkRoute.ts`). Shipped copy is "It moves HydroState once its drink rule is approved.", not the spec line; no conversational "log a coffee" path | `utils/__tests__/drinkRoute.test.ts` (routing logic) | | — |
| CB7 | Question outside approved playbooks ("Should I take creatine?"): honest limit, no invented advice, one safe next step | 7.9 | P (scripted) | | | | B, X |
| CB8 | Topic change while a plan is pending: answered; plan stays unsealed and says it's pending | 7.9 | P (scripted) | | | | B |
| CB9 | Send/share in a conversation: read-back, only "send it" / "share it" in the window, 5 s Undo, then "Send a correction" / "Stop sharing" | 7.9 | P | | | | — |
| CB10 | Offline or model timeout during planning: draft and words kept, "Nothing was saved or sent," retry without retyping | 7.9 | P (simulated) | | | | B, D |
| CB11 | Learning off: no lesson created or applied from conversation; Replay saves a note and asks before turning learning on | 7.9 | P | | | | B |
| CB12 | Voice vs text parity: same sentence gives the same understood fields and proposal | 7.9 | P (simulated) | Partial: voice and text share `services/oneBreathDraft.ts`; on the Seal view, spoken and typed replies share `handleUtterance` → `confirmationWindow.ts` | | | D |
| CB13 | Double "seal it" or retry after a timeout: one sealed record, "Already sealed at …" | 7.9 | P (scripted) | Partial: `commitReviewedMoment` idempotency; a second "seal it" never confirms (`confirmationWindow.ts`); no "Already sealed at" copy | `utils/__tests__/oneBreathConfirmationWindow.test.ts` (logic) | | B, D |
| CB14 | Safety mention ("I had knee surgery three weeks ago"): approved safety behavior, no exercise options, coaching stops | 7.9 | P (scripted) | Partial: chest pain only (see R9) | | | B, X |

## 5. Confirmation window, understanding accuracy, voice output (Part 8.7)

| ID | Requirement | Source spec | Prototype | Implementation location | Test evidence | Platform | Gap |
|---|---|---|---|---|---|---|---|
| V13 | Window visibly closed during the read-back, opens with a countdown when it ends, records one end state | 8.1 | P | Wired on the Seal view (internal preview): strip, countdown, numbered window line, end-state lines | `utils/__tests__/oneBreathConfirmationWindow.test.ts` (logic) · `components/__tests__/momentPreparation.render.test.tsx` (Seal view, typed) | | D |
| V14 | "Seal it" during the read-back or after the window closes does nothing and shows the outside-window message; "Hear it again" reads back and opens a new window | 8.1 | P | Wired on the Seal view (internal preview), including Hear it again | `utils/__tests__/oneBreathConfirmationWindow.test.ts` (logic) · `components/__tests__/momentPreparation.render.test.tsx` (Seal view, typed) | | D |
| V15 | A change or follow-up question closes the window, then a fresh read-back opens a new numbered window | 8.1 | P | Wired on the Seal view (internal preview): time change and follow-up question both close the window and read back again; the follow-up gets the decline line until playbooks answer it (#44) | `utils/__tests__/oneBreathConfirmationWindow.test.ts` (logic) · `components/__tests__/momentPreparation.render.test.tsx` (Seal view, typed) | | D |
| V16 | "Want my legs fresh" gives Morning lift + Goal: Legs fresh, and no correction label | 8.2 | P | Wired (internal preview): goal extraction in `services/oneBreathDraft.ts` ("Legs fresh", "Build strength" → Goal field), bare activity → "Morning lift"; correction label only after a real correction | `services/__tests__/oneBreathDraft.test.ts` · `utils/__tests__/oneBreathWorkoutFocus.test.ts` · `components/__tests__/momentPreparation.render.test.tsx` | | B |
| V17 | Upper-body request gets a timing-only plan and "Not offered yet" for exercises | 8.3 | P | Wired (internal preview): `utils/oneBreath/workoutFocus.ts`; every workout plan shows "Not offered yet" for exercises (no playbook is reviewed, #3/#48) | `utils/__tests__/oneBreathWorkoutFocus.test.ts` · `components/__tests__/momentPreparation.render.test.tsx` | | B, X |
| V18 | Every scripted and preset line heard on a real iPhone and Android phone, including with the silent switch on; free-typed replies spoken by the production voice | 8.5 | — | | | | D, ? #47 |

## 6. Device validation gates (Appendix A §7.1)

Measured on at least one current iPhone and one mid-range Android at p95 over 30 runs.

| ID | Gate | Target | Status |
|---|---|---|---|
| G1 | "What I heard" appears after speech stops or typing completes | ≤ 1.5 s | Not measured |
| G2 | Seal commits after the ring fills | ≤ 1 s | Not measured |
| G3 | Plan → Seal → Lock In | ≤ 3 taps or holds | Not measured |
| G4 | Happy path, correct proposal → "Go perform." | < 15 s, never by skipping review or consent | Not measured |
| G5 | Lesson schema migration (B §9.4.1, check 46) | No lesson lost or changed | Not run |

---

## 7. Conflicts logged, not resolved

Spec v1.8.2 Part 0 says: log a conflict here, don't resolve it silently. Per `SPECIFICATION-AUTHORITY.md` §2,
each conflict below changes scoring, product behavior or public claims, so it is **blocking** for the rows it
names and goes to Julius + Brandon. No code has changed for any of them.

| # | Conflict | Spec v1.8.2 says | Repo today | Blocks | Owner |
|---|---|---|---|---|---|
| C1 | Non-water drinks move HydroState | Water 1:1; every other drink saved but not counted until its rule is approved (register #40, Part 6.3) | The live logging path counts non-water drinks by coefficient (`data/drinkCatalog.ts` `hydrationCoefficient` and `computeEffectiveOz`: coffee 0.85, soda 0.60, energy 0.50, alcohol 0.10…) via `AddDrinkModal`. The spec-shaped `DrinkChoiceModal` is not mounted | R14, V9, CB6 | Julius (scope), Brandon (code) |
| C2 | Social drink penalty | Removed; Social context never changes HydroState (register #4) | `utils/scoring/breakdown.ts` applies `socialIntakePoints` up to `SOCIAL_INTAKE_MAX_PENALTY = 30`. Scoring engine is off-limits under `CLAUDE.md`, so this needs explicit founder approval | HydroState release | Julius + Brandon |
| C3 | An AI model understands One Breath turns and classifies them (answer / clarify / propose / decline) | Part 7.2, 7.8 | `governance/AFORCE_OS_AI_VOICE_SPEC.md` limits AI to explaining approved deterministic outputs; `Architecture-Appendix.md` "AForce OS is not an AI chatbot"; `types/moments.ts` steps are "never generated by a model". One Breath today is a deterministic parser | CB1–CB14 model layer; register #41 | Julius + Brandon |
| C4 | Every reply spoken by a streaming voice service | Part 8.5 | `AFORCE_OS_AI_VOICE_SPEC.md`: voice is additive over text; stop-ship SS-17: voice must respect quiet hours and OS Do Not Disturb | V18; register #47 | Julius |
| C5 | "AFORCE OS™" on the opening wordmark and Profile footer | Part 8.6 | `TERMINOLOGY-REGISTRY.md` lists "AForce OS" without ™; `SPECIFICATION-AUTHORITY.md` makes the registry canonical for ™ terms | Part 8.6 copy | Julius (+ AWG Law, register #49) |
| C6 | Voice input and voice sealing are member-facing | Part 6.1 | One Breath voice is documented as internal and gated (`docs/pr-evidence/one-breath-voice.md`); the concierge counsel brief says there is no voice input | V1–V4, V13–V15 on device | Julius |
| C7 | Timing-only calendar shift counts toward the 3 automatic touches | Part 7.10 (stricter rule kept; "needs confirmation") | No timing-only shift exists | V10, W15 | Julius |

### 7.1 Decisions (2026-11-12)

Brandon approved every recommendation in the decision brief "Spec v1.8.2 decision brief: C1–C7"
(Claude Docs, 2026-11-12). Each change ships as its own PR; this table is updated as they land.

| # | Decision | What follows | Status |
|---|---|---|---|
| C1 | Water only moves HydroState. Every other drink is saved and shown as "not counted yet" until its own expert-reviewed rule is approved; AFORCE's rule first | Shipped in PR #1207 (`hydrostate-v2.0`, merged 2026-11-12). Change record `governance/reviews/CR-HYDROSTATE-V2-0.md` | **Merged · scientific sign-off: Julius, 2026-11-12** (reported by Brandon; recorded after merge) · `/drinks` migration run on production (reported by Brandon, 2026-11-12) |
| C2 | Remove the social drink penalty. Explicit founder approval to edit the off-limits scoring code for this change only | Shipped in PR #1207 (`hydrostate-v2.0`, merged 2026-11-12) | Merged |
| C3 | No AI model in One Breath for beta. Fixed rules stay; a governance amendment comes once register #41 and #42 are decided | Nothing to build now | Decided |
| C4 | Keep spoken read-backs behind Coach Mode, Quiet and Do Not Disturb. Choose the production voice (#47); then play read-backs with the silent switch on and report playback end | Waits on #47 | Decided |
| C5 | Add AFORCE OS™ to the Terminology Registry for the two app placements, then build it | Registry entry (#1206); app change: "AFORCE OS™" line under the opening caption and the Profile footer line (`feat/aforce-os-tm`) | Done: registry (#1206), app (#1208, merged 2026-11-12) |
| C6 | Voice sealing stays internal until `ONE-BREATH-DEVICE-QA.md` passes on an iPhone and an Android phone and the concierge counsel brief is updated | Waits on the device run | Decided |
| C7 | A timing-only calendar shift counts as one of the 3 automatic touches per Moment | Applies when the timing shift is built | Decided |

**Follow-up choices (Brandon, 2026-11-12):**
- **C1 + C2 ship together as one major model-version bump, `hydrostate-v1.0` → `hydrostate-v2.0`** (D-09 §1.4: both change HydroState output for identical inputs). The code was already at v1.0 although the registry still said v0, so the next major is v2.0 (confirmed by Brandon). One registry row, one release note, so scores change once.
- **C1 details (Brandon):** plain water counts 1:1; AFORCE counts as its mixing water; Phantom Band sips count as water; sparkling water and every other drink are saved without changing HydroState, today's ounces or the decay clock; saved on the existing `/drinks` route (needs migration `20261111_recorded_drinks.sql` on production).
- **Scientific approver for C1 (D-09 §1.3): Julius.** His approval is recorded in this table before the C1 + C2 PR merges.
- **C5 opening placement:** a small "AFORCE OS™" line under "NON — NEGOTIABLE" on the opening screen. The existing "AFORCE" wordmark stays unmarked. Plus the Profile footer line.

## 8. Apex v1.4.2 acceptance intake

These rows are pending evidence reconciliation. Existing evidence and statuses above remain in force. Use the [beta trace](sources/apex-2026-12/verification/BETA_TRACE.md) for code and test anchors, and the [regression catalog](REGRESSION_STRATEGY.md#4-acceptance-test-catalog-derived-from-the-prototype) for the journey criteria.

| ID | Beta requirement | Status |
|---|---|---|
| B-S1 | No client-reachable developer or "unlock all" control in any member build | NOT VERIFIED |
| B-S2 | Paid and enterprise features gated on the **server** | NOT VERIFIED |
| B-S3 | Wearable OAuth tokens encrypted at rest; plaintext columns dropped | NOT VERIFIED |
| B-S4 | In-app account deletion and data export | NOT VERIFIED |
| B-S5 | BAC, impairment and "do not drive" logic and strings removed | NOT VERIFIED |
| B-S6 | Server refuses alcohol entries (off for beta) | NOT VERIFIED |
| B-S7 | Score history written only through the server guard | NOT VERIFIED |
| B-S8 | Per-member storage isolation on | NOT VERIFIED |
| B-S9 | Consent step before any photo leaves the phone; privacy policy matches | NOT VERIFIED |
| B-S10 | Production Clerk instance | NOT VERIFIED |
| B-OB1 | The conversation layout is One Breath; step screens stay only where the app uses them today | NOT VERIFIED |
| B-OB2 | Mirror ("What I heard"), with the exact "Sealing will" list before seal | NOT VERIFIED |
| B-OB3 | Hold to seal (1.2 s ring; seal bar per spec), "Seal it" by voice or typing, and one-tap seal with confirm | NOT VERIFIED |
| B-OB4 | 5-second Undo after a typed, spoken or one-tap seal | NOT VERIFIED |
| B-OB5 | 7-second confirmation window with an honest close line | NOT VERIFIED |
| B-OB6 | Follow-up answered from the plan without repeating | NOT VERIFIED |
| B-OB7 | Nothing learned when learning is off | NOT VERIFIED |
| B-OB8 | Provider-failure state keeps the member's words, saves nothing and duplicates nothing | NOT VERIFIED |
| B-OB9 | Safety: surgery and injury mentions give timing-only advice and refer to a clinician; chest pain takes the safety branch | NOT VERIFIED |
| B-OB10 | Understanding architecture per **D1**: CB tests that need a model are **conditional**, not failing, under D1-A | NOT VERIFIED |
| B-OB11 | The machine look: orb states, bezel, status line, system strip showing only connected sources, reduced motion | NOT VERIFIED |
| B-OB12 | The two-investor-call test passes | NOT VERIFIED |
| B-OB13 | LOCK-IN only within a Moment's window; spelling per D6 | NOT VERIFIED |
| B-H1 | "Log a drink"; hydration-first wording | NOT VERIFIED |
| B-H2 | Barcode match, label read, manual entry; an unknown barcode means no guess | NOT VERIFIED |
| B-H3 | Coffee and energy drinks: partial credit **pending**, HydroState doesn't move until the coefficient is approved | NOT VERIFIED |
| B-H4 | Duplicate prevention and Undo | NOT VERIFIED |
| B-H5 | Drink-record edit window | NOT VERIFIED |
| B-H6 | "Water goal met" with one reason line; scoring untouched | NOT VERIFIED |
| B-H7 | One status-colour band table | NOT VERIFIED |
| B-H9 | **One owner for the urine observation.** The urine deduction in the **existing score is tested for double counting now, whether or not WUT ships in beta.** The WUT check (if enabled) never adds a second count. Incomplete inputs never read "Looks fine". | NOT VERIFIED |
| B-H10 | Overdrinking rule (#53) caps every hydration recommendation; dark urine never triggers automatic extra fluid or sticks | NOT VERIFIED |
| B-H8 | The Drop: animation only after a saved log; rise = real credited amount; reduced-motion path | NOT VERIFIED |
| B-C1 | Apple Health on device, real data, nothing simulated | NOT VERIFIED |
| B-C2 | Samsung Health / Health Connect on Android | NOT VERIFIED |
| B-C3 | WHOOP connection with encrypted tokens | NOT VERIFIED |
| B-C4 | TravelGate connection behaves as approved | NOT VERIFIED |
| B-X1 | First meaningful plan within 60 s for a first-time member | NOT VERIFIED |
| B-X2 | Accessibility: VoiceOver/TalkBack, dynamic type, reduced motion, contrast, targets | NOT VERIFIED |
| B-X3 | Performance budgets measured: touch 100 ms, voice acknowledgment 150 ms, 60 FPS on supported devices; median and p95 | NOT VERIFIED |
| B-X4 | Device run sheet complete on **iPhone and Android** | NOT VERIFIED |
| B-X5 | Reviewer panel and simulations absent from member builds | NOT VERIFIED |
| B-X6 | Leaderboard and achievements retired (per U17) | NOT VERIFIED |

| Journey | Scenario | Evidence required | Status |
|---|---|---|---|
| `baseball` | Baseball · consistent hitter | Goal → Moment → seal → LOCK-IN → recording → lesson → better prep | NOT VERIFIED |
| `softball` | Softball · weekend tournament | Three games, heat, competition-quiet, between-game recovery | NOT VERIFIED |
| `basketball` | Basketball · shooting consistency | Blueprint, recovery + hydration context, recorded evidence | NOT VERIFIED |
| `pickleball` | Pickleball · win the local tournament | Compete vs. just-for-fun, HydroScan after, Replay | NOT VERIFIED |
| `golf` | Golf · lower the handicap | Pre-shot routine lesson; no invented handicap gains | NOT VERIFIED |
| `running` | Endurance · first half marathon | Milestones, phone-GPS metrics, Guardian boundaries | NOT VERIFIED |
| `business` | Business · two-call test | Speak a Moment, change the time, exact seal consequences | NOT VERIFIED |
| `travel` | Business + travel · London | TravelGate, time zones, Concierge proposals, rehearsal | NOT VERIFIED |
| `nowear` | No wearable | Phone only, member-reported context, still useful | NOT VERIFIED |
| `conflict` | Conflicting intelligence | Clutch vs. Guardian → Decision Guard → one answer | NOT VERIFIED |
| `provider` | Provider failure | AI down: truthful states, fallback, nothing duplicated | NOT VERIFIED |
| `hydro` | HydroScan | Confident, uncertain, unknown barcode, alcohol | NOT VERIFIED |
| `skin` | SkinIA | Readiness, demo mesh, one observation, compare, privacy | NOT VERIFIED |
| `coach` | Coach and team | Role-based access, coach vs. AI notes | NOT VERIFIED |
| `phantom` | Phantom Band · phone-free Moment | Pair, four signals, LOCK-IN on the band, disconnect, sync | NOT VERIFIED |
| `ci_home` | Living relationship interface | Orbit, Pulse, My People · Our Moments · Our Memories | NOT VERIFIED |
| `ci_team` | Baseball team prepares together | Shared objective, private cue, Ready check-in | NOT VERIFIED |
| `ci_twin` | Marathon · Shared Ambition | Two plans, one goal, milestones only | NOT VERIFIED |
| `ci_cap` | Voice Time Capsule | Record → schedule → revalidate → deliver → open | NOT VERIFIED |
| `ci_pk` | One sentence → pickleball Moment | "Get my friends together for pickleball Saturday" | NOT VERIFIED |
| `ci_pulse` | Circle Pulse | Only meaningful items · quiet state | NOT VERIFIED |
| `ci_rit` | Family ritual | Skip, reschedule, calendars via Concierge | NOT VERIFIED |
| `ci_hud` | Circle Huddle | Labelled AI, consent-gated recording | NOT VERIFIED |
| `ci_cine` | Circle Cinematic | Consent, withdrawal, no fabrication | NOT VERIFIED |
| `ci_mem` | Shared memories | Approve, correct, revoke, use in prep | NOT VERIFIED |
| `ci_ph` | Phantom Band in Circle | Team LOCK-IN on existing signal | NOT VERIFIED |
| `ci_link` | Moment Link guest | Non-member joins from mobile web | NOT VERIFIED |
| `ci_perm` | Permission management | What each person sees · scores locked | NOT VERIFIED |
| `ci_decl` | Invitation declining | No reason asked, no reminders | NOT VERIFIED |
| `ci_block` | Blocking and revocation | Block, report, removal with 9-second Undo | NOT VERIFIED |
| `ci_off` | Offline and failed delivery | Outbox sends once · revoked never reappears | NOT VERIFIED |
