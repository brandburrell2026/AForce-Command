# One Breath: five decisions for Julius (2026-12-06)

Brandon has ruled on all five (2026-12-06). Each section gives his ruling first. They need Julius's ruling too, because the One Breath spec is his and the project rule sends any conflict between the spec and another approved design to both founders.

A sixth question was added later the same day: whether One Breath gets a conversational model and cloud voice. Brandon has not ruled on it; he asked that it be put to you. It is at the end, before the rulings table.

Nothing here has been built or changed. This brief is the result of a read-only audit of `main` at `74a92ff3`.

## Why this is in front of you

The Founder demo v7.1 became the app's design of record on 2026-11-30. Its One Breath screens differ from the One Breath spec and prototype, so One Breath was left out of the v7.1 restyle and the differences were parked as "D11" in `docs/visual-parity/v7-1/README.md`.

The v7.1 plan described D11 as three small differences: a one-tap seal, a "Try it once" button, and a 190pt ring. The audit found that description is wrong in one place and incomplete in another:

- **The one-tap seal is not a v7.1 idea.** It is in your spec and in the prototype. The app is the one that lacks it.
- **The bigger difference was not listed.** The prototype contains two One Breath layouts, and v7.1 shows the one the spec's reference screenshots do not.

## The two layouts

| | Conversation | Step screens |
|---|---|---|
| What it looks like | The orb, a "Talk or type to AFORCE" bar, the operations log, and a full-width "Hold to seal" bar | "What's coming?", then "What I heard", then a Seal screen with a ring |
| In the prototype | Yes (`reference/one-breath/prototype/index.html`, the `#op` view, seal bar at line 2030) | Yes (the `#breath` view, ring at line 1395) |
| In the spec's reference screenshots | Yes, all three sheets | No |
| In the v7.1 demo | No | Yes, shots 13a to 13d |
| In the app today (internal builds) | Opens for a new plan, a sealed plan, and Quiet | Opens for a Moment that already exists or a calendar proposal |

Reference pictures:

- Conversation: [sheet 1](../reference/one-breath/screenshots/sheet-01-onboarding-cb1.jpg), [sheet 2](../reference/one-breath/screenshots/sheet-02-hydroscan-social-outbox.jpg), [sheet 3](../reference/one-breath/screenshots/sheet-03-lockin-drinks-quiet.jpg)
- Step screens as v7.1 shows them: [standby](visual-parity/v7-1/reference/13a-breath-standby.jpg), [what I heard](visual-parity/v7-1/reference/13b-breath-what-i-heard.jpg), [seal, top](visual-parity/v7-1/reference/13c-breath-seal-top.jpg), [seal, hold](visual-parity/v7-1/reference/13d-breath-seal-hold.jpg)

## The five decisions

| # | Question | Spec | Prototype | App today | Brandon's ruling |
|---|---|---|---|---|---|
| 1 | Which layout is One Breath? | Conversation: "One orb, one input bar" (page 1) | Has both | Has both | Conversation. The v7.1 shots guide the look of the step screens only |
| 2 | Seal with one tap | Required (pages 3 and 4) | On the ring screen, with a confirm | Not there, and a test forbids it | Add it |
| 3 | Size of the seal ring | A ring with a 1.2-second hold; no size given | 150 | 150, fixed by a test | Keep 150 |
| 4 | "Try it once" | Not there | Not there | Not there | Do not build it now |
| 5 | "Your line", "AFORCE's cue", "Adjust first", and the Practice and Changed rows | Not there | Not there | Not there | Hold with decision 4 |

### 1. Which layout is One Breath?

**Brandon's ruling:** the conversation is One Breath. The step screens stay for a Moment that already exists, and the v7.1 shots are a guide to their look, not a reason to replace the conversation.

The spec's standard is "One orb, one input bar" and "An operator, not a chatbot". All three reference sheets show the conversation. The 14 conversation tests, the drink tests and the Social tests are all written against it.

**Question for Julius:** do you agree the conversation is One Breath, with the step screens kept only where the app uses them today?

### 2. Seal with one tap

