# AFORCE OS: every prototype feature, mapped to the build

**Prototype:** [AFORCE OS · App prototype](https://claude.ai/artifact/EJM72V47ZYQViuRcEpsbNV), version `1797995768-f9e6`, published Dec 22, 2026. Source is in `prototype/`.
**Repo:** `brandburrell2026/AForce-Command`, `origin/main` as of Dec 15, 2026. `APP/` means `artifacts/aforce-os`, `API/` means `artifacts/api-server`.

Your team's `docs/design/apex/PROTOTYPE_INVENTORY.md` covers the prototype as of Dec 9. This file keeps its phases and rulings and adds what came later, marked **NEW**.

## How to read "Repo today"

| Word | Meaning |
|---|---|
| **On** | Code exists and its flag is on by default, or it has no flag |
| **Built, Off** | Code exists behind a flag that is off by default |
| **Partial** | Some of it exists |
| **Missing** | I found no matching code |

Every feature has an ID that starts with `F-`, so it can't be confused with the repo's own numbering.

These statuses come from reading code, routes and flags. Nothing was run on a phone. **Step 1 is Claude Code confirming every row.**

## Rules for every feature

1. The prototype shows look, motion, wording and flow. Rebuild it natively in React Native. Never ship its HTML, simulations, sample data, reviewer controls or demo audio.
2. If the repo already has it, improve that version. Never build a second one.
3. Every new feature gets its own flag, default off, enforced on the server where it protects paid, private or shared data.
4. Never carry over sample people, the prefilled sign-in email, fixed dates, cities, health numbers or "synced" labels.
5. Never edit `scoringEngine.ts` or `statusColor.ts`. Nothing below changes HydroState.
6. One feature per pull request, with a plan and approval first.
7. "In the build" does not mean "on for beta members". The directive's proposed January scope is One Breath, HydroScan, the TravelGate connection, and Apple Health, Samsung Health and WHOOP.

---

## Wave 1. Safety and account basics

Finish these before any outside tester, whatever else is ready.

| ID | Feature | Repo today | What to do | Gate |
|---|---|---|---|---|
| F-S1 | Crisis support: 988, emergency directory, plain-language detection | Partial: `API/src/lib/concierge/urgent.ts` covers Concierge | Cover every place a member can type or speak, including One Breath and coaches. Keep it free and never behind a flag a member can lose | Reviewed safety wording |
| F-S2 | Medical red flags stop coaching and give timing only (CB14) | Partial: `services/oneBreath/rulesInterpreter.ts` | Pass the repo's `governance/safety-regression` suite | Clinical review |
| F-S3 | Impaired driving help | Removed on purpose (SS-05) | Offer help getting home. Never estimate alcohol level or say who can drive | Counsel |
| F-S4 | 18+ check, alcohol age and region rules | Partial: alcohol hidden in store builds (SS-26) | Add a real age gate before Social Moments with alcohol | Counsel |
| F-S5 | Delete account, download my data | Partial: `DeleteAccountScreen.tsx`, `accountDeletion.ts` (SS-04) | Confirm deletion covers everything. I found no member data export | Required for launch |
| F-S6 | Block, report, remove | Missing: `API/src/routes/circle.ts` has no block or report (SS-08) | Build before any Circle sharing is on | Required for Circle |

## Wave 2. The core loop

| ID | Feature | Repo today | What to do | Gate |
|---|---|---|---|---|
| F-L1 | Opening sequence, N–И launch and power-down | On: `components/opening/OpeningSequence.tsx` | Compare with the prototype and close gaps | Look approval |
| F-L2 | Welcome, account, sign in, forgot password, interrupted signup, offline signup | On: `(auth)/*`, `onboarding.tsx` | Match the segmented progress, hold-to-confirm ring and drum wheels. Test each interrupted state | None |
| F-L3 | Home: greeting, sky, next Moment, one next move, first-day state | On: `editorial_home_enabled` | Close remaining gaps in `docs/visual-parity/TAB-BY-TAB.md` | Licensed photos |
| F-L4 | One Breath conversation: orb, talk or type, read-back, follow-ups, corrections (CB1–CB14) | Partial: `OneBreathConversationScreen.tsx`, internal builds | Finish the missing CB tests. Match `docs/one-breath/SPEC.pdf`, not the prototype, where they differ | Decision D1 on the AI model |
| F-L5 | Hold to seal, "Seal it" voice window, Undo, one-tap option | Partial: `SealRing.tsx`, `confirmationWindow.ts` | Keep the 7-second window. No duplicate seals | None |
| F-L6 | LOCK-IN and the breathing ritual, "Go perform." (tests L1 and L2) | Partial: `MomentPreparationScreen.tsx` | Match the animation and timing | None |
| F-L7 | Quiet, lock-screen card, before-the-Moment card, re-seal when time changes | Partial: Home cards and `quietDelivery.ts` | Add "what changed since you sealed". Live Activity is in the Parking Lot | Platform review |
| F-L8 | Moments: choose type, set up, goal, venue, worlds and weather scenes | Partial: `moments-plan.tsx`, `utils/worldPhoto.ts` | Add the missing Moment types and automatic scenes | Licensed photos |
| F-L9 | Return and Replay: one question, what got in the way | On: `moment-return.tsx`, `moments_learning_enabled` | Restyle and close gaps | None |
| F-L10 | Lessons: approve, edit, dismiss, conflicts, "Don't use it this time" | Partial: member-written lessons only | Add conflict choice and per-plan removal | Learning rules |
| F-L11 | What AFORCE remembers: view, edit, pause, delete, turn off | On: `remembers.tsx` | Add source, scope and usage where missing | None |
| F-L12 | Calendar, spotted Moments | Built, Off: `moments_calendar_enabled` | Ready when approved | Legal + Privacy sign-off |
| F-L13 | Protocols: Recovery, Sleep, Travel | On: `protocols.tsx` | Match the tiles and wording | None |
| F-L14 | Environment: heat, weather, air, bugs, sweat | Built, Off: `environment.tsx`, `environmental_surface_enabled` | Restyle and use real sources only | None |
| F-L15 | Weekly look back, "Your Moments" gallery | On: `weekly-report.tsx`. Gallery partial | Add the private gallery, with no scores or streaks | None |
| F-L16 | Profile, photo, settings, reminders, Quiet hours, languages | On. Five languages are behind flags | Bring older screens up to the current look | Fluent-speaker review |
| F-L17 | How AFORCE works, first-use walkthrough | Missing | Build the member version. The guided investor demo stays internal | None |
| F-L18 | **NEW** Prepare Me: Change Moment, forecast, 1, 5 and 15-minute routines | Missing | Add the routines to Moments. Not a separate Home | Founder choice |
| F-L19 | Offline, mic off, too noisy, unclear word, loading, seal fails | Partial | Test every state in airplane mode | None |
| F-L20 | Large text, small phones, foldables, Android, reduced motion | Partial: `useFoldableState.ts`, `useReducedMotion.ts` | Test on real devices | None |

## Wave 3. Hydration and scanning

| ID | Feature | Repo today | What to do | Gate |
|---|---|---|---|---|
| F-H1 | Personal hydration target | Missing | `HYDRATION-AND-COACHES.md`, Part 1 | Science approval |
| F-H2 | Log a drink: type, amount, Undo, recent list, drink tests D1–D9 | On | D1–D9 follow the repo's current drink rule, not the prototype's credits | None |
| F-H3 | HydroScan v3 "The Drop": barcode, twin scan, ripple, level rise | Partial: `HydroScanFilm.tsx`, flags off | Keep the look exactly. Unknown barcode never guesses | Photo consent (SS-10) |
| F-H4 | Label reader, product facts, AFORCE barcodes | Built, Off: `hydroscan_label_reader_enabled` | Finish the product data | Verified nutrition panels |
| F-H5 | History: Week and Month, HydroState card | On | Uses F-H1 when it's on | None |
| F-H6 | **NEW** Morning check: weight, urine color, thirst, by voice | Partial: `urine-check.tsx` | Add thirst and weight as WUT. One owner for the urine reading, no double counting | Clinical review |
| F-H7 | **NEW** Urine color by camera | Missing | After beta. On-device only, no stored photos, manual chips stay | Clinical + privacy review |
| F-H8 | Heat guidance and sweat calculator | On: `heat.tsx`, `sweat-calculator.tsx` | Feeds the sweat test in F-H1 | None |
| F-H9 | **NEW** GLP-1 support and gentle hydration | Built, Off: `gentle_hydration_mode_enabled` | Extend the existing mode. Don't build a second one | Medical, legal and product approval |

## Wave 4. Connections and travel

| ID | Feature | Repo today | What to do | Gate |
|---|---|---|---|---|
| F-C1 | Devices and apps: honest status for each source | Partial: Health Connect on, others off | Apple Health, Samsung Health and WHOOP first | Token security (SS-03) |
| F-C2 | **NEW** Vital Core: heart, sleep, movement and hydration in one instrument | Missing | Build from connected data. Show missing inputs as missing | Needs F-C1 |
| F-C3 | TravelGate: trip timeline, time zones, leave time, boarding LOCK-IN | Built, Off: `travel_mode_enabled` | Lead with the next preparation action | Beta connection |
| F-C4 | Shop AFORCE | On: `spec_store` | Match the product cards and scan-to-log link | Server entitlements (SS-02) |

## Wave 5. Coaches and membership

| ID | Feature | Repo today | What to do | Gate |
|---|---|---|---|---|
| F-M1 | **NEW** Four AI coaches, performance team, shared memory, handoffs | Missing. Four different personas are locked | `HYDRATION-AND-COACHES.md`, Part 2 | Decisions 2 and 3 below, likeness consent |
| F-M2 | **NEW** One Breath modes: Solo, Coach guided, Live coach | Missing | Part 2 | One Breath spec update |
| F-M3 | **NEW** Coach invitations, weekly ritual summary, session recap | Missing | Part 2 | Notification limits |
| F-M4 | **NEW** Coaching minutes, product code rewards | Missing | The server owns balances and redemption | Store and tax review |
| F-M5 | Plans, upgrade page, entitlements | Partial: `subscription.tsx`, `entitlement.ts` | One set of plan names everywhere | Decision 1 below |

## Wave 6. Circle

Everything here needs F-S6 first. All of it stays off for beta unless you both approve it.

| ID | Feature | Repo today | What to do | Gate |
|---|---|---|---|---|
| F-P1 | People, invites, accept, decline, decide later, what they can see, stop sharing | Built, Off: `circle_membership_enabled`, `circle_sharing_enabled` | Default is nothing shared | F-S6 |
| F-P2 | Send, share, Undo for 5 seconds, sent once (S1–S10) | Partial | Pass all ten Social tests | F-S6 |
| F-P3 | Made it back, live together, past planned time, Moment Card | Partial: `CircleSharedCard.tsx` | "No update" never reads as safe. No location | F-S6 |
| F-P4 | Social Moments and Night Out | Built, Off: `night_out_enabled` | Needs F-S3 and F-S4 | Counsel |
| F-P5 | Team: one breath together, arrival, team goal | Missing | Build on Circle, not a new system | F-S6 |
| F-P6 | Guest link on the mobile web | Missing | Expiring link, no account needed | F-S6 + privacy review |
| F-P7 | Circle Infinity: living Circle, Pulse, Breath, shared goals, Huddle, Cinematic, Time Capsule, rituals, Find Our Time | Missing | The directive says its 54-section Circle brief was never supplied. Add it before building | Founder brief |

## Wave 7. Performance intelligence

| ID | Feature | Repo today | What to do | Gate |
|---|---|---|---|---|
| F-I1 | Concierge: one prompt, one answer, approve every action | Built, Off: `ai_concierge_enabled` | Bookings and messages always wait for approval | AI evaluation |
| F-I2 | Goals and Performance Blueprint | Partial: profile goal only | Set by one sentence, milestones, no invented gains | None |
| F-I3 | Personal Playbook and evidence | Partial: `remembers.tsx`, memory flags off | One memory system with F-L11 | None |
| F-I4 | Sport Moments: flag football, basketball, baseball, softball, pickleball, golf, running, boxing, soccer and more | Partial | Sport details sit inside a Moment. The sport registry stays internal | Coach review |
| F-I5 | Clutch Replay: record, one fix, next plan | Partial: Clutch screens exist, no recording analysis | Record and review first. Add analysis only when accuracy is proven | Accuracy evidence |
| F-I6 | Conflicting signals give one answer | Partial: `decisionGuard.ts` | Safety always wins | None |
| F-I7 | **NEW** Body Twin: tap a region, report how it feels, recovery notes, make your own twin | Missing | Start with a standard figure and member-reported notes | Privacy review for body scans |
| F-I8 | **NEW** Movement replay, record 3 squats | Missing | On-device video. Call it movement, never injury detection | Accuracy evidence |
| F-I9 | **NEW** Cascade: one change updates the whole plan, every change explains itself, Undo | Missing | Build as an event log over existing engines. It never writes scores | Architecture approval |
| F-I10 | **NEW** NEXUS view | Missing | Internal view of F-I9. The directive also uses "NEXUS" for research review, so pick one meaning | Naming |
| F-I11 | **NEW** Performance Age | Built, Off: `performance_age_enabled` | Use the approved definition only. Show missing inputs | Science approval |
| F-I12 | **NEW** "Live a day as them" stories, engine view, guided demos | Internal only | Keep out of the member app | None |

## Wave 8. Private health

Separate consent for each. Never shared with Circle, teams, ads or product suggestions.

| ID | Feature | Repo today | What to do | Gate |
|---|---|---|---|---|
| F-V1 | SkinIA: look, compare, delete | Built, Off, internal only | Appearance only, never a diagnosis | Biometric-law review |
| F-V2 | **NEW** Under-eye and SkinIA changes over time | Missing | Member's own comparison only | Same as F-V1 |
| F-V3 | **NEW** Lab results: import, confirm values, plain view | Missing | Member confirms every value. No interpretation as a diagnosis | Medical, privacy and security review |
| F-V4 | **NEW** Medication: reminders, Compatibility Guard | Missing | Reminders first. Never suggest a dose or change hydration amounts from it | Pharmacist or medical review |
| F-V5 | **NEW** Mind: check-in, 14-day view, lighter day, Mental Recovery Mode, reset before, debrief after, reach out | Missing | Private journal first. Nothing changes unless the member says yes | Clinical review + F-S1 |
| F-V6 | **NEW** AFORCE Read: focus and timing exercises | Missing | A game, not a cognitive test | Claims review |

## Wave 9. Teams and hardware

| ID | Feature | Repo today | What to do | Gate |
|---|---|---|---|---|
| F-T1 | Coach view and team roles | Built, Off: `trainer_board_enabled` | Lead with the team focus, athlete detail one tap deeper | Minors policy |
| F-T2 | Phantom Band: pair, four signals, LOCK-IN on the band, sync | Built, Off: `phantom_wearable_enabled` | Keep "No hardware connected" until test units exist | Hardware |
| F-T3 | Heat and Guardian boundaries for teams | Built, Off: `guardian_*` | Needs the safety layer | Clinical + legal |

---

## Conflicts only you and Julius can settle

Your repo's directive is frozen, and the prototype now goes past it. Claude Code should stop at these.

| # | Prototype | Locked in the repo | My recommendation |
|---|---|---|---|
| 1 | Free, Performance+ [price] or [price]/yr, Elite [price] | OS Core free, OS Performance [price] or [price]/yr, **no other tier** | Launch with the two locked plans. Decide Elite after beta |
| 2 | Coaches Rock, B, Ava, Zen | Coaches Rock, BB, Surge, Sage | Pick one set and record it in the decision log |
| 3 | Live AI coach replies | AI model in One Breath still undecided (D1) | Written lines first |
| 4 | Coffee and other drinks fill the hydration target in full | Coffee is described as partial credit, and today it earns none | Keep "fluid consumed" and "HydroState credit" as separate numbers |
| 5 | Body Twin, Cascade, Mind, labs, medication, Vital Core | Not in the Dec 9 inventory. New architecture waits until after beta | Record each in the decision log before Waves 7 and 8 |

## Prompts for Claude Code

### Step 1. Check the whole map, no code

```text
Read CLAUDE.md, governance/MASTER_DIRECTIVE.md, governance/Claude-Code-Build-Rules.md,
docs/design/apex/PROTOTYPE_INVENTORY.md, then docs/specs/aforce-os-build/FEATURES.md.

Do not change any app code.

1. git fetch and work from origin/main.
2. For every ID in FEATURES.md, check "Repo today" against the code. Give the
   file, the flag, whether it uses real or sample data, and which test proves it.
   Correct any row I have wrong.
3. Open docs/specs/aforce-os-build/prototype/ and list any member feature that
   has no ID. index.html is the main app. apex.js, infinity.js, core.js, tier.js,
   prepare.html, hydro/ and coach/ are its modules.
4. For each ID, mark KEEP, UPGRADE, COMBINE, DEFER or needs a founder decision,
   as the directive defines them.
5. Update PROTOTYPE_INVENTORY.md with the NEW features on a branch, as docs only.
   Do not mark any feature approved.
6. Give me the first five pull requests you recommend, smallest and safest first.

Separate what you confirmed from what you are guessing. Then stop.
```

### Step 2. Build one feature at a time

```text
Build feature [ID] from docs/specs/aforce-os-build/FEATURES.md.

First show me: what exists, the gap, files you will change, the flag, tests,
privacy effects and its gate. If the gate is open, build it behind its flag and
leave the flag off, or stop if the gate says it can't be built yet. Wait for my
approval before coding.

Then: match the prototype's look and wording natively, use no sample data, and
capture before and after screenshots on iOS and Android.

Finish with files changed, exact commands and results, screenshots, and what
still isn't done. Do not merge, deploy or turn on a flag.
```

**Suggested order:** F-S1 and F-S5, then F-H1 (pull request 1 only), then F-L4 to F-L6, F-H3, F-C1 and F-C3. That covers the proposed January scope first.

---

## Appendix. Every prototype screen and where it went


### Main app, 57 screens (`index.html`, `V.*`)

| Feature | Screens |
|---|---|
| F-C1 | `device`, `devices` |
| F-C3 | `travel` |
| F-C4 | `shop` |
| F-H2, F-H5 | `hydration` |
| F-I1 | `concierge` |
| F-I4 | `mbb` |
| F-L10 | `nextplan` |
| F-L11 | `learned` |
| F-L12 | `calendar` |
| F-L13 | `protocols` |
| F-L13, F-H9 | `proto` |
| F-L14 | `env` |
| F-L15 | `gallery` |
| F-L16 | `settings`, `you` |
| F-L17 | `howto` |
| F-L3 | `home`, `homeAmb`, `homeClassic` |
| F-L7 | `lock`, `quiet` |
| F-L8 | `goalset`, `moment`, `moments`, `mset`, `mtype` |
| F-L9 | `replay` |
| F-M5 | `plans` |
| F-P1 | `circle`, `circleEmpty`, `invite1`, `invite2`, `invite3`, `member`, `pending`, `privacy`, `rAccepted`, `rDeclined`, `rEnded`, `rHome`, `rInvite`, `rLater`, `rManage`, `rStopped` |
| F-P3 | `mcard`, `together` |
| F-P5 | `team` |
| F-P6 | `guest` |
| F-S5 | `account` |
| F-S6 | `block`, `blockConfirm`, `blocked`, `removed`, `report`, `reported` |
| F-V1 | `skin` |

### Performance and Circle views, 24 (`apex.js`, `VIEW_OV.*`)

| Feature | Screens |
|---|---|
| F-C3 | `travel` |
| F-H3 | `scan` |
| F-I2 | `goal` |
| F-I4 | `reg` |
| F-I5 | `ana`, `rec` |
| F-L7 | `perf` |
| F-L9 | `reflect`, `ret` |
| F-P5 | `ciTeam` |
| F-P6 | `ciGuest` |
| F-P7 | `ciBr`, `ciBrRecv`, `ciCap`, `ciCine`, `ciGoal`, `ciHud`, `ciPk`, `ciRecv`, `ciSm`, `ciTwin` |
| F-T1 | `coach` |
| F-T2 | `phantom` |
| F-V1 | `skin` |

### Infinity screens, 14 (`infinity.js`)

| Feature | Screens |
|---|---|
| F-I1 | `concierge` |
| F-I10 | `nexus` |
| F-I11 | `age` |
| F-I7 | `body`, `knee`, `make`, `shoulder` |
| F-I8 | `movement`, `sq` |
| F-L16 | `you` |
| F-L3, F-I9 | `today` |
| F-V3 | `health` |
| F-V4 | `meds` |
| F-V5 | `mind` |

### Modules without their own screen name

| Module | Source | Feature |
|---|---|---|
| One Breath conversation, breathing ritual and seal | `index.html` (`opOpen`, `breath`) | F-L4, F-L5, F-L6 |
| Crisis, red flags, impaired driving, emergency directory | `index.html` (SAFETY) | F-S1, F-S2, F-S3 |
| Onboarding, sign in, interrupted states, walkthrough | `index.html` (FIRST LAUNCH) | F-L2, F-L17, F-L19 |
| Opening, 18+ dial | `index.html`, `infinity.js` | F-L1, F-S4 |
| Vital Core, weekly look back | `index.html` | F-C2, F-L15 |
| Cascade strip | `index.html` (CASCADE) | F-I9 |
| Morning check, private health, GLP-1 | `index.html`, `core.js` | F-H6, F-H7, F-V3, F-H9 |
| Under-eye history | `core.js` (EYES) | F-V2 |
| HydroScan, SkinIA, labs scanner | `hydro/index.html` | F-H3, F-H4, F-V1, F-V3 |
| AFORCE Read, Mental Recovery Mode | `infinity.js` | F-V6, F-V5 |
| Live a day as them, engine view, guided demos | `infinity.js`, `apex.js`, `tour.html` | F-I12 |
| Prepare Me | `prepare.html` | F-L18 |
| Plans and gates | `tier.js` | F-M5 |
| Four coaches, One Breath modes, minutes, rewards | `coach/` | F-M1, F-M2, F-M3, F-M4 |
| Playbook, blueprint, conflicting signals | `apex.js` | F-I2, F-I3, F-I6 |

The numbered demos (CB1–CB14, L1–L2, D1–D9, S1–S10) and the 31 flagship and Circle journeys keep the IDs and definitions in `docs/design/apex/PROTOTYPE_INVENTORY.md`.
