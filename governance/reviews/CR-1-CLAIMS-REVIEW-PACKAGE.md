# CR-1 — Pre-Launch Claims & Compliance Review Package

**Status:** ⏳ **NOT YET REVIEWED — reviewer not yet booked.**
**Prepared:** 2026-07-31 · **Reviewer:** _to be assigned_ · **Owner:** Brandon + performance-scientist (+ counsel)
**Governs by:** `docs/COMPLIANCE_FRAMEWORK.md` (esp. §2 Observation-Never-Diagnosis, §14 Health Disclaimers, §16 Legal Review Gates) · `governance/CLAIMS-REGISTER.md` · `governance/Risk-Register.md` §CR-1

> **No compliance or legal approval exists for any claim in this package.** This document *requests*
> the CR-1 review and gives the reviewer a complete, cited worksheet. It does **not** record an
> approval. Nothing here may be treated as cleared on the basis of this document. Citations point to
> the repo as of the prepared date — confirm each against live copy before dispositioning.

---

## Part 1 — What CR-1 is, and why it blocks launch

CR-1 is the single deliberate review that signs off **every user-facing claim** before the
September 2026 launch (per `governance/Risk-Register.md` §CR-1). It is **not a code step** — it is a
human go/no-go by a qualified reviewer. It has been the #1 launch blocker since 2026-07-17 and has
had **no reviewer booked**; this package exists to make booking a one-step action.

**What clearing CR-1 unblocks** (nothing on this list may ship until it clears here):

| Gated item | Flag / gate | What it is |
|---|---|---|
| §64 Conversational Intelligence | `conversational_intelligence_enabled` (OFF) → RD-1 go/no-go | Proactive + reactive voice coach lines |
| HydroScan 2.0 | `hydro_scan_2_enabled` (OFF) — CR-1 per-claim | Efficiency %, fit score, superfood signals |
| §20 surfacing copy | `spec_section20_calibration` (OFF) — COND-3 | Recalibration/calibration user copy |
| §56 personalization copy (S56-1) | headless today | Confidence/personalization surfacing vs. shipped reality |
| §39 prediction language | §42-gated, blocked | Must be covered explicitly (OPEN-RISKS R-01; REVIEW-APPROVAL-MATRIX; DR-007) |
| Product / ingredient / marketing claims | live | Structure-function, quantified, and comparative claims (app + `aforce-site`) |
| Non-English locales | R-24 | Only English is §42-validated |

---

## Part 2 — Who to book (reviewer specification)

CR-1 needs a **regulatory / advertising-claims reviewer** (attorney or specialist consultant), not a
generalist. Required competencies, matched to the claims actually in the inventory:

| Competency | Why it's needed here | Inventory tie-in |
|---|---|---|
| **FTC advertising substantiation** (Section 5; "competent and reliable scientific evidence") | Quantified efficacy + superiority claims need substantiation on file | Efficiency %, comparison verdicts, "72 minerals," recovery-window timing |
| **FDA / DSHEA structure-function claims** (dietary supplement **and** food/functional-beverage; the food-vs-supplement classification question) | Ingredient mechanism claims + the unresolved SKU classification | Sea moss / dulse / chlorella claims; `aforce-site/legal/fda-disclaimer` open TODO |
| **Health/wellness app claims — "observation, never diagnosis"; not a medical device** | The urine/HydroScan surfaces border diagnosis; FDA general-wellness / 21 CFR device line | Urine verdicts; HydroScan "optical measurement" framing |
| **Comparative advertising / named-competitor claims** (Lanham Act disparagement) | The app names and characterizes competitors | Sweat-calculator table (LMNT / Gatorade / Liquid IV) |
| **AI-generated-content disclosure** | Coach/voice is AI-authored | §64 lines; COMPLIANCE_FRAMEWORK §17 |

**Internal partner (does not need external booking):** the **performance-scientist** owns the
*scientific substantiation* half — does the evidence support each claim as worded. That half can run
in parallel now (see Part 5). CR-1 clears only when both the regulatory and scientific passes agree.

**Existing counsel relationship:** the repo already engages **AWG Law (J. Peter Paredes,
patent@awglaw.com)** for the PA-1 patent matter. That is *IP* counsel — confirm whether AWG covers
FTC/FDA advertising-claims work or can refer a regulatory specialist; do not assume patent counsel
substitutes for the claims review.

---