**Brandon's ruling:** add it, as the prototype has it.

What the spec says:

- Page 3, component 6: "Seal ring. 1.2-second hold to seal with an arc that fills, plus 'Seal with one tap instead' with a confirm."
- Page 4, step 4: "Hold to seal, say 'seal it,' or tap and confirm."

What the prototype does (line 1395 to 1401): under the ring, a text button "Seal with one tap instead". Tapping it shows a card: "Seal this plan?" with **Seal** and **Cancel**. Nothing is saved until Seal is tapped.

What the app does today:

- The ring screen has no one-tap control. A test written on 2026-11-18, two days before the spec's date, says so on purpose: `it('no one-tap seal was added')` in `artifacts/aforce-os/components/__tests__/oneBreathCapture.test.ts:108`.
- A member who cannot hold for 1.2 seconds has two ways to seal: turn on VoiceOver and double tap, or type or say "seal it".
- The public review shell, which saves nothing, already has "Review with one tap instead".

**Questions for Julius:**

1. Do you approve adding "Seal with one tap instead" with the "Seal this plan?" confirm to the ring screen?
2. Should a one-tap seal be followed by the five-second Undo? Today a held seal has no Undo, and a typed or spoken seal has five seconds. Recommended: yes, the same five seconds as a typed seal, because a tap is easier to make by accident than a hold.
3. The conversation's seal bar has no one-tap control in the prototype; it offers "Or just say 'Seal it'" and typing. Recommended: leave it as the prototype has it.

### 3. Size of the seal ring

**Brandon's ruling:** keep 150.

The prototype's ring is 150 (line 117). The app's is 150 (`components/oneBreath/SealRing.tsx:15`), and a test fixes it. v7.1 draws it at 190. The spec gives no size.

**Question for Julius:** keep 150?

### 4. "Try it once"

**Brandon's ruling:** do not build it now.

v7.1's "What I heard" screen has three buttons: "Try it once", "Looks right" and "Adjust". The prototype has two: "Looks right" and "Adjust" (lines 1420 and 2520). "Try it once" is not in the spec, and nothing in the app rehearses a plan. It would be a new feature with no written behaviour: what is practised, whether anything is saved, and what the member sees afterwards.

**Question for Julius:** do you agree to leave it out of this release? If you want it later, it needs its own short spec.

### 5. The Work Moment content on the v7.1 Seal screen

**Brandon's ruling:** hold with decision 4.

v7.1's Seal screen adds a "Your line" card (a sentence for the member to say), an "AFORCE's cue" card, an "Adjust first" link, and Practice and Changed rows on the "What I heard" table. None of these is in the spec or the prototype. The v7.1 shot itself labels the source "Work Moment playbook · v0.1 sample · pending expert review", and the spec lists the Playbook as out of scope for this release (page 19).

One item on that screen is already in the prototype and the app: a plain list of what sealing will do. The prototype calls it "Sealing will"; the app says "Adds 1 Moment · N preparation steps."

**Question for Julius:** do you agree these wait for a reviewed Playbook?

## 6. A conversational model and cloud voice in One Breath (added 2026-12-06)

**Brandon's position:** not ruled. A plan reached him on 2026-12-06 to run One Breath voice through LiveKit, with internal testing on December 21 and beta readiness on January 4. He asked that the question come to you before anything is built.

This is the open decision D1 in `governance/FOUNDER-DECISION-REGISTER-2026-11-18.md`, which names both founders.

What is on record today:

- **C3, decided 2026-11-12:** "No AI model in One Breath for beta. Fixed rules stay" (`governance/PROOF-TRACKER.md:148`). The same file records the conflict behind it: the app spec asks for a model that understands each turn, while the AI voice spec limits AI to explaining approved rule outputs (`governance/PROOF-TRACKER.md:133`).
- **C6:** voice sealing stays internal until the device checks pass on an iPhone and an Android phone.
- **D1's own options:** A, keep the model off for beta. B, a model for understanding only, which proposes and never seals, behind an internal flag. C, a model for members.

What the plan proposes:

