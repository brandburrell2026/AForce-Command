# AFORCE OS · Founder decision register

**Date:** 2026-11-18 · **Code:** `main@73d61914` · **Governing spec:** Complete App Spec v1.8.2
**Source:** §6 of `docs/AFORCE-OS-v1.8.2-Revised-Audit-and-Plan-2026-11-18.md`.
**Status:** every row is **OPEN**. Nothing here is decided, and no code has changed for any row.
App paths are relative to `artifacts/aforce-os`.

**How to approve.** Reply with the row number and the option letter (for example "D5: A"). The decision,
who made it and the date are then written into the *Recorded* column before any code changes. For rows
marked *Julius*, his approval must be the one recorded.

---

## Part A · The 17 decisions

### D1 · Conversational model in One Breath (C3, register #41, #42) — Julius + Brandon
- **Recommended: A. Keep the model off for beta.** Fixed rules continue; build only the CB rows that need no model.
- **B.** Authorise a model for understanding only (propose, never seal), behind an internal flag, after provider, retention and no-training terms are set.
- **C.** Authorise it for members.
- **Implications.** A: 8 of 14 CB tests stay unbuilt. B/C: member words leave the device; needs a governance amendment (`governance/AFORCE_OS_AI_VOICE_SPEC.md`, `Architecture-Appendix.md`), a privacy-policy change and counsel review.
- **Affected.** `services/oneBreathDraft.ts`, `components/oneBreath/MomentPreparationScreen.tsx`, new api-server route, `legal/privacy-policy.md`, Proof Tracker CB1–CB14.
- **Exact approval needed.** "C3 stays" **or** a written amendment naming provider, hosting, log retention, no-training guarantee and which builds may use it.

### D2 · Production voice (register #47, C4) — Julius (voice), Brandon (provider)
- **Recommended: A.** Choose the provider and voice now, build it internal-only, still behind Coach Mode, Quiet and Do Not Disturb.
- **B.** Defer; read-back end stays estimated.
- **Implications.** A unblocks V18 and a true confirmation-window start. B leaves V1, V13–V15 dependent on a timing estimate.
- **Affected.** `services/textToSpeech.ts`, `services/coachMode.ts`, `utils/oneBreath/confirmationWindow.ts`, api-server voice route, stop-ship SS-17.
- **Exact approval needed.** Provider, the named voice, latency target, and confirmation that C4's limits stay.

### D3 · Expert-reviewed content (register #44, #48; CB14, R9) — Julius + reviewers
- **Recommended: A.** Keep "decline" and "Not offered yet" until reviewed wording exists; commission the safety wording first (surgery, pregnancy).
- **B.** Commission all three together.
- **Implications.** Without it, follow-up food questions are declined, no exercise options appear, and only chest pain has a safety branch.
- **Affected.** `utils/oneBreath/workoutFocus.ts`, `services/oneBreathDraft.ts`, `governance/CLAIMS-REGISTER.md`.
- **Exact approval needed.** Reviewer name, the approved text, and its version, recorded before it ships.

### D4 · Session timeout and clarification thresholds (register #43, #45) — Julius, Brandon
- **Recommended: A.** Adopt the spec defaults: 10-minute session, draft kept across restart, clarify on any missing day, time, place or person.
- **B.** Different values.
- **Affected.** `services/oneBreathDraft.ts`, One Breath store.
- **Exact approval needed.** The numbers.

### D5 · ™ placement on the opening screen (K4) — Julius
- **Recommended: A.** Keep the C5 placement: "AFORCE OS™" line under "NON — NEGOTIABLE", "AFORCE" wordmark unmarked.
- **B.** Move ™ onto the wordmark directly under the N–И mark, as Part 8.6.2 words it.
- **Implications.** A is already built and tested. B changes the opening sequence layout and its render test.
- **Affected.** `components/opening/OpeningSequence.tsx`, its render test, `TERMINOLOGY-REGISTRY.md`.
- **Exact approval needed.** "Keep C5" or "Move to wordmark".

### D6 · "Lock In" or "LOCK-IN" (K5) — Julius + Brandon
- **Recommended: A.** One spelling everywhere; "LOCK-IN" matches the live site, the manifesto video and Brandon's 2026-11-11 choice.
- **B.** "Lock In", as the spec and prototype write it.
- **Implications.** Either way one of the two sources is amended. Copy only.
- **Affected.** `locales/*.json`, One Breath screens, `TERMINOLOGY-REGISTRY.md`, the site (separate repo).
- **Exact approval needed.** The spelling, and whether it is always red.

