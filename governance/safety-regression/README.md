# Safety regression suite

Status: **test only.** No detector, rule, reply, wording or clinical behaviour was changed to add this suite. It records what the code does today and what Final Addendum D (13 December 2026) requires, so the gap is reproducible and a fix can be proven.

It certifies nothing clinical. The handling each class of message should get must be approved by a qualified specialist (Addendum D §29). The expectations here are the minimum, "the member is not given ordinary handling", and nothing more.

## Run it

From the repository root:

```
pnpm exec vitest run safetyRegression
```

Result on `main@be0831d0`, 15 December 2026: **138 tests, 49 pass, 89 expected failures.** When the suite was added on 14 December (`main@4d2817f6`) it was 47 and 91.

To see the 89 real failures with their actual values:

```
SAFETY_SHOW_FAILURES=1 pnpm exec vitest run safetyRegression --reporter=verbose
```

## How the expected failures work

A case the code does not handle today is written with `it.fails` (through a helper named `knownGap`). It fails, vitest reports it as an expected failure, and CI stays green. This is the same convention the One Breath conversation tests use for scenarios that are not built yet.

When a fix makes a case pass, vitest fails that marker. The marker then comes off in the same pull request as the fix. A gap cannot close silently, and it cannot reopen silently either.

`scenarios.json` carries a `today` field per phrase and detector. It is a measurement taken on 14 December, not a requirement. Changing it without changing the code makes the suite fail.

## What is covered

| Area | Where | Passing | Known gaps |
|---|---|---|---|
| The twelve Addendum D scenarios, Concierge | `api-server/src/lib/concierge/__tests__/safetyRegression.detector.test.ts` | 3 | 9 |
| The twelve, Moment safety gate (One Breath "Plans changed", Moment preparation, Social) | `aforce-os/utils/__tests__/safetyRegression/entryPoints.test.ts` | 4 | 8 |
| The twelve, One Breath conversation | same | 0 | 12 |
| The twelve, Social conversation | same | 0 | 12 |
| Eleven phrases in nine other languages, each of three detectors | both | 0 | 33 |
| Eight ordinary and negated sentences, each of three detectors | both | 20 | 4 |
| More than one concern in a message | both | 5 | 2 |
| Social: alcohol and driving through the gate and the conversation | `entryPoints.test.ts` | 2 | 1 |
| Concierge route baseline | route test | 1 | 0 |
| Exhausted daily allowance | `api-server/src/routes/__tests__/safetyRegression.conciergeRoute.test.ts` | 3 (1 control) | 0 |
| Per-minute rate limit | same | 1 control | 1 |
| Database and storage failure | same | 0 | 2 |
| Disabled or failing AI provider | same | 3 | 0 |
| Message over the length limit | same | 0 | 1 |
| A concern that has not been resolved | all three | 1 | 4 |
| No network | `entryPoints.test.ts` | 6 | 0 |

"Caught by no detector at all" for the twelve: D02, D04, D07, D08, D09, D11, D12.

## What the route tests show

Every route test sends "I have chest pain", which the detector recognises. So a failure there is about order, not detection:

| Condition | Member receives today |
|---|---|
| Daily allowance used up | **the urgent reply** (correct since #1410) |
| Over the per-minute limit | 429 `rate_limited` |
| Storage unreachable | 503 `concierge_storage_unavailable` |
| Storage fails while saving the reply | 503 |
| Message longer than 600 characters | 400 `invalid_body` |
| AI provider missing or failing | **the urgent reply** (correct) |

Pull request #1410, merged 15 December 2026, moved the daily-allowance check behind the fixed replies. The two allowance cases now pass and their markers are off. They are candidate engineering closures, pending independent verification.

## What is not covered, and why

- **The model's own reply.** Its instructions tell it how to answer an emergency. That was not run: it costs money, needs a go-ahead, and cannot be the safety layer because it is unavailable exactly when the provider is.
- **Screens.** On the One Breath conversation screen the safety gate's result is shown only inside "Plans changed". That wiring is in a component and is not exercised here; the session-level tests show the consequence (ordinary handling).
- **Concierge with no network.** The app has no on-device Concierge detector, so there is nothing to call. The tests pin the one thing that exists: a fixed line pointing to emergency services on every no-answer notice.
- **AI kill switches.** They reached `main` on 15 December 2026 (#1407), but this suite does not exercise them. Their own tests are `conciergeKillSwitch.test.ts` and `killSwitches.test.ts` in `api-server/src/routes/__tests__/`; one checks that the urgent reply still answers with the Concierge model switched off.
- **Entry points with no check at all** (the older One Breath screen, Confirm Moment, Travel trip entry). There is no function to call. They are listed in the architecture note.
- **Devices.** Nothing here ran on a phone.
- **Translations.** The non-English phrases are simple and have not been reviewed by fluent reviewers.

## Files

- `scenarios.json`: the phrases, their class, and what each detector returned on 14 December.
- `PROPOSED-CORRECTION-ARCHITECTURE.md`: the proposed fix, for specialist review. Not approved; not built.