## Part 3 — The claims inventory (the reviewer's worksheet)

Compiled 2026-07-31 from app locale, app code, marketing site, and governance. Claim-type key:
**EFF** efficacy · **SF** structure-function · **DIAG** diagnostic/detect/treat · **COMP**
comparative/superiority · **QE** quantified efficacy · **GW** general-wellness.

> **Read Part 3.7 (highest-risk triage) first.** The single most exposed strings are the computed
> HydroScan **"Hydrates at 43% efficiency"**, the urine **"Hydration Correction Recommended"**
> verdict, the **"drive cellular recovery"** ingredient copy, and the named-competitor table.

### 3.1 — HydroScan: efficiency %, superfood, urine/hydration assessment

- **Quantified efficiency (HIGHEST):** `services/hydrationScanService.ts:71–72` renders
  **"Hydrates at {N}% efficiency"** (e.g. 43%) from an internal weighting formula
  (`computeHydrationEfficiency:61–68`) with **no external substantiation** — and it is shown for
  scanned **competitor** products too. Surfaced in `components/ScanResultCard.tsx:93–95`
  (`hydroScan2.cards.efficiency`). Fit-score verdicts `en.json:1154–1158`
  (OPTIMAL/STRONG FIT/ACCEPTABLE/SUBOPTIMAL/AVOID). **QE/EFF.**
- **Superfood signals:** `utils/superfoodSignals.ts` — `SUPERFOOD SIGNALS ACTIVE` (L83);
  "mineral-rich superfoods designed to support recovery, hydration efficiency, and performance" (L88);
  chips incl. **"Cellular Hydration Support"** (L94–98); ingredient bodies L105–125 hedged with "may
  help support" (sea moss / dulse / chlorella). **SF** — DSHEA-style hedging present, but
  ingredient-specific structure-function still needs substantiation on file.
- **Urine Hydration Check (HIGH):** `services/urineHydrationCheck.ts` — disclaimer present
  (`URINE_DISCLAIMER:39–40` "not a medical diagnostic tool"), but verdicts push past observation:
  **"Hydration Correction Recommended" / "Address before performance is affected" / "16 oz water +
  AForce for mineral recovery support" (L95–98)**; "Hydration Support Suggested" (L84–87);
  "over-dilution" (L64–65). **DIAG/SF/EFF.**
- **Precision framing:** `utils/confidence/signalQuality.ts:102` classes the manual urine color-match
  as a `'wearable'`-tier **"proprietary optical measurement"** rated `verified`/`excellent`
  (L122–142) — reconcile with the "Simple color read · Not a medical test" hint (`en.json:1132–1134`).