### D7 · Status colours (K6, stop-ship SS-11) — Julius + Brandon
- **Recommended: A.** Approve an audit-first change: list every surface that reads `statusColor.ts`, agree one band table, then change it in one reviewed pull request.
- **B.** Leave `statusColor.ts` and bypass it on the redesigned screens.
- **C.** No change.
- **Implications.** A touches a protected file and fixes SS-11 (Home and Performance Signal disagree at 85–89). B creates a second source of truth. C leaves red and amber scores, against the spec.
- **Affected.** `theme/statusColor.ts` (protected), `components/hydration/signalV3Presentation.ts`, `components/journal/JournalDayCard.tsx`, `config/hydroStateModel.ts`.
- **Exact approval needed.** Explicit written approval to edit `statusColor.ts`, naming the band table. **No work starts without it.**

### D8 · Licensed photography (register #20) — Julius
- **Recommended: A.** Name an owner and a source now; ship no World photos to members until licensed.
- **B.** Launch without World photography.
- **Implications.** AI samples are cleared for TestFlight and investor demos only. 12 Travel city photos are editorial-only and also need replacing.
- **Affected.** World asset set (not in the repo), Travel photo picker data.
- **Exact approval needed.** Owner, source, and the licence record location.

### D9 · Trademark status (register #49) — Julius + AWG Law
- **Recommended: A.** ™ only until a US registration issues for software classes.
- **Affected.** `TERMINOLOGY-REGISTRY.md`.
- **Exact approval needed.** Counsel's confirmation of status.

### D10 · Approved N–И vector — Julius
- **Recommended: A.** Supply the approved vector; `AFMark` then renders it and every call site follows.
- **B.** Approve the current typed Inter 300 mark as the production mark.
- **Affected.** `components/ui/AFMark.tsx` and its test.
- **Exact approval needed.** The file, or "typed mark approved".

### D11 · Update the project `CLAUDE.md` brand section (K7) — Brandon
- **Recommended: A.** Replace `#C1281B`, `#0D0D0D` and Archivo Black with `#E51E2A`, `#090A0A` and Inter, matching the spec and the code.
- **B.** Leave it; the conflict stays.
- **Affected.** `CLAUDE.md` only.
- **Exact approval needed.** "Update the brand section."

### D12 · Three behaviour conflicts (K8, K9, K10) — Brandon (K10 also Julius)
- **K8 leaderboard and achievements. Recommended: A.** Keep both (2026-08-27 ruling) but remove rank and trophy styling. **B.** Retire both. Files: `app/leaderboard.tsx`, `app/achievements.tsx`.
- **K9 tab haptic. Recommended: A.** Keep it off (earlier founder rule). **B.** Add the light tick. File: `app/(tabs)/_layout.tsx`.
- **K10 first Home number. Recommended: A.** Show "Collecting" until enough is logged; a new member never sees "Depleted". This is behaviour and scoring copy, so it needs Julius. **B.** No change. Files: `components/editorial/home/EditorialHomeScreen.tsx`, `utils/scoring/copy.ts` (line 593).
- **Exact approval needed.** One letter per item; K10 needs the threshold.

### D13 · Destructive buttons — Brandon
- **Recommended: A.** Outlined, warm-white text, with a confirmation step; red is not used for delete or sign out.
- **B.** Red fill, as "real urgency".
- **Affected.** `components/profile/profileKit.tsx`, account-deletion and sign-out controls.
- **Exact approval needed.** The letter.

### D14 · Website ™ — Brandon
- **Finding.** `joinaforce.com/aforce-os` has no ™ and no trademark footer line (audited read-only 2026-11-18).
- **Recommended: A.** Authorise the three changes in Part 8.6.3 in the site repo, as one pull request.
- **Affected.** `aforce-site` repo (separate). Deploy uses the Deploy Hook.
- **Exact approval needed.** "Authorise the site ™ change", and who deploys.

### D15 · Nov 6 prototype zip — Brandon
- **Finding.** The spec page says to delete it from the repo. **No zip file is tracked in this repo**, so there is nothing to delete here.
- **Recommended: A.** Close as not applicable. **B.** Name another location to check.
- **Exact approval needed.** "Close" or a path.