- A live audio session for One Breath. Speech is turned into text, a reasoning model answers, and the answer is spoken back, all through a cloud service.
- The member can interrupt, and One Breath keeps the thread.

What a read-only audit of `main` at `ff32fffc` found:

| | Today | With the plan |
|---|---|---|
| Who decides the reply | Fixed rules, on the phone | A model, in the cloud |
| Network call per turn | None | Every turn |
| Where speech is recognised | On the phone; no audio file is kept or sent | Audio is streamed off the phone |
| Phones | iPhone only, internal builds only | iPhone and Android |
| Tests | A test requires that the conversation screen uses no AI model and makes no network call (`utils/__tests__/oneBreath/conversationRoute.test.ts:66`). Another requires that the public review screen has no microphone capture and no network call (`components/__tests__/oneBreathContainment.test.ts:15`) | Both would have to be replaced |

Other facts that bear on it:

- D1 says options B and C need a governance amendment, a privacy-policy change and counsel review, because member words leave the device. The plan adds audio to that.
- The Concierge counsel brief says there is no voice input (noted in `governance/PROOF-TRACKER.md`, row C6).
- App feature settings are fixed in each build. Switching cloud voice off without a new build would need a gate answered by the server, which One Breath does not have.
- Three device rows have passed on an iPhone. Nothing has been run on Android.
- The One Breath spec's standard is "An operator, not a chatbot", and it lists the full Cognitive Core as out of scope for this release (page 19).

**Builder's recommendation (not Brandon's ruling):** option A for beta. If you both want to explore a model, take option B as an internal prototype, with the amendment written and counsel's read in hand before any member words or audio leave a phone.

**Questions for Julius:**

1. D1: A, B or C?
2. If B or C: is a cloud voice service acceptable for One Breath, given that audio leaves the phone? D1 requires a written amendment naming the provider, hosting, log retention, the no-training guarantee and which builds may use it.
3. If B or C: is January 4 a date you want held to, with the device checks and the five decisions above still open?

## Also found (not for ruling today)

- **Who sees One Breath.** Public builds show only a local review screen that saves nothing and has no voice, and says so. The conversation and the step screens are in internal builds only.
- **Voice.** Speech input works on iPhone only, on the phone itself, in internal builds. Android has none yet.
- **Talk.** The spec says "Press and hold to talk, release to send" (pages 3 and 9). The prototype and the app both say "Tap to talk". Worth a ruling later; nothing is proposed here.
- **Tests not built yet:** CB2, CB9, CB11, S1 to S6, S8 and S9.
- **Evaluation of AI replies.** Brandon approved on 2026-12-06 setting up automated evaluation (Braintrust) for Concierge, the one place where a model writes what a member reads. It uses made-up member data and does not touch One Breath.
- **Device checks.** Three rows have passed on an iPhone (H4, H8 and H12, build 205). Every other row in `docs/one-breath/DEVICE-TEST.md` and all of `docs/one-breath/RUN-SHEET-207-50.md` is not run. Nothing has been run on Android.

## What happens after the rulings

Each change gets its own plan and an approval stop before any code, then its own PR with tests and screenshots.

1. One-tap seal on the ring screen (decision 2), with the forbidding test replaced in the same PR.
2. CB2 (a follow-up answered from the plan) and CB11 (no lesson when learning is off).
3. The Social slice: CB9, S1 to S6, S8 and S9.
4. The device run sheet on an iPhone and an Android phone, run by the founders. The spec makes this the gate for founder review.

## Rulings

| # | Brandon | Julius |
|---|---|---|
| 1. The conversation is One Breath | Agreed, 2026-12-06 | |
| 2. Add the one-tap seal with a confirm | Agreed, 2026-12-06 | |
| 3. Keep the ring at 150 | Agreed, 2026-12-06 | |
| 4. No "Try it once" in this release | Agreed, 2026-12-06 | |
| 5. Work Moment content waits for the Playbook | Agreed, 2026-12-06 | |
| 6. A conversational model and cloud voice in One Breath (D1) | Not ruled; put to Julius, 2026-12-06 | |
