# Server kill switches

How to turn a server feature off in minutes without a deploy, and what each switch does.

## How to use one

Set the `AFORCE_FLAGS` variable on the API service and restart it. It is one comma-separated list:

```
AFORCE_FLAGS="kill.ai_router=true"
AFORCE_FLAGS="kill.ai_router=true,kill.voice_overlay=true"
```

Only the literal values `true` and `false` count. An unknown name or any other value is ignored and the default stands, so a typo cannot switch something off by accident. Remove the entry (or set it to `false`) and restart to switch the feature back on.

Every switch is read on each request. All of them sit behind sign-in: an anonymous caller still gets 401 and learns nothing about what is off.

## What each switch does

| Switch | Turns off | Member sees | Still works |
|---|---|---|---|
| `kill.ai_router` | Every model call: Concierge replies and briefings, Smart Capture, Spatial Studio edits | Concierge shows its existing "unavailable" state (turn code `ai_disabled`); Smart Capture and Spatial Studio return 503 | Concierge's fixed urgent, privacy and clinician-follow-up replies, which are rules and cost nothing. Conversation history, preferences, deletion |
| `kill.scan_recognition` | Smart Capture only | 503 with "Smart Capture is switched off for now. Please enter this drink by hand." | Everything else, including the Concierge |
| `kill.voice_overlay` | Server voice (`POST /api/voice/tts`), cached phrases included | 503 `tts_disabled` | Everything else |
| `kill.competition_writes` | Opening a battle, supporting a side, accepting a Circle challenge | 503 `competition_writes_paused` | Reading battles and Circle boards |

A switched-off route refuses before its body is parsed and before any provider is called, so it cannot spend money. If `kill.ai_router` is thrown while a Concierge turn is in flight, the one automatic regeneration is not sent.

Water logging, HydroState, plans and Moments call none of these and are unaffected by all four.

## What is not wired

`degrade.home_payload` is still read by nothing. Its documented behaviour is "serve the last good cached payload", and there is no cache to serve from. It is left unwired on purpose rather than given a substitute meaning.

## Counters

Each refusal increments `kill_switch.refused.<flag>`. Concierge also counts `concierge.ai_disabled` and `concierge.status_unavailable.ai_disabled`.

## Rollback of the wiring itself

Revert the pull request that added `middlewares/killSwitch.ts`. With every switch at its default (`false`) the wiring changes no behaviour.
