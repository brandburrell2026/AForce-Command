# Prototype Inventory — Everything Agreed in the Prototype
v1.3 · 9 December 2026 · prototype version 1796874480-e593

Everything built and demonstrated in the approved prototype, with **where it lands** (beta or a later phase) and **what it connects to** in Brandon's repository.

Status in production for every row: **NOT VERIFIED** until Claude Code maps it in Phase 0 (build exists / partial / missing) and the matching acceptance test passes on a real build.

**Build rule (v1.4.0):** reproduce the prototype's look, motion and flow faithfully with native production components (React Native, Skia, Reanimated). Never port its HTML/JS, its simulations, sample data, reviewer controls or demo audio into the app. File list and eligibility: [prototype manifest](../../../reference/apex-prototype/PROTOTYPE_MANIFEST.csv).

Simulated in the prototype and never production evidence: permissions, delivery, outbox, offline sync, language understanding (rule-based), camera, wearables, Phantom, calendar, voice output, and all replies from other people.

## 1. Signature experiences
Specified in full in [signature experiences](SIGNATURE_EXPERIENCES.md).

| Experience | Lands | Repository anchor |
|---|---|---|
| One Breath operator: orb, bezel, states, transcript, operations flow, plan card, hold to seal, confirmation window | **Beta** | MomentPreparationScreen.tsx, oneBreathDraft.ts, SealRing.tsx, confirmationWindow.ts |
| HydroScan v3 "The Drop": twin scan, drop, ripple, level rise | **Beta** (camera recognition limited to barcode, label and manual; see weak spots) | HydrationScanScreenV2.tsx, SmartCaptureModal.tsx, drinkRoute.ts, intake.ts |
| Opening sequence (3 frames) | **Beta** | OpeningSequence.tsx, AFMark.tsx |

## 2. One Breath, LOCK-IN, HydroScan and Social demos (35)

| Demo | Definition | Lands |
|---|---|---|
| CB1 | Multi-turn workout → plan → "Can I go at 7 instead?" → seal it | Beta (Track A) |
| CB2 | Follow-up from context (no repeat) | Beta (Track A) · repo: test not built yet |
| CB3 | Ambiguous time → one question, no plan | Beta (Track A) |
| CB4 | Correction "No, Saturday" keeps What I heard | Beta (Track A) |
| CB5 | "How am I doing?" estimate + source | Beta (Track A) |
| CB6 | 12 oz coffee logged, partial credit pending | Beta (Track A) |
| CB7 | Outside playbooks → honest limit | Beta (Track A) |
| CB8 | Topic change, plan stays pending | Beta (Track A) |
| CB9 | Send: read-back, "send it", 5 s Undo | Beta (Track A) · repo: test not built yet |
| CB10 | Model unreachable → words kept, nothing saved | Beta (Track A) |
| CB11 | Learning off → no lesson | Beta (Track A) · repo: test not built yet |
| CB12 | Voice input (simulated) → same plan as text | Beta (Track A) |
| CB13 | Duplicate "seal it" → already sealed | Beta (Track A) |
| CB14 | Safety mention → timing-only, no coaching | Beta (Track A) |
| L1 | "Lock me in" with no Moment starting → not started | Beta (Track A) |
| L2 | Moment starting now → "Lock me in" → Lock In | Beta (Track A) |
| D1 | Scan LMNT → Log → full credit | Beta (Track A) |
| D2 | Scan Gatorade → Log → credit pending | Beta (Track A) |
| D3 | Scan, then close → nothing logged | Beta (Track A) |
| D4 | "Had an LMNT" → asks amount → logged | Beta (Track A) |
| D5 | "Drank a 20 oz Gatorade" → logged with Undo | Beta (Track A) |
| D6 | Unknown barcode → no guess, pick a category | Beta (Track A) |
| D7 | "Had a 12 oz Celsius" → partial credit pending | Beta (Track A) |
| D8 | Log tapped twice → one log | Beta (Track A) |
| D9 | "Had two beers" → not counted outside Social | Beta (Track A) |
| S1 | Message → "send it" → sent once after 5 s | Beta if U4 = yes; else flagged |
| S2 | Message → Undo inside 5 s → nothing sent | Beta if U4 = yes; else flagged |
| S3 | After delivery → no Undo, correction only | Beta if U4 = yes; else flagged |
| S4 | Share a plan → only the plan is shared | Beta if U4 = yes; else flagged |
| S5 | New invite → accept, decline or decide later | Beta if U4 = yes; else flagged |
| S6 | "Made it back" sent by the member | Beta if U4 = yes; else flagged |
| S7 | No "Made it back" → nothing implies arrival | Beta if U4 = yes; else flagged |
| S8 | Connection drops in the outbox → not sent twice | Beta if U4 = yes; else flagged |
| S9 | Remove someone → access ends, Undo while allowed | Beta if U4 = yes; else flagged |
| S10 | Dinner with drinks → Social Moment | Beta if U4 = yes; else flagged |

## 3. Member app screens in the prototype (35)

Each one is covered by repo App Spec v1.8.2 and its Appendices A–G. Where a screen is out of beta scope, it stays behind a flag.

