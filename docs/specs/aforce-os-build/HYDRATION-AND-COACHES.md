# AFORCE OS build spec: hydration target and AI coaches

This is the detail behind F-H1 and F-M1 to F-M5 in `FEATURES.md`.

**Date:** December 24, 2026
**Repo:** `brandburrell2026/AForce-Command`, checked against `origin/main` as of Dec 15, 2026
**App folder:** `artifacts/aforce-os` (called `APP/` below). **Server:** `artifacts/api-server` (called `API/`)
**Owners:** Brandon and Julius. Science values need the scientific approver.

Part 1 is ready to build. Part 2 (AI coaches and Coach Guided One Breath) follows it and has decisions to settle first.

---

# Part 1. Personal hydration target

## 1. What changes for the member

Today every member gets the same 96 oz. With this build, each member gets a range built from what they chose to share, can see why, and is told when to stop.

| Member | Today | New range |
|---|---|---|
| Woman, 135 lb, 68°F, no workout | 96 oz | 65–75 oz |
| Man, 175 lb, 65°F, no workout | 96 oz | 95–105 oz |
| Man, 190 lb, 84°F, 45-minute run | 96 oz | 120–135 oz |
| Same man, after two matching sweat tests (41.8 oz/h) | 96 oz | 135–150 oz |
| Sex and weight not given, 70°F | 96 oz | 80–95 oz |
| Under 18, pregnant or breastfeeding, kidney or heart disease, or told to limit fluids | 96 oz | No number, no prompts |

These rows are test cases. The code in `code/` produces exactly these results.

## 2. How the app works today

Confirm each of these in the repo before changing anything.

| Fact | Where |
|---|---|
| 96 oz and 8 units are server defaults for every member | `API/src/lib/aforceState.ts` (`defaultSeed`), `lib/db/src/schema/aforce.ts` (`oz_target`, `daily_target`) |
| **The HydroState score divides by the same number** | `APP/utils/scoring/breakdown.ts` reads `state.ozTarget` in two places |
| The app says honestly that 96 is not personal | `DAILY_TARGET_IS_PERSONAL = false` in `APP/config/hydroStateModel.ts` |
| Only water moves HydroState, with AFORCE counted as its mixing water. Other drinks are saved to the drink log | `APP/utils/hydration/drinkRoute.ts`, model `hydrostate-v2.0` |
| Weight, sex and birth year already exist and are optional | `APP/utils/profileIdentity.ts`, `OnboardingScreenV2.tsx`, `EditProfileModal.tsx` |
| A sweat-rate engine already exists | `APP/services/sweatRateEngine.ts` |
| An older demand engine exists behind `spec_demand_engine`. No member screen uses it | `lib/demand-engine`, `APP/services/hydrationDemand*.ts` |
| Some screens show a percentage of ounces and others a percentage of units, so they can disagree | Ounces: Hydration tab. Units: `formatHydrationPct` on Home, Moments, Circle, reminders |

> **The trap in this build.** Changing `userState.ozTarget` changes every member's HydroState score, even though `scoringEngine.ts` is never edited. Phase 1 must not write to `ozTarget` or `dailyTarget`, on the phone or the server.

## 3. Rules that never bend

1. Do not edit `scoringEngine.ts` or `statusColor.ts`.
2. Do not write `ozTarget`, `dailyTarget` or any HydroState input before Phase 2 is approved.
3. Do not change `drinkRoute.ts` or `HYDROSTATE_MODEL_VERSION`.
4. HydroScan keeps its layout, colors, type, motion, camera and steps. Only numbers and the words listed here may change.
5. Everything sits behind `hydration_target_v1_enabled`, default `false`. With the flag off, the app behaves exactly as it does today.
6. Thresholds live in `config/hydroStateModel.ts`, never inside the engine.
7. No analytics, logs, Circle sharing or AI context may carry weight, sex, the clinician setting or sweat results.
8. Never claim a diagnosis, a treatment or that a member is dehydrated.

## 4. The calculation

Units are US fl oz, pounds, °F and minutes.

```
if youngest possible age < 18     -> no target ("adult-only")
if the clinician setting is on    -> no target ("clinician")

base     = 101 (male) | 74 (female) | 87.5 (non-binary or not given)
weight   = base × clamp((weight − ref) / ref × 0.5, −10%, +10%)     ref: 175 male, 145 female
           skipped when sex or weight is not given
heat     = +8 when today's temperature is 82°F or higher, skipped when there is no weather
session  = rate × minutes / 60
           rate = median of the member's own readings when 2+ match, otherwise 20 oz/h
           match = same activity and within 10°F

mid  = min(base + weight + heat + session, 150)
low  = mid × 0.94, rounded to 5
high = mid × 1.06, rounded to 5, never above 150
```