- **Good disclaimer (base scan):** `en.json:1148` "not intended to diagnose, treat, cure, or prevent."
- **Camera Smart Capture** copy exists (`en.json:1211–1241`, "hydration demand, recovery load,
  stimulants, acidic burden") — must stay **flag-dark** per COMPLIANCE_FRAMEWORK §7/§10; confirm OFF.

### 3.2 — §20 surfacing copy (COND-3)

`spec_section20_calibration` is OFF. Engines are arithmetic, framed "calibration — never correction"
(`adaptiveProfileEngine.ts:222`). User copy in locale: `en.json:615` ("Quietly calibrates hydration
demand, sweat & load estimates… Not a medical record — used only on-device to tune your numbers"),
L618 ("Feeds your Personal Baseline… recalibrate future recommendations"), L634, L984/1004–1011
("MORNING CALIBRATION"). **GW** — COND-3 asks whether recalibration copy implies a physiological read.

### 3.3 — §64 conversational-intelligence / coach copy (RD-1)

Flag OFF in production. Two layers:
- **Proactive (locale):** `en.json:691–695` `coachIntelligence` ("Now — {{action}}", "Recovery
  window's open…", "Your body taught us something today…"), emitted by
  `voiceService.ts:buildProactiveCoachLine (476–514)`, each re-checked by `isCompliantCoachLine`.
- **Reactive (HARDCODED in `.ts`, not locale — locale-only audits miss these):**
  `services/voiceService.ts:composeContextDetail (366–384)` — "Readiness {score}." (L370), "Recovery
  window open." (L372), "On days you followed your {category} response, your logged energy has tended
  to run {higher/about the same/lower} so far." (L379, a hedged **C2** personal cause-effect), "Your
  {patterns} pattern is building." (L381). **EFF (C2).**
- **Recovery Coach live copy:** `en.json:696–751` — "Electrolytes will restore your balance" (L709,
  **SF**), "Heat is opening your recovery window faster. Add 20% to your intake" (L710, **QE**),
  safety line "Reaction time and judgment are significantly reduced. A ride is the safer next move"
  (L730).

### 3.3b — AForce Concierge copy (DR-018 D-06, folded in 2026-10-05; inventory refreshed 2026-10-06 after the opening redesign, and 2026-12-06 for the 13 keys added by the October restyle, #1092)

Flag `ai_concierge_enabled` OFF in production; ON for internal TestFlight. Three layers for the reviewer:

- **Member-facing locale copy** — every `concierge.*` key in `artifacts/aforce-os/locales/en.json` (163 keys;
  the ten other locales carry English copies, R-24). Every value already passes the §42 runtime scan
  (`consumerCopyClaimsLint` + `conciergeLaw.test.ts`). Inventory:

| Key | Surface | English copy |
|---|---|---|
| `concierge.title` | Chat screen | AForce Concierge |
| `concierge.eyebrow` | Chat screen | Concierge |
| `concierge.opening_line` | Opening | Your day. Your next move. |
| `concierge.entry_title` | Home card | AForce Concierge |
| `concierge.entry_sub` | Home card | Your day. Your next move. |
| `concierge.entry_cta` | Home card | Ask |
| `concierge.ask_action_label` | Ask action | Ask Concierge |
| `concierge.ai_disclosure` | Chat screen | AForce Concierge is AI. Performance and wellness information, not medical advice. |
| `concierge.new_chat` | Chat screen | New chat |
| `concierge.history` | History sheet | History |
| `concierge.history_empty_title` | History sheet | No conversations yet |
| `concierge.history_empty_body` | History sheet | Your conversations will appear here. You can delete any of them at any time. |
| `concierge.delete_conversation` | History sheet | Delete conversation |
| `concierge.delete_all` | History sheet | Delete all conversations |
| `concierge.delete_confirm_title` | History sheet | Delete this conversation? |
| `concierge.delete_confirm_body` | History sheet | This removes it from your account. It cannot be undone. |
| `concierge.delete_all_confirm_title` | History sheet | Delete all conversations? |
| `concierge.delete_all_confirm_body` | History sheet | Every conversation is removed from your account. Remembered preferences are not affected. |
| `concierge.composer_placeholder` | Chat screen | Ask about today, your target, or a plan |
| `concierge.composer_label` | Chat screen | Message to the concierge |
| `concierge.send` | Chat screen | Send |
| `concierge.cancel_request` | Chat screen | Stop |
| `concierge.thinking` | Chat screen | Working on it |
| `concierge.suggested.focus` | Opening / More questions | What should I focus on today? |
| `concierge.suggested.ritual` | Opening / More questions | Help me build my daily ritual. |
| `concierge.suggested.target` | Opening / More questions | Explain my hydration target. |
| `concierge.suggested.sleep` | Opening / More questions | I slept poorly. Help me adjust today. |
| `concierge.suggested.workout` | Opening / More questions | Help me prepare for my workout. |
| `concierge.suggested.tour` | Opening / More questions | Show me how to use AForce OS. |
| `concierge.intro_title` | Intro (Personalize sheet) | A quick setup, if you want it |
| `concierge.intro_body` | Intro (Personalize sheet) | Three short questions help the concierge start from your goals. Skip and ask anything right away. |
| `concierge.intro_goal_label` | Intro (Personalize sheet) | What matters most right now? |
| `concierge.intro_goal.training` | Intro (Personalize sheet) | Training |
| `concierge.intro_goal.work` | Intro (Personalize sheet) | Energy at work |
| `concierge.intro_goal.travel` | Intro (Personalize sheet) | Travel days |
| `concierge.intro_goal.family` | Intro (Personalize sheet) | Family routine |
| `concierge.intro_goal.general` | Intro (Personalize sheet) | Feeling good day to day |
| `concierge.intro_routine_label` | Intro (Personalize sheet) | What does a usual day look like? |
| `concierge.intro_routine_placeholder` | Intro (Personalize sheet) | Early gym, desk by 9, kids at 6 |
| `concierge.intro_tone_label` | Intro (Personalize sheet) | Coaching tone |
| `concierge.tone.none` | Intro / memory | Neutral |
| `concierge.tone.rock` | Intro / memory | Rock — direct and decisive |
| `concierge.tone.bb` | Intro / memory | BB — precise and technical |
| `concierge.tone.surge` | Intro / memory | Surge — energetic |
| `concierge.tone.sage` | Intro / memory | Sage — calm and grounded |
| `concierge.intro_save_label` | Intro (Personalize sheet) | Save these preferences to my account |
| `concierge.intro_save_hint` | Intro (Personalize sheet) | See, edit, or forget them any time in Profile → Concierge memory. |
| `concierge.intro_start` | Intro (Personalize sheet) | Start |
| `concierge.intro_skip` | Intro (Personalize sheet) | Skip for now |
| `concierge.why_this` | Chat screen | Why this? |
| `concierge.sources_label` | Chat screen | Based on |
| `concierge.freshness.fresh` | Why this? sources | current |
| `concierge.freshness.aging` | Why this? sources | a little old |
| `concierge.freshness.stale` | Why this? sources | stale |
| `concierge.freshness.expired` | Why this? sources | expired |
| `concierge.freshness.missing` | Why this? sources | missing |
| `concierge.provenance.measured` | Why this? sources | measured |
| `concierge.provenance.logged` | Why this? sources | logged |
| `concierge.provenance.estimated` | Why this? sources | estimated |
| `concierge.provenance.demo` | Why this? sources | sample data |
| `concierge.provenance.server` | Why this? sources | logged |
| `concierge.action.confirm_title` | Action card | Confirm this step |
| `concierge.action.confirm_cta` | Action card | Confirm |
| `concierge.action.edit` | Action card | Edit |
| `concierge.action.log_hydration_title` | Action card | Log water |
| `concierge.action.log_hydration_detail` | Action card | {{oz}} oz water, logged now |
| `concierge.action.oz_label` | Action card | Amount (oz) |
| `concierge.action.open_screen_title` | Action card | Open {{screen}} |
| `concierge.action.start_checkin_title` | Action card | Start a check-in |
| `concierge.action.start_checkin_detail` | Action card | Opens the urine signal check. |
| `concierge.action.set_reminder_title` | Action card | Set a reminder |
| `concierge.action.set_reminder_detail` | Action card | {{title}} · {{date}} at {{time}} · {{recurrence}} |
| `concierge.action.recurrence_once` | Action card | once |
| `concierge.action.recurrence_daily` | Action card | daily |
| `concierge.action.time_label` | Action card | Time (HH:MM) |
| `concierge.action.date_label` | Action card | Date (YYYY-MM-DD) |
| `concierge.action.done` | Action card | Done |
| `concierge.action.undo` | Action card | Undo |
| `concierge.action.undone` | Action card | Undone |
| `concierge.action.failed` | Action card | That didn't go through. |
| `concierge.action.invalid` | Action card | Check the details and try again. |
| `concierge.action.quiet_hours` | Action card | Moved out of quiet hours (22:00–07:00) to {{time}}. |
| `concierge.action.permission_needed` | Action card | Notifications are off for AForce OS. Turn them on in Settings to set reminders. |
| `concierge.action.reminder_limit` | Action card | You've reached today's reminder limit. |
| `concierge.action.receipt_logged` | Action card | Logged {{oz}} oz · {{time}} |
| `concierge.action.receipt_reminder` | Action card | Reminder set · {{time}} |
| `concierge.action.receipt_opened` | Action card | Opened · {{time}} |
| `concierge.screen.home` | Action card (screen names) | Home |
| `concierge.screen.hydration` | Action card (screen names) | Hydration |
| `concierge.screen.protocol` | Action card (screen names) | Protocol |
| `concierge.screen.circle` | Action card (screen names) | Circle |
| `concierge.screen.profile` | Action card (screen names) | Profile |
| `concierge.screen.urine_check` | Action card (screen names) | Urine signal check |
| `concierge.screen.weekly_report` | Action card (screen names) | Weekly report |
| `concierge.screen.performance_signal` | Action card (screen names) | Performance signal |
| `concierge.screen.scan` | Action card (screen names) | Scan |
| `concierge.screen.notifications` | Action card (screen names) | Notifications |
| `concierge.screen.health_connected` | Action card (screen names) | Connected health |
| `concierge.screen.moments` | Action card (screen names) | Moments |
| `concierge.screen.sweat` | Action card (screen names) | Sweat calculator |
| `concierge.screen.concierge_memory` | Action card (screen names) | Concierge memory |
| `concierge.remember.title` | Remember consent | Remember this? |
| `concierge.remember.body` | Remember consent | The concierge can remember: "{{value}}". It is saved to your account only if you agree. |
| `concierge.remember.yes` | Remember consent | Remember |
| `concierge.remember.no` | Remember consent | Not now |
| `concierge.remember.saved` | Remember consent | Remembered. |
| `concierge.state.offline_title` | State notices | You're offline |
| `concierge.state.offline_body` | State notices | Check your connection and try again. Your conversation is safe. |
| `concierge.state.unavailable_title` | State notices | Concierge is unavailable right now |
| `concierge.state.unavailable_body` | State notices | The AI service isn't reachable. Your hydration, command, and journal keep working as usual. |
| `concierge.state.not_configured_body` | State notices | The concierge's AI service isn't set up on this build. |
| `concierge.state.gated_title` | State notices | Couldn't give a safe answer |
| `concierge.state.gated_body` | State notices | The concierge couldn't phrase a reply that meets AForce's language rules. Try asking a different way. |
| `concierge.state.urgent_pointer` | State notices (appended to the gated, unavailable, offline, rate-limit and daily-limit notices) | If this is urgent, contact local emergency services or a clinician now. |
| `concierge.state.rate_limited` | State notices | Too many requests. Give it a minute. |
| `concierge.state.daily_limit` | State notices | You've reached today's concierge limit. It resets tomorrow. |
| `concierge.state.demo_banner` | State notices | Sample data. The concierge won't read these numbers as yours. |
| `concierge.state.urgent_label` | State notices | Urgent |
| `concierge.state.clarify_label` | State notices | One question first |
| `concierge.state.quota_body` | State notices | The AI service is out of capacity right now. Your hydration, command, and journal keep working as usual. |
| `concierge.state.model_body` | State notices | The AI model this build expects isn't available right now. |
| `concierge.state.status_banner_prefix` | State notices | Concierge is unavailable right now. |
| `concierge.read_aloud` | Chat screen | Read aloud |
| `concierge.memory.title` | Concierge memory screen | Concierge memory |
| `concierge.memory.eyebrow` | Concierge memory screen | Profile |
| `concierge.memory.intro` | Concierge memory screen | What the concierge remembers about your preferences. Kept separate from your health records; forgetting any of it never touches your intake, scores, or devices. |
| `concierge.memory.empty` | Concierge memory screen | Nothing remembered yet. The concierge works without saved preferences. |
| `concierge.memory.goal` | Concierge memory screen | Primary goal |
| `concierge.memory.routine` | Concierge memory screen | Usual routine |
| `concierge.memory.tone` | Concierge memory screen | Coaching tone |
| `concierge.memory.notes` | Concierge memory screen | Notes |
| `concierge.memory.forget` | Concierge memory screen | Forget |
| `concierge.memory.forget_all` | Concierge memory screen | Forget everything |
| `concierge.memory.forget_all_title` | Concierge memory screen | Forget all preferences? |
| `concierge.memory.forget_all_body` | Concierge memory screen | The concierge starts from zero next time. Conversations are not affected. |
| `concierge.memory.edit_placeholder` | Concierge memory screen | Edit and save |
| `concierge.memory.consent_line` | Concierge memory screen | Saved with your consent on {{date}}. |
| `concierge.memory.row_title` | Concierge memory screen | Concierge memory |
| `concierge.memory.row_sub` | Concierge memory screen | See, edit, or forget what the concierge remembers |
| `concierge.memory.session_only` | Concierge memory screen | Session only — nothing is saved unless you say so. |
| `concierge.memory.not_set` | Concierge memory screen | Not set |
| `concierge.seed.hydration` | Composer seed | Explain my hydration target and where I stand today. |
| `concierge.seed.signal` | Composer seed | Explain my HydroState score and what's behind it. |
| `concierge.seed.weekly` | Composer seed | Reflect on my week. What pattern stands out, and what is one achievable improvement? |
| `concierge.opening.title` | Opening | Your next move |
| `concierge.opening.ask` | Opening | Ask a question |
| `concierge.opening.more` | Opening | More questions |
| `concierge.opening.personalize` | Opening | Personalize |
| `concierge.opening.recheck` | Opening | Recheck in {{minutes}} min |
| `concierge.opening.no_command` | Opening | No current move yet. Log your first water and the next move appears here. |
| `concierge.opening.follow_up` | Opening | Ask a follow-up |
| `concierge.masthead.ask_crumb` | Chat screen | AI Concierge / Ask AForce |
| `concierge.masthead.opening_crumb` | Opening | AI Concierge / Today |
| `concierge.masthead.ask_title` | Chat screen | Ask once. Move clearly. |
| `concierge.context.label` | Chat screen (context pill) | Context |
| `concierge.context.state` | Chat screen (context pill) | HydroState {{score}} · {{level}} |
| `concierge.context.intake` | Chat screen (context pill) | {{oz}} of {{target}} oz today |
| `concierge.context.intake_logged` | Chat screen (context pill) | {{oz}} oz today |
| `concierge.reply.you` | Chat screen (turn meta) | You |
| `concierge.reply.sources` | Chat screen (reply card) | Sources |
| `concierge.reply.source_aware` | Chat screen (reply card) | Source-aware |
| `concierge.ask_next` | Chat screen (follow-up chips) | Ask next |
| `concierge.recent` | Chat screen (recent conversations) | Recent |

- **Governed urgent reply (HARDCODED, not locale)** — `api-server/src/lib/concierge/urgent.ts`
  `URGENT_ANSWER` / `URGENT_NEXT_STEP`, shown instead of any model output when a trigger pattern matches.
  Locked clean against §42, §59/§64 and the quantity gate by `conciergeUrgent.test.ts`. Counsel + clinical
  review requested (DR-018 D-04; brief at `docs/concierge/COUNSEL-BRIEF-2026-10-05.md` §6).

- **Generated replies** — free text from the model, bounded by the server gates (§42 block list, §59/§64
  stems + population comparison, DR-013 quantity grounding, action/source grounding; fail closed, one
  regeneration). R-26 applies: lexical, not semantic — a novel paraphrase can pass. The reviewer should
  decide whether the gate set is sufficient for an **internal** audience and what must be added before any
  external one.

### 3.4 — Personalization copy (S56-1)

§56 coverage resolver is **headless** (no UI shows which recs are population-default). Surfaced
pieces: profile-strength chips "RICH"/"SPARSE" (`utils/confidence/confidenceChip.ts:68/72`,
`en.json:307–309`); signal-quality labels "verified/partial/estimated"
(`utils/confidence/signalQuality.ts:140–146` — confirm "verified" isn't over-claiming, ties to 3.1);
freshness "LIVE"/"STALE" (`en.json:1376–1379`); "DATA BEHIND THIS" / "WHY THIS COMMAND"
(`components/DataBehindThisSheet.tsx:86`, `en.json:1370–1394`); "Estimate — complete your profile to
sharpen this" (`en.json:1060`). Coverage tokens `personalized | population-default`
(`utils/personalization/personalizationCoverage.ts:187`). **S56-1 concern:** confirm nothing implies a
personalized physiological read when the value is a population default. **GW.**

### 3.5 — Competitive / superiority claims (R-27)

- **Governance-catalogued external claims — all BLOCKED, none rewritten** (`R-27-COMPETITIVE-CLAIMS-DISPOSITION.md`):
  `docs/competitive-moat.md` ("the only company…", "a primitive no competitor has", Gatorade Gx "the
  only mainstream sweat-sodium sensor") and `docs/HYDROSTATE-WHITE-PAPER.md` ("the single most
  actionable lever" — flagged as an unsupported *physiological* claim). Both docs remain 🔴 BLOCKED.
- **In-app comparison table (LIVE — not in the governance catalogue):** `en.json:1778–1787` `sweat.v2`
  "HOW AFORCE COMPARES" — "More sodium is not always the goal. Better recovery is." (L1783) plus
  named-competitor rows **"Sugar-driven · table salt" (Gatorade), "Salt-bomb · no minerals" (LMNT),
  "Sugar + salt · no structuring" (Liquid IV)** (L1786–1787). **COMP, named third parties — highest
  in-app R-27 exposure.**
- **In-app product-fit verdicts (LIVE):** `services/comparisonEngine.ts` — "Insufficient for current
  state." (L100), "High sugar load slows uptake." (L104), "Closes the deficit rapidly." (L111),
  "Effective but not state-adaptive." (L125). **EFF/SF.**

### 3.6 — Product / ingredient / structure-function claims (app + marketing)

- **In-app (highest):** `en.json` `sweat.v2` — "AForce uses {mg}mg of sodium paired with **marine
  bioavailable minerals and pH 8.8 alkaline structuring to drive cellular recovery**" (L1707–1708);
  "72 Trace Minerals / Structured water for cellular uptake" (L1715–1718); "4-Hour Recovery Window"
  (L1719–1720); **Chlorella "Binds heavy metals and supports oxygen transport" (L1725)** and Dulse
  "Iodine-rich for thyroid + metabolic recovery" (L1727). **SF/QE/DIAG.** Citations block present
  (L1794–1810: Sawka 2007, Baker 2017, Cheuvront 2014, Maughan & Shirreffs 2010; "Not a medical
  device") — confirm the citations support the specific in-app numbers.
- **Marketing site (`aforce-site/`):** **"Heat Guard minerals for high-heat output"**
  (`shop/index.html:706`; coined structure-function term, top marketing surface); pervasive **pH 8.8**
  framing (framed as "hydration experience / brand standard" — that framing is load-bearing);
  ingredient structure-function in `science/index.html:440–458` (hedged). **Mitigations present:**
  explicit "Refusals" block (`science/index.html:538–543`, "do not soften"), FDA/DSHEA disclaimers on
  home/science/shop footers + dedicated legal pages. **Gaps flagged:** `manifesto/` and `our-story/`
  carry pH/ingredient descriptors with **no adjacent DSHEA disclaimer**; homepage disclaimer is
  footer-only, far below the claims. Two open counsel TODOs in `aforce-site/legal/` (SKU
  food-vs-supplement classification; general-wellness feature-copy review).

### 3.7 — Highest-risk triage (read first)

| # | Claim (verbatim) | Location | Type | Why highest-risk |
|---|---|---|---|---|
| 1 | **"Hydrates at 43% efficiency"** (computed, any product incl. competitors) | `services/hydrationScanService.ts:71–72` | QE/EFF | Quantified efficacy from an unsubstantiated internal formula, shown on competitor products |
| 2 | **"Hydration Correction Recommended" / "before performance is affected" / "mineral recovery support"** | `services/urineHydrationCheck.ts:95–98` | DIAG/SF/EFF | Reads as detecting + correcting a physiological state via urine; disclaimer present but verdict overshoots |
| 3 | **"drive cellular recovery… bioavailable minerals… pH 8.8 structuring"**; **Chlorella "binds heavy metals and supports oxygen transport"**; Dulse "for thyroid + metabolic recovery" | `en.json:1708,1725,1727` | SF/QE/DIAG | Ingredient-mechanism + organ-function claims; "binds heavy metals" is disease-adjacent |
| 4 | **"Heat Guard minerals for high-heat output"** | `aforce-site/shop/index.html:706` | SF/QE | Coined structure-function benefit term, top marketing surface |
| 5 | **Named-competitor characterizations** ("Salt-bomb · no minerals", "Sugar-driven · table salt", "Sugar + salt · no structuring") | `en.json:1783–1787` (LIVE) | COMP | R-27 pattern about named third parties, in a shipped surface, not in the governance catalogue |
| 6 | **Translated intelligence/coach claims in es/fr/de/it/pt, not §42-validated** | `locales/{es,fr,de,it,pt}.json` | R-24 | Un-reviewed foreign-language claims exist in-repo; only runtime suppression blocks them |

### 3.8 — Per-locale note (R-24)

Only English is §42-validated; all other locales suppress intelligence claims at runtime (fail-closed).
**But** es/fr/de/it/pt contain **fully translated** intelligence/coach copy (e.g. `coach.depleted_action`
"Puntaje {{score}}. Agotado. Bebe 20 ounces…"), not English placeholders, and are **not** §42-validated;
ar/hi/ja/ko/zh fall back to English. Each launch locale needs the **8-item review** in
`governance/LOCALE-POLICY-REGISTRY.md` before its intelligence claims can surface — a direct
translation of the English banned-term list is explicitly **not** sufficient.

---

## Part 4 — Existing controls the reviewer is building on (do not re-derive)

The claims layer is already partly mechanized. The reviewer's job is the human judgment the machine
can't make; this is what the machine already does:

- **`governance/CLAIMS-REGISTER.md` (canonical, §42-governed).** Every physiological/performance/
  predictive statement must appear there with approved phrasing before it ships. **Absolute banned
  vocabulary** (any language, any surface incl. voice): *risk · injury · diagnosis · diagnose · prevent
  · prevents · prevention · treat · cure · deficiency · disorder.* Also banned: population comparison
  once personal data exists; medical-authority or genetic/deterministic framing.
- **Six claim classes** C1 Observation (always OK) → C6 Health/medical (prohibited outright); C3/C4
  gated behind §39/§40 + §42 and currently **BLOCKED**.
- **§42 language gate** — machine-mirror of the register at
  `utils/intelligence/languageGate/policyRegistry.ts` (`GATE_POLICY_VERSION = p42-v1.0`), **fails
  closed**, rule families `P42-MED/INJ/CAU/CER/PRD/SCR/DNA/…`. Register §6.4: any approved claim
  surface must ship a test asserting no banned term reaches an emitted copy key — **spot-check that
  HydroScan (3.1), §20 (3.2), and §64 (3.3) surfaces each have that test before their flags flip.**
- **Confidence taxonomy (FROZEN):** 11 distinct "confidence" concepts must never merge; **HydroState
  is the only intelligence value ever rendered to the user as a number.**
- **R-27 default ruling:** qualify or remove superiority/competitive claims from external use absent
  documented substantiation + legal approval.

---

## Part 5 — What CR-1 must decide (go/no-go questions) + deliverable

For **each** inventory item, the reviewer returns one disposition:

1. **Approve as-is** — clears; record approved phrasing into `CLAIMS-REGISTER.md`.
2. **Approve with a required qualifier / disclaimer adjacency** — specify exact wording + placement.
3. **Remove / gate dark** — not shippable in current form.
4. **Needs substantiation on file** — claim may stand only once the performance-scientist's evidence
   packet is attached (names the study/data required).

The governing questions:

- Does any HydroScan / urine / coach string cross from **observation into diagnosis** (COMPLIANCE §2)?
- Is every **quantified** claim (efficiency %, "72 minerals", "4-hour window", "pH 8.8", "20%")
  substantiated to the FTC "competent and reliable scientific evidence" standard?
- Are the **structure-function** ingredient claims within DSHEA for the product's actual regulatory
  classification (the still-open food-vs-supplement SKU question)?
- Are the **named-competitor** comparisons defensible (Lanham Act) and substantiated?
- Is **AI authorship disclosed** wherever coach/voice language appears (COMPLIANCE §17)?
- Do **disclaimers** sit where users act, adjacent to the claim — not footer-only (COMPLIANCE §14)?
- For **§39 prediction language**, does output stay in the permitted register (context-only /
  emerging-personal), never calibrated-personal or health forecast? (Cover explicitly — R-01.)

**Deliverable:** a disposition table keyed to the Part 3 item IDs, plus any required qualifier
wording, so approvals flow straight back into `CLAIMS-REGISTER.md` and the §42 gate. On a full pass,
**RD-1** (§64 enable) and the HydroScan / §20 flag flips become decidable.

---

## Part 6 — Booking (the human action that will not self-surface)

1. **Confirm the reviewer** — AWG (regulatory scope?) or a referred FTC/FDA advertising-claims
   specialist. This package is the scope-of-work; it lets a reviewer quote and start. A ready-to-send
   outreach (both an AWG scope-check and a cold-specialist version) is drafted in
   `governance/reviews/CR-1-REVIEWER-OUTREACH.md`.
2. **Internal science half — DONE (2026-07-31).** The performance-scientist's scientific-substantiation
   pass on Part 3.7 is complete: `governance/reviews/CR-1-SCIENTIFIC-SUBSTANTIATION-PASS.md` — 5 claims
   salvageable-with-qualifier (with exact replacement wording), 5 must-remove-or-substantiate-on-file,
   and 3 hard §2 diagnosis red-lines. It is an internal assessment, not a clearance; it hands the
   regulatory reviewer a pre-analyzed worksheet and gives an early read on what must change.
3. **On clearance** — record dispositions into `CLAIMS-REGISTER.md`, flip flags per Part 1, move
   CR-1 to RESOLVED in `Risk-Register.md` + `Launch-Readiness.md`.

*Prepared as review-prep only. No approval is recorded here, and no claim is cleared until the booked
reviewer dispositions it.*
