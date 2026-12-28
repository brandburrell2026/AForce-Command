# Beta Sprint 005: One Breath, the five scenarios still marked not built

Base: pull request #1469 at `fbdeaf96` (Sprint 004), not merged. Branch: `claude/upbeat-curie-8caho3`. Date: 2026-12-28.

Everything here was done offline with synthetic local data. Nothing was built, deployed, merged or switched on. No pull request was opened. No production system, database, migration, secret, flag, workflow or live service was touched, and no earlier branch was changed. No test that needs DNS, Docker or a real service was run.

**Result: 1 of the 5 is built and its marker is off (CB2). 4 stay marked (CB11, S5, S6, S9), each because its script cannot be met without breaking a rule or inventing an owner.** For those four, what must never happen is now pinned by tests. Social is still off. One Breath is still not device-verified, and M64 is still FAIL for the reasons in `SPRINT003-SAFETY.md`.

## The five

| Scenario | Now | What was done |
|---|---|---|
| CB2: "When should I leave the house?" | **Built** | Answers with the plan's own time and its source, and says the travel time is not known. No time to leave is stated |
| CB11: learning off, Replay creates no lesson | Marked | The script taps Replay straight after sealing a future Moment. The spec forbids that. Learning-off is now verified where Replay really happens: after the Moment ends |
| S5: an invite can be accepted, declined or left | Marked | No Circle owner is connected to the session. Tests pin that an invite tap, and any answer to it, asks nothing of anyone |
| S6: "Made it back" is sent because the member said it | Marked | The script wants one utterance to send. Tests pin that it sends nothing and claims nothing, with or without a following "send it" |
| S9: removing someone ends access at once | Marked | No owner can remove anyone. Tests pin that remove and block, tapped or spoken, revoke nothing and never read as done |

## Decisions made in this sprint

1. **CB2 answers with what is known and names what is not.** The reply is "Morning lift is Fri, Nov 20 at 6:30 AM. I don't know your travel time, so I can't say when to leave." The time carries its source ("your plan, not sealed yet"), and the reply lists `travel time` as unknown. This is option 2 of the Sprint 004 decision list.
2. **CB2 answers only about the plan being made in this conversation.** With no plan waiting, or a plan still missing its day or time, the member gets the existing honest limit. Upcoming Moments are not used to answer, so an existing release gate stays as written.
3. **Only "when should I leave" is answered.** "Prepare me", "how do I prep" and "first step" still have no reviewed answer and are unchanged.
4. **CB11 keeps its marker.** The spec says a future Moment never triggers Replay at sealing time. Making the script pass would break that rule. The script, not the rule, needs to change.
5. **S6 keeps its marker and sends nothing.** A confirmation step was not added, because that changes what "Made it back" replies and an existing gate pins that reply. It is the safe state until the founders decide.
6. **S5 and S9 were not given buttons or flows.** With no owner, any accept, decline or remove would be a result that did not happen.
7. **One screen fix.** If a rule reached the lessons service while learning was off, the screen said "That did not save. Try again." Trying again cannot work. The rule box now closes and Replay shows its existing line, "Learning is off, so Replay saves notes only."

## What changed

- `utils/oneBreath/session.ts`: the CB2 answer, one new line of member wording (`travelTimeUnknown`), and an `unknown` list on a reply. Nothing else in the session behaves differently.
- `utils/oneBreath/replayItems.ts` and `components/oneBreath/OneBreathConversationScreen.tsx`: decision 7.
- `utils/__tests__/oneBreath/conversation.test.ts`: `it.fails` became `it` on CB2. The test body is untouched. The header now lists CB2 as built.
- New tests: `utils/__tests__/oneBreath/sprint005.test.ts` (33) and `services/__tests__/oneBreath/sprint005Owners.test.ts` (12).

**No existing test was changed, loosened or removed, apart from the CB2 marker.** The two release gates in `session.test.ts` are as they were.

**Nothing a member can reach has changed except the CB2 answer and decision 7.** The only screen that runs the session still passes `social: false`.

## What the new tests pin

