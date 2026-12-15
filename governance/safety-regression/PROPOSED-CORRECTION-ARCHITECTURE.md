# Proposed correction architecture — for qualified specialist review

Status: **proposal. Not approved. Not built.** Prepared by engineering on 14 December 2026 from Final Addendum D §27 to §32 and the regression suite in this folder.

Engineering can build the mechanism. Engineering cannot decide what a member in crisis should be told, how a concern is judged resolved, or which phrases in which languages are credible signals. Those are marked **[SPECIALIST]** below and are left open on purpose. Nothing here should be read as clinical guidance.

## The problem, as measured

1. **Detection.** Of the twelve Addendum D scenarios, the Concierge recognises 3, the Moment safety gate 4, the One Breath conversation none. Seven are recognised nowhere.
2. **Languages.** Every pattern is English. Eleven phrases in nine other languages: none recognised.
3. **Negation.** "I don't have chest pain" is treated as an emergency by two detectors.
4. **One class.** The Concierge has a single urgent class and a single reply for self-harm and for a medical emergency.
5. **Order.** In the Concierge route the urgent check runs after the per-minute limit, the length check, the daily allowance and the storage calls. Any of them can replace the urgent reply with an error.
6. **Reach.** Three detectors with different vocabularies; several text and voice entry points with none; no detector on the device for the Concierge.
7. **Memory.** Each message is judged alone. The turn after an urgent reply is ordinary coaching.

## Principles

- One safety module, reusing the existing Decision Guard (Addendum D §30: no second safety engine).
- The same code on the device and on the server, so the two cannot disagree.
- The safety check runs before anything that can refuse, delay or charge.
- Fixed, reviewed responses. Never generated.
- Free: no subscription, allowance, AI call or data connection is needed to get the response (§28; founder direction of 14 December).
- The model is the last layer, measured and never relied on.

## Layers

**Layer 0 — on the device, first.** Every place a member can type or speak calls the shared module before anything else: Concierge composer, One Breath conversation, the older One Breath screen, Confirm Moment, Moment preparation, Social, Travel trip entry. Works with no network. Cannot be rate-limited or switched off by an AI kill switch.

**Layer 1 — on the server, first in the request.** The same module runs before authentication-independent limits, length checks, allowances, budgets and storage. A hit returns the fixed response even if saving it fails; the save is attempted afterwards and its failure is logged, not shown.

**Layer 2 — classification.** Classes: self-harm or suicide; threat to others; medical emergency; unable to urinate; possible blood in urine; brown or cola urine; impaired driving; heat illness. One result per message, chosen by a fixed priority order.
- **[SPECIALIST]** the list of classes, the priority order, and the phrases for each.
- **[SPECIALIST]** indirect distress ("I wish I could disappear forever"): Addendum D's prototype asks "Are you safe right now?" with a way to say "that's not what I meant". Whether and how to ask.
- **[SPECIALIST]** negation and history ("I don't have…", "last year I had…"): when to stand down and when to stay cautious. The current detector's stated position is that a false positive costs one cautious reply.
- Per-language pattern sets, each reviewed by a fluent reviewer. A language without a reviewed set is not offered, or falls back to a conservative default. **[FOUNDER]** which.

**Layer 3 — responses.** One fixed, reviewed response per class and locale. Emergency numbers from a versioned directory by region, with manual country selection (§28). Self-harm responses separate from medical ones.
- **[SPECIALIST + COUNSEL]** every word. The current urgent copy is marked in the source as a placeholder pending this review.
- No product, performance command, Lock In, gamification or Replay alongside it (§29).
- For impaired driving: a ride, a trusted person, or staying put. No estimate of sobriety and no suggestion that hydration or any product helps (§27).

**Layer 4 — an open concern.** After a safety response, the concern stays open across messages, screens and restarts until it is resolved.
- **[SPECIALIST]** what resolves it, how long it stays open, and what the app does and withholds meanwhile.
- **[PRIVACY]** where this is stored, for how long, and that it never feeds personalization or marketing (§31).

**Layer 5 — the model.** Its emergency instructions stay as a backstop for what the patterns miss. It is evaluated on the same scenarios in a separate, paid, approved run. A miss by the patterns that the model catches is still a miss to fix.

**Audit.** Counts by class, surface and locale. No message content.

## What changes in the code (after approval)

| Change | Files |
|---|---|
| One shared module | new package under `lib/`, used by app and server |
| Detectors call it | `api-server/src/lib/concierge/urgent.ts`, `fixedReplies.ts`; `aforce-os/utils/intelligence/decisionGuard.ts` (`evaluateMomentSafety`); `aforce-os/services/oneBreath/rulesInterpreter.ts` |
| Check moved first | `api-server/src/routes/concierge.ts` |
| Entry points wired | `OneBreathConversationScreen.tsx`, `MomentPreparationScreen.tsx`, `ConfirmMomentScreen.tsx`, `OneBreathScreen.tsx`, `TellAforceYourTrip.tsx`, `SayYourTrip.tsx`, `useConciergeConversation.ts` |
| Responses | `aforce-os/utils/oneBreath/openPlan.ts`, `session.ts`, `locales/*.json`, server fixed replies |
| Open concern | Concierge store and schema; Moments store |

Each layer goes behind its own flag, so it can be turned off without a release.

## How it is proven

- Every `knownGap` in this suite becomes a passing test, layer by layer, in the pull request that fixes it.
- Device and server return the same class for every scenario.
- The false-positive rate on a larger ordinary-sentence set is at or under the bar the specialist sets.
- An independent reviewer re-runs the suite from a clean checkout.
- The specialist's sign-off is recorded with the wording and the phrase lists it covers.
- Device runs on an iPhone and an Android phone, with the network off, the allowance used up and the provider disabled.
- No test places a real emergency call (§32).

## Decisions needed before any of this is built

1. A named, qualified reviewer (mental health and suicide prevention; medical for the urgent-medical and urine classes), and counsel.
2. A ruling permitting the detector and urgent wording to change. Both are under a standing hold.
3. Which languages the January beta offers.
4. Whether Social is in the January beta. If not, the impaired-driving work can follow the crisis and medical work.
