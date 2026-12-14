# AI budget controls — evaluation

**Date:** 14 December 2026. **Status: evaluation only. Nothing here is switched on.** The only control changed in P1-A is the Concierge daily cap, lowered from 150 to 25.

**Recommendation:** do not activate member budgets yet. Switch on the usage ledger first, collect two weeks of measured cost, then set the numbers. Every figure below rests on an assumed reply length, and the proposed premium budget is tight enough that a wrong assumption would cut off ordinary members.

## What one Concierge turn costs

**ESTIMATE.** Input was measured from the prompt the server actually builds: about 4,400 tokens for a first message and about 5,000 with a full history. Output is assumed at 300 tokens; it is not measured anywhere today. Prices are OpenAI's published list prices for `gpt-5.4`, read 14 December: $2.50 per million input tokens, $0.25 cached, $15.00 output.

| Case | Input | Output | Cost per turn |
|---|---|---|---|
| Typical, prompt served from the provider's cache | 4,400 (4,100 cached) | 300 | about $0.006 |
| Typical, no cache | 4,400 | 300 | about $0.016 |
| Long reply at the 900-token ceiling, full history, no cache | 5,000 | 900 | about $0.026 |
| The same, sent back once by the safety gate | two calls | | about $0.052 |

Whether the cache applies is unknown. About 4,100 of the 4,400 input tokens are the fixed instructions, which is the shape caching rewards, but nobody has looked at a real bill. The ledger records cached tokens, so this is the first thing it will answer.

## What each proposed control means for a member

| Control | Typical turns it buys | If every reply were worst case | What the member experiences |
|---|---|---|---|
| Free: 5 introductory interactions a month | 5 | 5 | Five questions, then a message that the Concierge is part of membership. Cost to AForce: 3 to 8 cents a member |
| Free: $0.25 monthly budget | 16 to 40 | 5 to 10 | Looser than the 5-interaction rule in the typical case. The two rules conflict unless one is the limit and the other only a ceiling. Suggested: 5 interactions is the rule, $0.25 is the backstop |
| Premium: $2.50 monthly budget | 160 to 400, or 5 to 13 a day | 48 to 96, or 2 to 3 a day | Comfortable for most. A member who chats daily at length could run out in the third week, on a product they pay $12.99 for |
| Today's interim cap: 25 a day | up to 750 a month | up to 750 | Almost nobody reaches it. Cost if one member does, every day: $5 to $12 a month typical, $20 worst case |

The interim cap and the proposed premium budget are far apart. 25 a day allows roughly $5 to $20 a month; the budget allows $2.50. The cap stops runaway use; it does not hold a member to the budget.

## Financial impact

**ESTIMATE**, typical turn at $0.006 to $0.016.

| Scenario | Monthly AI cost |
|---|---|
| 200 premium members, 30 turns each | $36 to $96 |
| 200 premium members, all at the $2.50 budget | $500 |
| 1,000 free members, all using 5 turns | $30 to $80 |
| 10,000 free members, all using 5 turns | $300 to $800 |
| 10,000 free members, all at the $0.25 budget | $2,500 |
| 2,000 premium members, all at the $2.50 budget | $5,000 |

At $12.99 a month, before the app stores take their share, a $2.50 budget is 19% of revenue per member if fully used. Typical use at 30 turns is 1% to 4%.

Smart Capture sends a photo and costs more per call than a text turn. It has no measured figure and is not in these tables. Voice is billed by character and is not in the ledger yet.

## Each control, evaluated

| Control | Verdict | Notes |
|---|---|---|
| Shared, database-backed enforcement | Build next | Today's cap is a counter in one server's memory. It resets on every deploy and would be doubled by a second server. PostgreSQL is the approved store for beta |
| Atomic reservation and reconciliation | Build with the above | Reserve an estimated cost before the call, in the same statement that checks the balance, then correct it to the real cost afterwards. Without the reservation, ten simultaneous requests can all pass a check that only one should. A reservation that is never reconciled (the server stopped mid-call) must expire |
| Global spending limit | Do now, outside the code | OpenAI offers a hard monthly spend limit per project. Setting it is a dashboard action for Brandon and is the only control that holds even if the app's own accounting is wrong. An in-app global limit can follow |
| Automatic spending alerts | Build after two weeks of data | Needs the ledger switched on. Suggested: alert at 50%, 80% and 100% of a monthly figure Brandon sets, and when any one member passes five times the median |
| Lower-cost routing for routine requests | Hold | `gpt-5.4-mini` would cut a typical turn to roughly a third. But the Concierge passed its safety evaluation on `gpt-5.4`, and DR-019 requires a new evaluation run and explicit approval before the model changes. Deciding which requests are "routine" is itself a judgement about safety |
| Graceful fallback | Partly exists | When the model is unavailable or switched off, the member sees an honest "unavailable" state and the fixed safety replies still answer. A budget-exhausted state needs its own wording, separate from "unavailable", saying when the allowance returns |
| Core hydration stays available | Already true | Logging, HydroState, plans and Moments call no AI. Verified again with the kill switches in P1-A |

## Safety rules any budget must keep

These are requirements for the build, not suggestions.

1. **Fixed safety replies are never budgeted.** The urgent reply, the clinician follow-up, the medication referral and the cross-account refusal are rules that cost nothing. P1-A fixes this for the daily cap, where a member at the limit who reported chest pain would previously have been shown "limit reached". The same must hold for every later budget.
2. **No silent downgrade.** If a cheaper model is ever used for some requests, anything touching symptoms, medication, a health reading or a recovery decision stays on the evaluated model. A member must never get a weaker answer on a consequential question because their allowance ran low.
3. **Running out is said plainly.** The member is told the allowance is used and when it returns. They are not shown a degraded answer presented as a normal one.
4. **Budget exhaustion never blocks logging or the plan.**

## Open questions for Brandon and Julius

1. Is the free allowance 5 interactions with $0.25 as a backstop, or $0.25 with no interaction count?
2. Does the allowance reset on the calendar month or on the member's billing date?
3. When a premium member exhausts $2.50, do they stop, or continue at a slower rate?
4. Do fixed safety replies, which cost nothing, appear in the member's count? Recommended: no.
5. Should the day for the daily cap follow the member's local time? Today it is UTC, so for a member in New York it resets at 7 pm.

## What would change this evaluation

Two weeks of ledger data: real output length, real cache rate, Smart Capture's real cost, and how use is spread across members. If typical turns land near $0.006, the $2.50 budget is generous. If they land near $0.026, it is not.