| Screen | Lands |
|---|---|
| With people | Phase 7 |
| Pending invite | Phase 7 |
| Member detail | Phase 7 |
| Privacy | Beta (confirm in Phase 0) |
| Start a Moment | Beta (confirm in Phase 0) |
| Walkthrough · workout loop | Beta (confirm in Phase 0) |
| During · Quiet | Beta (confirm in Phase 0) |
| App restart · plan restored | Beta (confirm in Phase 0) |
| How AFORCE works · member demo | Beta (confirm in Phase 0) |
| Free / Upgrade preview | Beta as "no billing" preview; billing after U11 |
| Devices and apps | Beta (confirm in Phase 0) |
| Shop AFORCE | Feb commercial launch (store), with server entitlements (SS-02) |
| Replay · dinner | Beta (confirm in Phase 0) |
| Prepare better · dinner | Beta (confirm in Phase 0) |
| Lessons conflict | Beta (confirm in Phase 0) |
| What AFORCE remembers | Beta (confirm in Phase 0) |
| HydroScan shortcut | Beta (confirm in Phase 0) |
| Offline | Beta (confirm in Phase 0) |
| Too noisy | Beta (confirm in Phase 0) |
| Team · one breath together | Phase 7 (Circle/team) |
| Moment Card | Beta (confirm in Phase 0) |
| Your Moments | Beta (confirm in Phase 0) |
| Live together | Phase 7 |
| Past planned time | Beta (confirm in Phase 0) |
| Remove + undo | Beta (confirm in Phase 0) |
| Block / report | **Required before any Circle sharing (SS-08)** |
| Back to Julius's phone | Phase 7 (Moment Link) |
| Protocols · Recovery, Sleep, Travel | Beta (confirm in Phase 0) |
| Calendar · all Moments | Beta (confirm in Phase 0) |
| Environment · weather, heat, bugs, sweat | Beta (confirm in Phase 0) |
| Travel · trip timeline | Beta (TravelGate connection) |
| Concierge · one prompt, one answer | Phase 6; Braintrust eval approved 6 Dec |
| SkinIA · internal only | Internal only; Phase 6 after biometric safeguards |
| Settings · notifications, Quiet, basics | Beta (confirm in Phase 0) |
| Account · download data | **Beta: required (SS-04)** |

## 4. Project Apex flagship journeys (15)

The long-term vision. Each runs end to end in the prototype with simulated engines. They land in the phases shown.

| Journey | Shows | Phase |
|---|---|---|
| Baseball · consistent hitter | Goal → Moment → seal → LOCK-IN → recording → lesson → better prep | 5–6 |
| Softball · weekend tournament | Three games, heat, competition-quiet, between-game recovery | 5–7 |
| Basketball · shooting consistency | Blueprint, recovery + hydration context, recorded evidence | 5–6 |
| Pickleball · win the local tournament | Compete vs. just-for-fun, HydroScan after, Replay | 7 |
| Golf · lower the handicap | Pre-shot routine lesson; no invented handicap gains | 5–7 |
| Endurance · first half marathon | Milestones, phone-GPS metrics, Guardian boundaries | 5 |
| Business · two-call test | Speak a Moment, change the time, exact seal consequences | 4–6 |
| Business + travel · London | TravelGate, time zones, Concierge proposals, rehearsal | Beta connection, then 6 |
| No wearable | Phone only, member-reported context, still useful | 5 |
| Conflicting intelligence | Clutch vs. Guardian → Decision Guard → one answer | 3 |
| Provider failure | AI down: truthful states, fallback, nothing duplicated | 3 (resilience) |
| HydroScan | Confident, uncertain, unknown barcode, alcohol | Beta |
| SkinIA | Readiness, demo mesh, one observation, compare, privacy | 6 (internal until safeguards) |
| Coach and team | Role-based access, coach vs. AI notes | 8 |
| Phantom Band · phone-free Moment | Pair, four signals, LOCK-IN on the band, disconnect, sync | 8 |

## 5. Circle Infinity journeys (16)

Phase 7. Advanced Circle stays behind flags until U1 (54-section directive), SS-06 (default share posture) and SS-08 (block and report) are closed.

| Journey | Shows |
|---|---|
| Living relationship interface | Orbit, Pulse, My People · Our Moments · Our Memories |
| Baseball team prepares together | Shared objective, private cue, Ready check-in |
| Marathon · Shared Ambition | Two plans, one goal, milestones only |
| Voice Time Capsule | Record → schedule → revalidate → deliver → open |
| One sentence → pickleball Moment | "Get my friends together for pickleball Saturday" |
| Circle Pulse | Only meaningful items · quiet state |
| Family ritual | Skip, reschedule, calendars via Concierge |
| Circle Huddle | Labelled AI, consent-gated recording |
| Circle Cinematic | Consent, withdrawal, no fabrication |
| Shared memories | Approve, correct, revoke, use in prep |
| Phantom Band in Circle | Team LOCK-IN on existing signal |
| Moment Link guest | Non-member joins from mobile web |
| Permission management | What each person sees · scores locked |
| Invitation declining | No reason asked, no reminders |
| Blocking and revocation | Block, report, removal with 9-second Undo |
| Offline and failed delivery | Outbox sends once · revoked never reappears |