**CB2**
- The only clock time in the answer is the plan's own. No "leave at", "leave by" or minutes.
- Asking changes nothing. The plan still waits, and "seal it" saves it once.
- Spoken and typed give the same answer. Inside Social it writes nothing.
- A surgery mention keeps its clinician line, and the leave answer repeats no health detail.

**CB11**
- Replay or lesson taps straight after a seal do nothing, with learning on or off.
- No phrase in the tuning or held-out sets makes the session ask for a lesson.
- Replay asks nothing until the Moment has been returned from. A Replay answer on a Moment not yet returned from is refused.
- After the Moment ends with learning off: the answer is saved as a note, no rule is offered, and the lessons service keeps and writes nothing. A control test shows the same rule is kept with learning on.

**S6**
- "Made it back", typed or spoken, followed by "send it", "yes", "share it", a tap or eight hours: no request to any owner and no word that implies arrival.
- It cannot ride on a message. A read-back it interrupts is dropped. A message already approved goes once, as approved, and nothing else goes.

**S5 and S9**
- Invite, accept, decline, decide later, remove, block, confirm and undo taps do nothing, offer no buttons and no Undo, and leave the session exactly as it was.
- The same in words. Nothing reads as accepted, removed or blocked.
- A removal tap never cancels, sends or recalls a message, and never takes back a share.

**With Social forced on**, which no screen does, the controller asks no owner for anything and shows no step for any of S5, S6 or S9. A message approved there still ends as "Not sent".

## Commands and results

Run from the repository root after `pnpm install --frozen-lockfile --ignore-scripts`.

| Command | Result |
|---|---|
| `npx vitest run artifacts/aforce-os/utils/__tests__/oneBreath artifacts/aforce-os/services/__tests__/oneBreath` before any change | 483 passed, 5 expected-fail |
| Same, after | 529 passed, 4 expected-fail (CB11, S5, S6, S9) |
| `npx vitest run --exclude '**/clerkInstancePairing.test.ts' --exclude '**/__integration__/**' --exclude '**/node_modules/**'` (whole repository) | 14,478 passed, 0 failed, 93 expected-fail, 364 skipped |
| `pnpm run typecheck:libs`, then `tsc --noEmit` in `artifacts/aforce-os` | clean |

Left out: `clerkInstancePairing.test.ts` (a real DNS lookup) and `lib/db/src/__integration__` (needs a database). Both are untouched.

Mutation checks, each reverted:

| Break | Tests that failed |
|---|---|
| "Made it back" sends from one utterance | 16 |
| The CB2 answer states "Leave by 6:00 AM" | 4 |
| A remove tap answers "approved" with Undo | 6 |
| The lessons service ignores the learning switch | 3 |

The scripted sets ran inside the first two commands: CB1–CB14, D1–D9, S1–S10 and the phrasing set (tuning and held-out). Zero unintended writes, zero duplicates, zero unsourced claims.

## Remaining blockers

- **No device or emulator run.** No side-by-side captures against the prototype. This sprint allowed no builds, so the One Breath rule that asks for them is not met and no slice is "done" in that sense.
- **No Circle owner.** Nothing delivers a message, a share, an invite answer, a removal or "Made it back". S5, S6 and S9 cannot be built until one exists.
- **No travel-time source.** CB2 cannot state when to leave until one is named.
- **New member wording for Julius:** "I don't know your travel time, so I can't say when to leave." and the sentence shape "{Moment} is {day} at {time}."
- **Carried from Sprint 004, unchanged:** closing the screen with a message in its window leaves it pending; water was tested through `postIntakeLog`, not the store's `logIntake`; drink ids live in memory (RA-N7); the recipient is not checked against the member's Circle.

## Decisions needed

1. CB11: change the script so Replay comes after the Moment ends, or rule that the marker stands.
2. S6: allow "Made it back" to be a second single utterance that writes, which changes two release gates, or put it behind a confirmation, which changes one.
3. S5 and S9: whether invites and removal belong in One Breath at all, or stay on the Circle screens.
4. CB2: whether a travel-time source will be named, or the current answer is final for beta.
5. Everything still open in `SPRINT003-SAFETY.md` and `SPRINT004-ONE-BREATH.md`.
