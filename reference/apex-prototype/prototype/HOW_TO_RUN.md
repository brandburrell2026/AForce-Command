# Running the prototype locally

This is the exact source of the Claude artifact "AFORCE OS · App prototype"
(https://claude.ai/artifact/NitKtbdBg48iiCrCQBx4SF, version 1796874480-e593, published 9 Dec 2026).
Included since v1.4.0: the 46 `vo/` scripted voice clips, SHA-256-verified against the live prototype (`reference/PROTOTYPE_BASELINE.sha256`). They are prototype demo audio only; the production voice follows D2.

1. In this folder, run `python3 -m http.server 8765`.
2. Open http://localhost:8765/index.html in Chrome. It is designed for a phone frame on desktop or a real phone.
3. **Guided tour:** "Watch Circle work" (16 steps). **Engine views:** "Open AFORCE OS · Apex".
4. **Reviewer demos:** "Show review notes" lists CB1–CB14, L1–L2, D1–D9 and S1–S10.

## Files
- `index.html`: classic app shell, One Breath conversation, reviewer panel, the CB/L/D/S demos.
- `apex.js` / `apex.css`: Project Apex layer, covering the engines, Circle Infinity, Circle Breath, rule-based understanding, the permission and delivery simulation, and the tour.
- `apex-data.js`: sport registry and sample data.
- `hydro/`: HydroScan v3 "The Drop" (`hydro/index.html`) and SkinIA (`hydro/skin/`).
- `w/`: photography (AI sample images, cleared for TestFlight and demos only; ruling D8).

## What is simulated, not real
- The permission engine, delivery and outbox, offline and sync, and language understanding (rule-based, no AI model).
- Camera, wearables, Phantom Band, calendar, voice output, and all other people's replies.

Every simulated element is labeled in the UI. **The reviewer panel must never ship.**