### D16 · Missing sources — Brandon
- **Recommended: A.** Add Social v0.4.1 and HydroScan v2 to `docs/` so they can be built against.
- **Implications.** Without them, Circles/Social (build-order step 6) and the HydroScan flow cannot be specified.
- **Exact approval needed.** The files.

### D17 · Drink record edit window and trainer visibility (RA-N7) — Brandon + Julius
- **Recommended: A.** A member may edit or delete their own drink record for 24 hours; later changes are kept as a correction with the original retained; a trainer sees the current value and that it was amended.
- **B.** No time limit. **C.** Delete only, no edit.
- **Implications.** Changes stored member data and HydroState history, so it needs the scientific approver. Blocks the log-result Undo in the redesign.
- **Affected.** `api-server/src/routes/aforce/intake.ts`, `lib/db` schema (new migration), `services/realApi.ts`, Hydration screens.
- **Exact approval needed.** The window, the correction rule, and trainer visibility.

| Row | Recorded decision | By | Date |
|---|---|---|---|
| D1–D17 | — | — | — |

---

## Part B · Issues that should come before visual polish

From the stop-ship register (§5 re-audit and later rows). **None of these is fixed by the redesign.** Severity is the register's own.

| Rank | ID | Issue | Why it outranks polish | Blocked on |
|---|---|---|---|---|
| 1 | SS-03 (S1) | Wearable provider tokens are stored in plaintext whether or not an encryption key is set | A database leak exposes members' WHOOP, Oura, Garmin and Strava access | Julius's K-3 sign-off, then a migration on production |
| 2 | SS-04 (S1) | No full account deletion. The endpoint exists and is switched off | Store rules and privacy law require it before outside testers | Stage 3 (sign-in account and subscription), Julius, counsel review of 14 rows |
| 3 | SS-15 (S2) | The server saves the score the phone sends; score protection is off by default | A modified client can write any score into stored history | Founder go-ahead for the Phase-3B pre-flight; deployed setting not checked |
| 4 | RA-N2 | Per-member storage isolation is switched off, so two members on one phone share some stored settings and the analytics outbox | One member's data can be attributed to another | Decision to turn the flag on, plus a device test |
| 5 | SS-10 (S2), RA-N3 | Smart Capture sends a photo to the server with no consent step, and the privacy policy says the photo library is not accessed | The app does something its policy denies | Counsel wording; a consent step |
| 6 | RA-N7 | A member cannot edit or delete a drink record | Wrong entries stay in HydroState history | D17 |
| 7 | SS-26 (S1) | The server still accepts an alcohol entry from any signed-in member; no age or region check | Contained in store builds only at the screen level | Founder policy |
| 8 | SS-02 (S1) | Paid features are gated on the phone only, except one route | A modified client can reach paid or trainer-adjacent features | Founder ruling on plan gating |
| 9 | SS-08 (S2) | No block or report in Circles | Must exist before Circle membership or sharing is switched on | Build before step 6 |
| 10 | Beta checklist | Sign-in still runs on the development Clerk instance | Outside testers cannot be onboarded safely | Brandon (account setup) |
| 11 | SS-11 (S2) | Three different score-band tables are live | The same score reads differently on two screens | D7 |

**Recommendation.** Rows 1–3 and 10 gate outside testers and should be scheduled ahead of further visual steps as soon as their approvals arrive. Until then the visual steps that need no decision can continue in parallel, because they touch different files.

**Not checked in this pass:** production environment values, the production database, and behaviour on a device.

## Part C · Apex v1.4.2 decision intake, 2026-12-10

The rows below preserve the package's decision IDs and recommendations for reconciliation. Existing rulings remain authoritative. See [Part D](#part-d--v142-locked-decisions-reconciliation) for the locked-decision reconciliation. Record a new ruling here only with the applicable founder confirmation.

Source: [Founder decision handoff](sources/apex-2026-12/governance/FOUNDER_DECISIONS.md) and [proposed decision log](sources/apex-2026-12/governance/DECISION_LOG.md).