**Worked example.** Man, 190 lb, 84°F, 45-minute run: 101 + 4.3 + 8 + 15 = 128.3, so 120–135 oz.

**Status words.** `starting` until the member's own sweat rate is used, then `personal`. Never call a target personal because of weight or sex alone.

**Age.** The app stores only a birth year, so use the youngest age the member could be: `currentYear − birthYear − 1`. This means some 18-year-olds get no number for a few months, which is the safe direction. If the birth year is missing, pass `null`.

**Height is not used.** It adds very little once weight and sex are known.

### What counts toward the target

Every non-alcoholic drink counts in full, for every brand. Alcohol counts zero. The starting numbers describe all beverages, so counting only water would make members look behind when they aren't.

```
todayOz = userState.ozConsumedToday              (water and AFORCE, already on the scored rail)
        + today's drink-log ounces, except alcohol
```

"Today" is the member's local day. Do not count a drink that appears on both rails twice.

**This is separate from HydroState.** The master directive keeps "fluid consumed" and "credited hydration" as different numbers (M28.1). The target uses fluid consumed. Coffee fills the target ring but still doesn't move the HydroState score. Use these words and never "hydration credit":

- Non-alcoholic drink: "Counts toward today's target."
- Alcohol: "Saved to your log. Doesn't count toward today's target."

### The next drink

| Order | Condition | Result |
|---|---|---|
| 1 | No target allowed | No suggestion |
| 2 | Above the range | "You're past today's range. No need for more right now." |
| 3 | In the range | "You're in today's range." |
| 4 | 32 oz or more in the last 60 minutes | "Take a break from drinking for now." |
| 5 | 9:00 PM or later, local time | No prompt. Never ask anyone to catch up |
| 6 | Otherwise | Up to 16 oz, never past the hourly limit or the low end |

All member wording above is proposed and needs Julius's approval, then translation in every locale file.

### Values and their status