## 6. Apex engine views

Today · Ambition · Playbook · Evidence · Circle · HydroScan · SkinIA · TravelGate · Clutch recording · Phantom · Coach · Sport registry · Guardian · Recovery · Reflect and Return. These are reference designs for Phases 3–8.

Two of them belong in reviewer builds only, not the member app: the Cognitive Core reviewer view and the Sport Intelligence Registry (screenshot C22). See [visual reference map](VISUAL_REFERENCE_MAP.md).
## 7. Added to the prototype after 9 December (NEW)

Prototype version 1797995768-f9e6, published 22 December 2026. Source and feature map: [build package](../../specs/aforce-os-build/FEATURES.md). Code check of 24 December: [Step 1 audit](../../specs/aforce-os-build/STEP-1-AUDIT.md).

**None of these is approved.** Each is recorded here so it has a disposition (M7). Anything that needs new architecture waits in the Parking Lot until after beta (M6). "Repo" is what the 24 December code check found on `origin/main`; nothing was run on a device.

| ID | Feature | Repo (24 Dec) | Proposed disposition (M9) | Open before any build |
|---|---|---|---|---|
| F-L18 | Prepare Me: Change Moment, forecast, 1, 5 and 15-minute routines | Missing | DEFER | Founder choice |
| F-H1 | Personal hydration target (range, not a flat 96 oz) | Missing | UPGRADE | Science approval; RA-N9 overdrinking rule; HydroState connection is a separate decision |
| F-H6 | Morning check: weight, urine colour, thirst, by voice | Partial: urine colour and symptoms only | UPGRADE | Clinical review |
| F-H7 | Urine colour by camera | Missing | DEFER | Clinical and privacy review |
| F-H9 | GLP-1 support | Gentle hydration mode exists, flag off | COMBINE with the existing mode | Medical, legal and product approval |
| F-C2 | Vital Core | Missing | DEFER (new architecture) | Decision log entry |
| F-M1 | Four AI coaches (Rock, B, Ava, Zen), team, shared memory, handoffs | Missing. Rock, BB, Surge and Sage exist in code as voices and Concierge tones | Founder decision | Conflicts with M4 locked coaches; D1; likeness consent |
| F-M2 | One Breath modes: Solo, Coach guided, Live coach | Missing | Founder decision | D1; One Breath spec update |
| F-M3 | Coach invitations, weekly ritual summary, session recap | Missing | DEFER | Notification limits |
| F-M4 | Coaching minutes, product code rewards | Missing | DEFER | Store and tax review |
| F-M5 | Plans: Free, Performance+, Elite | Partial; code, prototype and directive each use different plan names | Founder decision | Conflicts with M4 locked membership |
| F-I7 | Body Twin | Missing | DEFER (new architecture) | Privacy review for body scans |
| F-I8 | Movement replay, record 3 squats | Missing | DEFER | Accuracy evidence |
| F-I9 | Cascade: one change updates the plan, with Undo | Missing | DEFER; REUSE the command-event ledger | Architecture approval |
| F-I10 | NEXUS view | Missing | Founder decision | "NEXUS" already names the engineering system (M1) |
| F-I11 | Performance Age | On in the weekly report; its flag is read by no code | Founder decision | Science approval is recorded as pending while the feature is live |
| F-I12 | "Live a day as them", engine view, guided demos | Internal only | KEEP internal | None |
| F-V2 | Under-eye and SkinIA changes over time | Missing | Founder decision | Conflicts with two test-locked SkinIA rules: under-eye observation prohibited, images never stored |
| F-V3 | Lab results | Missing | DEFER (new architecture) | Medical, privacy and security review |
| F-V4 | Medication reminders, Compatibility Guard | Missing | DEFER (new architecture) | Pharmacist or medical review |
| F-V5 | Mind: check-in, lighter day, Mental Recovery Mode | Missing | DEFER (new architecture) | Clinical review; crisis support first |
| F-V6 | AFORCE Read | Missing | DEFER | Claims review |

### Seen in the prototype with no feature ID yet

Listed so they are not lost. Not scoped, not approved. The list is a floor: the largest prototype files were swept by keyword, not read line by line.

Circle Faceoff challenges · Pause and Echo warm-up before a Moment · Moment intention note · lock-screen cards and "Hide details on lock screen" · profile pronouns, birthday note and body details · "Your first week" checklist · marketing opt-in and launch-updates signup · hair-loss private capture · ride-app links with saved Home · private health summary · Circle encouragement requests · Our Memories · coach performance report · coach notification types · free video trial and bonus minutes · member product discount, annual toggle and Restore purchases · HydroScan moment-fit insight, daily nutrient totals and side-by-side compare · two-week experiment · nudge and cheer · medication caregiver access.

The 22 December package does not include the prototype's `hydro/skin/`, `hydro/lab/` or `hydro/precision/` folders, so SkinIA, labs, Eye Check, Light Lab, the Faceoff games and Pause have no source in the repository.
