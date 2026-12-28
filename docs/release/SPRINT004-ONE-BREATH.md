# Beta Sprint 004: One Breath, the 11 scenarios marked not built

Base: pull request #1465 at `e0bed49c` (Sprint 003), not merged. Branch: `claude/wonderful-curie-lg2nhk`. Date: 2026-12-28.

Everything here was done offline with synthetic local data. Nothing was built, deployed, merged or switched on. No production system, database, secret, flag or live service was touched, and no test that reaches outside the machine was run.

**Result: 6 of the 11 are built and their markers are off. 5 stay marked, each for a stated reason.** One Breath is still not device-verified, and M64 is still FAIL for the reasons in `SPRINT003-SAFETY.md`.

## The 11

| Scenario | Now | Why |
|---|---|---|
| CB9: preview, "send it", 5-second outbox, sent once | Built | Session contract only |
| S1: sent once after the outbox | Built | Same |
| S2: Undo inside 5 seconds, nothing delivered | Built | Same |
| S3: after delivery, no Undo and no implied recall | Built | Same |
| S4: "share it" shares the plan only | Built | The effect carries `['plan']` and nothing else |
| S8: connection drops in the outbox window | Built | Offline retry, below |
| CB2: "When should I leave the house?" | Not built | No travel-time source exists. The prototype's answer uses sample commute data. Stating a departure time would be invented |
| CB11: learning off, Replay creates no lesson | Not built | The script answers Replay straight after sealing a future Moment. The spec says Replay comes only after the Moment ends. The script and the rule conflict, so it goes to the founders |
| S5: a new invite can be accepted, declined or left | Not built | The session has no request for answering an invite, and no Circle owner is connected to it. Returning three buttons that do nothing would pass the test and build nothing |
| S6: "Made it back" is sent because the member said it | Not built | Two existing release gates in `session.test.ts` say one utterance writes nothing except Lock In. S6 needs one utterance to send. Passing S6 means loosening those gates, which this sprint may not do |
| S9: removing someone ends access at once | Not built | The session has no request to remove a Circle member. Answering "approved" with nothing asked of an owner would be a result that did not happen |

## What changed

1. **The session can hold, cancel and retry a message, and share a plan** (`utils/oneBreath/session.ts`). A message is read back, approved only by "send it" as the very next words, held five seconds, and then asked of its owner once. Undo, spoken or tapped, cancels it inside the window. A share is read back and approved only by "share it".
2. **Offline retry.** If the connection is down when the window ends, nothing is asked of any owner and the member sees "The connection dropped. Nothing was sent." with Retry and Not now. Retry asks under the id the message always had, so an owner that stores an id once can deliver at most once. A connection coming back never sends by itself. If an owner was asked and did not confirm, the session says it cannot confirm, and never says "not sent".
3. **The screen's step words** (`utils/oneBreath/conversation.ts`). A send or share is a numbered step that reads Sending, then Sent or Not sent, from its owner's answer. The reply's own words are not shown for it.
4. **The controller counts the outbox down** (`services/oneBreath/conversationController.ts`). It still refuses sends and shares, because no owner exists.

**Nothing a member can reach has changed.** The only screen that runs the session passes `social: false`, and the interpreter names a send or a share only inside Social. If Social were switched on tomorrow with this code, a message would end as "Not sent": the controller has no owner to ask.

## Exactly-once hydration

No hydration code changed. The write functions already keep one id per action until the server answers (RA-N5). What was missing was a test that runs One Breath against them with a server that loses replies. `services/__tests__/oneBreath/offlineExactlyOnce.test.ts` adds it:

- A drink the server stored, whose reply was lost, then said again: one row, same id both times.
- No connection, a 5xx, a lost reply, no connection, then a good connection: one row.
- Water on the scored rail under the same failures: counted once (16 oz, not 32).
- Two drinks really drunk, each answered: two rows.

## Safety and alcohol

Unchanged, and now also asserted under bad connections:

- A scanned alcohol product confirmed with "Log it" is refused before any request, three times in a row, with the server up, down, erroring or losing replies. The step reads "Not logged … Nothing was saved", never "may not have saved".
- "Had two beers" is still "not counted", sends nothing and logs nothing.
- Inside Social, a spoken alcoholic drink still logs nothing.
- A surgery mention still gets timing only and the clinician line, inside and outside Social.
- The server refusal from Sprint 003 is untouched.

## Tests changed, and why

No assertion was loosened or removed.

- `conversation.test.ts`: `it.fails` became `it` on CB9, S1, S2, S3, S4 and S8. The test bodies are untouched. This is the repository's convention when a scenario is built.
- `session.test.ts`, "a request that is understood but not built changes nothing and claims nothing": this test pinned send and share as not built, so it could not stay as written. It now pins the requests that are still not built (prepare, Made it back, invite, remove). A second test beside it keeps the same safety checks for send and share (no effects, no claims) and adds two: nothing is held, and outside Social the words do nothing at all. **This is the one existing test whose expectations changed. Please review it.**
- New: `utils/__tests__/oneBreath/outbox.test.ts` (45 tests) and `services/__tests__/oneBreath/offlineExactlyOnce.test.ts` (20 tests).

## Commands and results

Run from the repository root after `pnpm install --frozen-lockfile --ignore-scripts`.

| Command | Result |
|---|---|
| `npx vitest run artifacts/aforce-os/utils/__tests__/oneBreath artifacts/aforce-os/services/__tests__/oneBreath` before any change | 411 passed, 11 expected-fail |
| Same, after | 483 passed, 5 expected-fail (CB2, CB11, S5, S6, S9) |
| `npx vitest run --exclude '**/clerkInstancePairing.test.ts'` (whole repository) | 14,432 passed, 0 failed, 94 expected-fail, 364 skipped |
| `pnpm run typecheck:libs`, then `tsc --noEmit` in `artifacts/aforce-os` | clean |
| Mutation check: make the session send while the connection is down | 6 tests fail, as they should. Reverted |

`clerkInstancePairing.test.ts` was left out because it performs a real DNS lookup. It is untouched.

The scripted sets required before a slice is called done all ran inside the first two commands: CB1–CB14, D1–D9, S1–S10 and the phrasing set (tuning and held-out). Zero unintended writes, zero duplicates, zero unsourced claims.

## Gaps

- **No device or emulator run.** No side-by-side captures against the prototype were taken. This sprint allowed no builds. The One Breath rule that asks for them is not met, so no slice here is "done" in that sense.
- **No Circle owner.** Nothing delivers a message or a share. The session contract is built; the Social slice is not.
- **Water was tested through `postIntakeLog`, not through the store's `logIntake`** that sits in front of it in the app.
- **Drink ids live in memory.** If the app is closed between a failed attempt and the retry, the retry is a new id. This is the existing RA-N7 gap.
- **New member-facing words** for Julius to review before any screen can show them: the send and share read-backs, "Not sent. Nothing left your phone.", "The connection dropped. I can’t confirm it was sent.", "Already sent. Nothing changed.", and the step labels Sent, Not sent, Shared, Not shared.
- **A share goes at once on "share it".** The prototype holds a share five seconds like a message; the spec table and test S4 do not. The spec was followed.
- **Closing the screen with a message in its window** leaves it pending: not sent, not cancelled. What should happen is a founder decision.
- **The recipient is not checked against the member's Circle** in the session. That belongs to the Circle owner when it exists.

## Decisions needed

1. CB2: name a travel-time source, or accept an answer that gives the plan's time and says no travel time is known, or record it out of beta scope.
2. CB11: the script conflicts with "Replay only after the Moment ends". Change the script, or rule that the conflict stands.
3. S6: allow "Made it back" to be the second single utterance that writes (after Lock In), which changes two release gates, or keep it behind a confirmation.
4. S5 and S9: whether invites and removal belong in One Breath at all, or stay on the Circle screens.
5. Everything still open in `SPRINT003-SAFETY.md`.