| Value | Setting | Status |
|---|---|---|
| Base drinks | 101 / 74 oz | Published: [National Academies 2005](https://www.nationalacademies.org/read/10925/chapter/6). A general guide, not a requirement |
| Starter workout rate | 20 oz/h | Published: [NATA 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5634236), low end |
| Weight-loss warning | More than 2% | Published: [ACSM 2007](https://pubmed.ncbi.nlm.nih.gov/17277604/) |
| Weight adjustment | 175 / 145 lb, half share, ±10% | **Proposed** |
| Heat | +8 oz from 82°F | **Proposed** |
| Hourly limit | 32 oz | **Proposed. See decision 3** |
| Daily cap | 150 oz | **Proposed** |
| Range width | ±6% | **Proposed** |
| Largest prompt and evening stop | 16 oz, 9:00 PM | **Proposed** |
| Sweat matching | 2 tests, within 10°F | **Proposed** |

## 5. Decisions to make

The build can start without these. Members can't see it until the first four are answered.

| # | Decision | Recommendation | Who |
|---|---|---|---|
| 1 | Approve or change the proposed values | Your repo names Julius as scientific approver. Add an outside sports dietitian or physician, because this gives people drinking amounts | Julius + outside reviewer |
| 2 | Use weight and sex? The proposed v1.8.3 amendment says no body-weight volumes and lets members pick 74 or 101 oz | Use them when given, keep both optional, and also let members pick their own starting point | Brandon + Julius |
| 3 | Hourly limit. The amendment's proposed ceiling comes from ACSM's 0.4–0.8 L/h starting range, about 27 oz at the top. This engine allows 32 | Lower it to 27 unless the reviewer supports 32 | Scientific approver |
| 4 | Pregnancy. This engine gives no number. The amendment proposes adding 300 or 700 mL | Give no number in v1 | Scientific approver |
| 5 | Connect the target to the HydroState score (Phase 2) | Do it as its own release, `hydrostate-v3.0` | Brandon + Julius + scientific approver |

**Why decision 5 matters before any member sees this.** Until the score uses the same number, a member can fill a 65 oz ring while HydroState still measures them against 96. Keep Phase 1 to you, Julius and internal testers.

## 6. Build plan

One pull request at a time. Stop for approval after each plan and before each merge.

### Before you start
- The fix for water logs being saved twice after a retry (`fix/water-log-one-key`) is merged to `main`, but the stop-ship register still lists **RA-N14** as not fixed. Confirm the fix covers store builds, then ask to close the row. A personal target built on double-counted drinks is wrong.
- The repo gate **RA-N9** says an overdrinking rule must exist before any dynamic target is switched on. PR 3 builds the prompts and limits, so the flag stays off for members until PR 3 is approved.

### PR 1. The engine, with nothing visible
- Copy the constants from `code/hydrationTargetConfig.ts` into a new numbered section of `APP/config/hydroStateModel.ts`.
- Add `code/dailyTarget.ts` as `APP/utils/hydration/dailyTarget.ts` and fix its import.
- Add `code/dailyTarget.test.ts` as `APP/utils/hydration/__tests__/dailyTarget.test.ts` and fix its imports.
- Add `hydration_target_v1_enabled: false` to `FeatureFlags` and `DEFAULT_FLAGS`.
- Add a test that fails if the flag is `true` in `DEFAULT_FLAGS` while `HYDRATION_TARGET_STATUS` is `'proposed'`.

**Done when:** all tests pass and no screen changed.

### PR 2. Inputs, the clinician setting and the target on screen
**Inputs**
- Reuse weight, sex and birth year from `ProfileIdentity`. Read nullable values directly. Do **not** use `getBodyModelOrDefaults`, because it invents a weight when none was given.
- Add Profile → Hydration → "I have a condition or advice that affects how much I should drink", with this helper line: "Turn this on if you're pregnant or breastfeeding, have kidney or heart disease, or were told to limit fluids. AFORCE won't suggest amounts."
- Store that setting with `scopedSecureKV`, on the phone only. Leave it out of profile sync, analytics, logs and AI context. Include it in sign-out cleanup and delete-my-data.

**Read path**
- Add one hook, `APP/hooks/useHydrationTarget.ts`. It returns the target, `todayOz`, `lastHourOz` and the next drink. Screens never calculate on their own.
- Convert `weatherTempC` to °F. Treat stale weather as missing, using the app's existing freshness rule.
- Take the session from today's next workout Moment with a start and end time. No Moment means no session layer.
- `useRecordedDrinks` reads 25 rows. Read enough to cover the whole local day. If that read fails, show water only and say other drinks couldn't be loaded.

**Screens, flag on**

| Screen | File | Change |
|---|---|---|
| Hydration ring and meter | `HydrationScreenV2.tsx`, `hydrationCinematicLogic.ts` | Uses the low end, so a full ring means "in range" |
| "How the target works" | `HydrationV71.tsx` | Lists each layer and its ounces, plus the starting or personal label |
| History chart line | `HydrationHistory.tsx` | Uses today's low end. Don't restate past days |
| Home intake note and percent | `EditorialHomeScreen.tsx`, `homeCinematicLogic.ts` | Uses ounces from the same hook |
| Protocol, Profile, Circle, Moments, daily wins, reminders | See the `ozTarget` and `dailyTarget` search | List each one in the plan. No screen may show 96 while another shows the range |
| No target allowed | Existing "Collecting" ring | Shows ounces logged, no target, no percent |

**Done when:** flag-off screenshots are identical, and flag-on screenshots differ only in numbers and approved words.

### PR 3. Next drink and the overdrinking rule
- Suggestions come only from `nextDrink()`. Put the limits in the deterministic safety layer (`utils/intelligence/decisionGuard.ts`) so lessons, preferences and AI can't override them.
- Find every fixed amount a member can see, such as "16 oz water + 1 stick" and "20 oz now" in the locale files. List them in the plan with a proposal for each. With the clinician setting on, none may appear.
- Any message about drinking too much needs reviewer-approved wording.

**Done when:** tests cover the hourly limit across midnight, the evening stop, above range, and no amounts on any screen, notification, voice line or AI reply with the clinician setting on.

### PR 4. Sweat test in workout Moments
- Offer it as one line the member can decline. Weigh in before, weigh out after.
- Reuse `measuredSweatRate` and `qualifySweat` from `sweatRateEngine.ts`. Don't write a second formula. Convert L/h to oz/h with the constants in `utils/quantities.ts`.
- Save a reading only after the member confirms it. Let them view and delete readings.
- A session with weight gain never becomes a reading.

### PR 5. Phase 2, blocked until decision 5: connect HydroState
- The server becomes the owner of `oz_target`, and the score reads the approved target.
- New model version, updated in both the app and the server copy, with the change record your governance requires.
- Old and new scores are never drawn as one trend.
- `DAILY_TARGET_IS_PERSONAL` becomes per-member, not a global switch.

## 7. Tests that must pass

- The supplied `dailyTarget.test.ts`, plus the six rows in section 1.
- Flag off: every existing test passes with no snapshot changes.
- HydroState scores are identical with the flag on and off for the same inputs.
- `node reference/tests.js` prints 26 passes. This is the original engine, kept only for comparison.
- Typecheck, the full test suite and `consumerCopyClaimsLint.test.ts` pass.

**One intended difference from the original engine.** When the hourly limit leaves less than 4 oz of room, this version returns `pause`. The original returned `reached`, which would tell a member they'd met a target they hadn't.

## 8. Prompt to paste into Claude Code

Put this folder at `docs/specs/aforce-os-build/`, open Claude Code at the repo root, and paste:

```text
Read CLAUDE.md, governance/Claude-Code-Build-Rules.md, then
docs/specs/aforce-os-build/HYDRATION-AND-COACHES.md in full. We are building Part 1, PR 1 only.

First, no edits:
1. git fetch, then branch feat/hydration-target-v1 from origin/main.
2. Check every row in section 2 of that file against the code. Tell me what has changed
   since Dec 15.
3. fix/water-log-one-key is merged. Confirm it covers store builds (RA-N14).
4. Run node docs/specs/aforce-os-build/reference/tests.js (26 passes).
5. Show me your PR 1 plan: each file, why, and the tests. Then stop and wait
   for my approval.

Hard rules:
- Never edit scoringEngine.ts or statusColor.ts.
- Never write userState.ozTarget or dailyTarget. They feed the HydroState score.
- Do not change drinkRoute.ts or HYDROSTATE_MODEL_VERSION.
- hydration_target_v1_enabled stays false.
- Use the supplied code. Do not redesign the math or change a PROPOSED value.
- If anything needs a rule broken, stop and ask me.
- Do not merge, deploy or push to main.

When PR 1 is done, report files changed, the exact commands you ran and their
results, and anything you're unsure about.
```

For each later pull request, paste:

```text
Continue docs/specs/aforce-os-build/HYDRATION-AND-COACHES.md with PR [number]. Same hard rules.
Show me the plan and take "before" screenshots first, then wait for approval.
```

---

# Part 2. AI coaches and Coach Guided One Breath

Build this after Part 1. The working reference is the prototype [AFORCE OS · App prototype](https://claude.ai/artifact/EJM72V47ZYQViuRcEpsbNV). Its code is in `prototype/coach/`. Use it for behavior and wording. Don't copy it into the app: it's plain JavaScript with simulated replies, video, purchases and QR codes.

## Settle these first

| Conflict with the repo | Decision needed |
|---|---|
| The master directive **locks** the coaches as Rock, BB, Surge and Sage. The v1.8.3 amendment recommends one voice for beta | Replace them with Rock, B, Ava and Zen? Both founders must record it |
| The One Breath AI model question is still open (decision D1) | Can coaches use a live model, or only written lines? |
| `CLAUDE.md` makes `docs/one-breath/SPEC.pdf` the authority for One Breath | Add the three modes to that spec |
| The master directive **locks** two plans: OS Core (free) and OS Performance ([price]/mo or [price]/yr), with no other tier | Do Performance+ and Elite replace them, and when? |
| Coach Rock and Coach B use Julius's and your likeness | Written consent from both. Founder voices also need authorized recordings |

## Coaches

| Coach | Focus | Default Moments |
|---|---|---|
| Coach Rock, AI representation of Julius Burrell | Physical performance, accountability | Workout, competition |
| Coach B, AI representation of Brandon Burrell | Executive performance, big moments | Meeting, focus, morning briefing |
| Coach Ava, original | Hydration, daily habits | Hydration check-in |
| Coach Zen, original | Mindfulness, recovery | Reset, evening |

Every coach is labeled AI wherever it appears. All four share one memory the member can view, edit, delete or turn off.

## One Breath modes

| Mode | Behavior |
|---|---|
| Solo | Today's One Breath, unchanged |
| Coach guided | Short intro, optional voice on each existing cue, short closing |
| Live coach | Video before and after. The video session and its minutes stop during breathing |

- Order: Pause, Hydrate, LOCK-IN, Perform.
- Hydrate offers the existing log sheet. It never logs by itself.
- LOCK-IN runs the app's own animation, timing, completion rule and seal. The coach only listens to its events.
- Any amount a coach mentions comes from `useHydrationTarget()`. With the clinician setting on, coaches never mention an amount.
- Invitations before calendar Moments are off until the member turns them on.
- The weekly summary shows counts and the member's own words. It makes no body claims.

## Membership (proposed)

| | Free | Performance+ | Elite |
|---|---|---|---|
| Price | $0 | [price]/mo or [price]/yr | [price]/mo or [price]/yr |
| Coaches | Preview all four | One primary | All four, assigned by Moment |
| Video minutes | 5 once | 45 a month | 100 a month |
| One Breath | Unlimited, basic guidance | Personalized guidance | Personalized, plus ritual insights |

Nothing that is free today moves behind a paid plan. Safety, privacy and crisis help are never paid.

## Services to build behind

Keep vendors swappable: `AIProvider`, `VideoCoachProvider`, `VoiceProvider`, `CoachSessionManager`, `CoachMemoryManager`, `PerformanceContextEngine`, `MembershipManager`, `CoachingMinutesManager`, `ProductRewardsManager`, `ConsentManager`. The server owns minutes, entitlements and reward redemption, because a phone can be edited.

## Order

1. Coach profiles, consent and preferences, with written lines only.
2. Coach guided One Breath.
3. Text coaching, if the AI decision allows it.
4. Membership and minutes.
5. Live video, after a vendor and privacy review.