| ID | Decision or source request | Why it matters | Blocks |
|---|---|---|---|
| U1 | **Supply the 54-section Circle Infinity directive.** | It is named as the primary Circle spec but has not been provided. | Circle reconciliation (Phase 7). Does not block the beta. |
| U2 | **Supply or retire the "33-section Architecture Reconciliation Protocol".** | It is named in the package but not provided. Its role may already be covered by Master Directive M8–M10. | Phase 0 completeness |
| U3 | ~~Which Constitution governs~~ **Resolved by S14:** the repository's AForce OS Constitution v1.0 (15 principles, locked 3 July 2026) governs. The 20-point "Intelligence Upgrade constitution" is a spec-level principle set, not authority level 2, unless the founders amend the Constitution through its change control. | — | — |
| U4 | **Is Social in the January beta?** You asked Brandon to build Social now. The resolution keeps advanced Social behind flags unless it's in the locked scope. Is *basic* Social in the beta? | It decides whether S1–S10 are beta release tests. | Beta gate |
| U5 | **Undo windows.** The prototype uses 5 s Undo for Social messages and sends (S1, S2, CB9) and 9 s Undo for Circle removal and blocking. Confirm both, or pick one. | It needs to be a deterministic contract value. | Social and Circle contracts |
| U6 | **Notification budget:** max 2 unsolicited coaching notifications per day (proposed). Approve or change. | Deterministic policy | Notifications |
| U7 | **AI cost ceilings:** $0.75 (Core) and $3.00 (Performance) per active member per month (proposed). Approve as planning budgets or change. | Level-2 approval gates use them. | Provider and model choices |
| U8 | **North-star metric:** meaningfully completed Moments with a Replay per active member per week (proposed). | Analytics design | Post-beta |
| U9 | **The two-investor-call test.** Supply its written definition. | It is a beta release gate item. | Beta gate |
| U10 | *(Superseded by U31 in v1.3.9: kept for history.)* **Paid services.** Approve or decline the candidates with real cost: Remotion company license (required above 3 people), Braintrust Pro, Twelve Labs usage, self-hosted Temporal infrastructure, LiveKit/Deepgram usage, and Grok/Gemini API usage. | Level 3 (unapproved paid services) | Those integrations only |
| U11 | **OS Performance bundle terms.** Is the paid tier included with the monthly drink subscription only, or also sold standalone at $14.99/$149? | Entitlements contract | Membership build |
| U12 | **Exact HydroScan coefficients** (coffee, electrolyte drinks, energy drinks, smoothies). Needs Brandon's formula table plus expert review. | Hydration calculations must be deterministic. | HydroScan crediting |
| U13 | **Peptides and HydroScan:** connect GLP-1 and other peptides (e.g. BPC-157), or not? | Open since 25 Nov. Clinical and regulatory exposure. | Parking Lot until decided |
| U14 | **“GrokBot.”** Identify the exact product meant, or drop it. | Can't verify an unidentified technology. | Research tooling only |
| U15 | **Repository ruling D1: conversational model and cloud voice in One Breath.** Brandon has put it to you. A = off for beta, rule-based, and 8 of the 14 CB tests stay unbuilt. B = internal-only model for understanding, after a written amendment and counsel review. C = members. **This single ruling decides how "intelligent" One Breath feels at beta.** | Member words and audio leaving the phone; privacy policy | One Breath beta scope, CB tests |
| U16 | **Repository ruling D6: LOCK-IN spelling.** Your stated rule is LOCK-IN, always with the dash and always red. The repo spec writes "Lock In". Record your rule in the register. | Copy everywhere | Locales, site |
| U17 | **Repository ruling D12/K8: leaderboard and achievements screens are still in the app.** The repo recommends keeping them without rank styling. That conflicts with your 5 Nov decision (no leaderboards or badges) and register row 32 (retired via D2). Recommended: B, retire both. | Locked learning governance | `app/leaderboard.tsx`, `app/achievements.tsx` |
| U18 | **Remaining repository rulings:**<br>• D2: production voice.<br>• D3: expert-reviewed safety wording.<br>• D4: session and clarification thresholds.<br>• D5: ™ placement.<br>• D7: one status-colour table (fixes SS-11).<br>• D8: **licensed photography.** AI samples are cleared for TestFlight and demos only; this also affects the prototype and the investor and social films.<br>• D9: trademark status.<br>• D10: approved N–И vector.<br>• D14: site ™.<br>• D17: drink-record edit window.<br>• The 21 Nov water-goal, card and alcohol questions. | All are in the repo's decision briefs | See the repo register |
| U19 | **"Founding 200" (repo Constitution) or "Founding 250" (fundraising materials)?** | Consistency in the Constitution's Three Question Rule and in marketing | Copy only |
| U20 | **"Meridian luxury tier"** is in the repo Phase Roadmap (Phase 3). Is it approved, given "no competing membership structures"? | Membership contract | Phase 3 only |
| U21 | *(ChatGPT recommends YES as a phased 2027 initiative, subject to validation, a dermatologist, regulatory review and approved costs. Claude agrees with that framing. Founders to decide.)* **SkinIA v2 go/no-go** (M29): blemish and visible-concern recognition, a dermatologist-reviewed guidance base, member-reported lifestyle context (including smoking). It needs a dermatologist, licensed datasets, a skin-tone fairness study and a regulatory read: real money and months. It is a **2027 Phase 6** decision, not a beta one. | Brand scope (skincare), cost, regulatory exposure | Phase 6 SkinIA only |
| U22 | *(ChatGPT and Claude recommend YES for the manual check, **only if** clinical thresholds, no double counting, unusual-colour escalation and the overdrinking rule are verified; otherwise it ships disabled.)* **WUT in beta or later?** It's specified (§2.7, P2-4) but "Not offered". If yes, B-H9 (no urine double count) and clinical threshold review come first. | Scoring integrity | WUT only |
| U23 | *(Claude recommends YES; it is built in the prototype.)* **One Breath text mode:** when the keyboard opens, the orb shrinks to a 64 px live status so the conversation and plan take the screen, and returns when the keyboard closes. Also confirm: the small red "live microphone" dots in the operator's confirmation-window rows stay red, or turn bone. This changes the design of record, so it needs both founders (Brandon spec: "Don't reinterpret or redesign it"). | Design of record | One Breath text mode only; beta ships the current layout until signed |
| U24 | *(Claude recommends NOT for beta; revisit after beta usage data.)* **Hands-free "ChatGPT-style" conversation** (open microphone, automatic turn-taking, the orb listens without a hold). Brandon's spec makes press-and-hold release one and allows hands-free later "if testing shows members want it". It needs microphone-privacy review, Quiet rules, battery and cost data, and D1. | Privacy, Quiet, D1 | Hands-free mode only |
| U25 | *(Claude recommends YES.)* **Ratify AI-first approval (M52B).** The AI Evidence Board (Claude Code + Codex + a third model, published consensus or high-certainty evidence only, verified citations, contradiction search, tests) approves evidence-backed guidance, playbooks, translations and quality. Humans sign only the Tier B list: marketing claims, medical-device-boundary features, genuinely novel guidance, legal/privacy, score changes (one founder tap), business decisions. | Approval authority | Everything evidence-dependent |
| U26 | *(Claude recommends: AI-approve all interface and coaching text; one fluent human pass per language per release, only for consent, privacy and safety strings.)* **Language approval.** Brandon's spec requires a fluent human reviewer for Spanish. This narrows that to the strings where a mistranslation creates legal or safety risk. | Spanish and every later language | Language releases |
| U27 | *(Claude recommends: English-only for beta with the suppression gate switched on; Spanish next, through U26.)* **Locale ruling W2-N2** (spec): validate, suppress or ship English-only. Today untranslated keys silently fall back to English. | Every non-English member | Beta locales |
| U28 | *(Claude recommends YES: the AI can verify the logic; founders tap once because members' numbers change.)* **Hydration day resets at the member's local midnight, not UTC** (RA N13; the "262 of 96 oz" bug). | HydroState inputs | HydroState only |
| U29 | *(Claude recommends: get the per-SKU panels from operations this week.)* **Lower-sodium positioning.** If a SKU is ≤140 mg sodium per serving it may qualify for "low sodium"; if it also has ≥350 mg potassium (and meets the fat limits) it may qualify for the FDA potassium health claim on blood pressure and stroke. Decide whether to pursue it (formulation, then counsel). | Brand, claims, formulation | Marketing claims only; the OS works either way |
| U30 | *(Claude recommends ratifying the proposed dispositions, subject to the Phase 0 repo check.)* **Buried capabilities** in `governance/HISTORICAL_CAPABILITIES.md`: Intelligence Core four, Outcome Truth Model, capability states, Rule of One onboarding, Territory (remove), deferred items. | Scope continuity | Phase 0 classification |
| U31 | *(Claude recommends YES. Founders pick the number; Claude Code proposes one from the Phase 0 activation plan.)* **One monthly AI and tooling budget plus a vendor policy** (M13). Inside it, Claude Code activates and pays for eligible tools without asking each time; outside it, one batched request. Replaces per-service approval (U10). | Spend, data security | All engineering tooling |
| U32 | *(Claude recommends YES, with the five conditions.)* **Build-ahead lane** (ROADMAP): already-specified work may be built before its phase, flag-off in the beta build, once beta-critical items are green. Building is not shipping; Tier B and U-decisions still gate member release. Refines the July document lock for specified work only; new architecture still waits. | Beta protection vs speed | Everything not beta-critical |

## Part D · v1.4.2 locked decisions reconciliation

Source: [Julius’s v1.4.2 locked-decision list](sources/apex-2026-12/governance/FOUNDER_DECISIONS.md#part-1--locked-decisions). This register is authoritative for the installed repository. The entries below distinguish compatible additions, decisions already covered, and matters that need founder confirmation. Existing rulings and release gates apply while a conflict is open. The [original decision log](sources/apex-2026-12/governance/DECISION_LOG.md) is retained as source evidence.

### Compatible additions

| Package IDs | Recorded decision |
|---|---|
| F3, F4, F5, F6 | NEXUS is the engineering intelligence system. Claude Code orchestrates and Codex verifies independently. Founder authority stays with the founders. AFORCE OS and Engine Zero run independently of NEXUS. The specification set stays closed, with changes recorded through existing founder decision control. |
| R2, R3, R4, R5, R6 | Protect the January 2027 beta and February 2027 beverage launch as separate milestones. Reconcile in parallel with beta work and keep new architecture in the [Parking Lot](PARKING_LOT.md). Validate before packaging and keep capabilities independent of commercial tiers at the architecture level. Advanced Social and Circle stay gated to the approved release scope. Public software release has a separate founder decision. |
| I2 | Metabolic Readiness™ is the product term. It does not represent a measurement of insulin sensitivity. The calculation and claim evidence remain subject to I1 and the [claims register](CLAIMS-REGISTER.md). |
| L4, L7 | Member lessons do not infer meaning from adherence, skips, or silence. Internal quality measurement requires consent. Label findings by their evidence status. Distinct earlier adaptation rules and release gates are tracked under L2 and L3 below. |
| H1, H5 | Use hydration-led wording and “Log a drink” for the HydroScan entry. Use approved credit rules and coefficients. |
| O1, O3 | One Breath is the planning entry within approved beta scope. Open the relevant screen directly, preserve permission and safety checks, and require confirmation for data-changing actions. The package records the handoff line “Go perform.” |
| P1, P3 | Phantom is a physical interface to the app’s decision system. The phone-free Moment is the primary flow. Double-press timestamp “Mark” remains an experiment. |

### Existing authority and evidence

| Package IDs | Repository authority |
|---|---|
| I3, I4 | [Constitution](AForce-Constitution.md), [build rules](Claude-Code-Build-Rules.md), and [voice guardrails](AFORCE_OS_AI_VOICE_SPEC.md) already govern deterministic calculations, AI explanation, and observation-led copy. |
| L6 | The [stop-ship register, SS-04](AFORCE_OS_STOP_SHIP_REGISTER.md) already tracks full account deletion and export. Closure still requires verification. |
| H2 | The [November 21 decision brief](../docs/JULIUS-DECISIONS-2026-11-21.md#1-alcohol-logging) and [SS-26](AFORCE_OS_STOP_SHIP_REGISTER.md) cover HydroScan exclusion and the age and regional gates on alcohol features. |
| O5 | The [One Breath Final Build Spec](../docs/one-breath/SPEC.pdf) is already attached. Its coexistence with v7.1 is tracked under O4. |
| V6 | The [v7.1 visual reference](../docs/visual-parity/v7-1/README.md) governs the existing bottom bar, Hydration, orb, and Home profile entry. The pressed-orb treatment stays within the current design approval. |
| K1 | The four coach personas are covered in the [AI Coach & Voice Spec](AFORCE_OS_AI_VOICE_SPEC.md#1-coach-personas-delivery-only--servicesvoicecatalogts46-79). Provider and production delivery remain under D2. |
| P4 | The [phase roadmap](Phase-Roadmap.md#phase-3--phantom-band--enterprise) places Phantom hardware after beta. |

### Conflicts requiring a ruling

| Package IDs | Conflict or scope difference | Founder resolution needed |
|---|---|---|
| R1 | The package lists January beta features and wearable connections. The [beta checklist](BETA-RELEASE-CHECKLIST.md#6--device--platform-coverage) leaves Android beta scope open, and the [HydroScan ruling](decisions/DR-001-hydroscan-integration-and-launch-scope.md) splits commercial launch scope from the system roadmap. | Confirm the tester-facing matrix for One Breath, HydroScan, Travel, Apple Health, Samsung Health, and WHOOP by platform. Preserve device evidence gates. |
| C1, C2, C3, C4, C5 | Package membership names, free Core, proposed Performance price, bundle, and free safety scope differ from the [existing commerce specification](../docs/COMMERCE-AND-ENTERPRISE-SPEC.md#1-consumer-subscription-tiers) and its paid Guardian offering. | Confirm the canonical membership and pricing matrix, purchase and bundle eligibility, and which essential safety features remain free regardless of tier. See U11. |
| L1 | The package prohibits streaks, rankings, badges and leaderboards. [D12/K8](#d12--three-behaviour-conflicts-k8-k9-k10--brandon-k10-also-julius) records the earlier recommendation to keep leaderboards and achievements without ranking or trophy styling. The [roadmap](Phase-Roadmap.md#phase-3--phantom-band--enterprise) still names a revised Cruise streak. | Resolve D12/K8 and U17, including whether Cruise has any exception. |
| L2, L3 | The package requires member opt-in and limits lessons to preparation. [DR-012](decisions/DR-012-moments-learning-loop.md) records an earlier production activation amendment and gives the adaptive timing path its own evidence gates. | Confirm what member-level opt-in and review are required, and how the earlier timing adaptation fits the package rule on lessons, protocols, and baseline freeze. |
| L5, CI2 | The package bars Circle score and HydroState-label sharing. The [enterprise sharing inventory](AFORCE_OS_ENTERPRISE_ENTITLEMENT_MATRIX.md#4-sharing-privacy-circle--controls-built-defaults-inverted) records legacy field toggles and defaults that permit them. | Record the authoritative scope across Circle, guest links, and team/coach sharing. Keep existing privacy and release gates while that scope is confirmed. |
| H3, H4 | The package calls for lower coffee credit and product-neutral HydroScan. The [beta trace](sources/apex-2026-12/verification/BETA_TRACE.md) keeps credit pending approval, and [DR-001](decisions/DR-001-hydroscan-integration-and-launch-scope.md) governs recognition and launch eligibility. | Confirm which recognized drink types can affect HydroState and supply the approved coefficient table. Unknown drinks and unapproved coefficients remain unresolved. See U12. |
| O4 | The package calls the One Breath flow locked, but the [December 6 brief](../docs/JULIUS-DECISIONS-2026-12-06.md) asks for Julius’s confirmation of the conversation and step-screen split, the one-tap seal behavior, and deferred v7.1 elements. Its D11 is a visual-parity label distinct from register D11. | Confirm the joint ruling and record the exact applicability of the timeline, confirmation, Undo, and the deferred elements. |
| O2, V1, V2, V3, V4, V5 | Appendix brand guidance and the [existing brand rules](../CLAUDE.md#brand-system-v220-canonical--conform-to-this-do-not-invent) differ. [D5](#d5---placement-on-the-opening-screen-k4--julius), [D6](#d6--lock-in-or-lock-in-k5--julius--brandon), and [D11](#d11--update-the-project-claudemd-brand-section-k7--brandon) cover mark placement, LOCK-IN spelling and red treatment, and brand-token guidance. The [terminology registry](TERMINOLOGY-REGISTRY.md#1-umbrella-and-tier-terms) limits ™ to specified placements. | Confirm the exact app opening frames, ™ placement, LOCK-IN spelling and red treatment, and which palette and type rules govern the app versus marketing. Review status-band changes separately under D7. |

### Confirmation or source needed

| Package IDs | Open evidence |
|---|---|
| F1, F2 | Verify founder titles against corporate records and repository/release authority against actual permissions. |
| I1, I5 | Supply approved Intelligence Core definitions and formula authority. Confirm the permitted patent language and its factual basis with the appropriate owner before public use. |
| P2 | Retain the four named haptic signals and Covenant Press as the package reference. Exact behavior and patterns depend on the missing Phantom v1.0 specification. |
| CI1 | The named 54-section Circle directive remains missing. Keep the existing Circle authority and record a reconciliation once the original is recovered. See U1. |
