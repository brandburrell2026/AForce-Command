# Signature Experiences — Build Spec Extracted from the Approved Prototype
v1.3.5 · 9 December 2026 · Master Directive M21, M27, M44, M46

These are the two experiences the founders designed as the AFORCE "machine": **the One Breath operator** and **HydroScan v3 "The Drop."** Every value below is read directly from the prototype source (`index.html` → `#op`; `hydro/index.html` → `CORE` and the twin scanner), so Brandon can match them exactly.

**Precedence:** the One Breath spec ([One Breath Final Build Spec](../../one-breath/SPEC.pdf)) and the 6 Dec rulings win where they differ. For example, the ring is 150 and the ring hold is 1.2 s.

**Port target:** the prototype draws both on HTML Canvas 2D. In React Native, build them with **@shopify/react-native-skia** (drawing) plus **react-native-reanimated** (UI-thread animation), so they hold 60 FPS without blocking the JS thread. Verify on a lower-end Android device (M54).

---

## 1. One Breath — the operator ("An operator, not a chatbot")

### Layout (phone, top to bottom)
1. **Top bar:**
   - Left: N–И mark plus a status word in IBM Plex Mono 10px, tracking .2em: STANDBY / LISTENING / OPERATING (working) / RESPONDING (answering) / QUIET, plus AWAITING SEAL, SEALED, COMPLETE, OFFLINE, COULDN'T SAVE (spec words, v1.3.5)
   - Status dot: 6px. Bone at 45% when idle; **solid bone with a soft pulse** while listening, thinking or speaking. It blinks at 0.7 s in steps while listening.
   - The dot is **never red** (v1.3.3 fix). Red stays reserved for the orb, N–И, LOCK-IN and urgency, and the orb itself already carries the live state.
   - Right: 42px round icon buttons (voice on/off, close).
2. **System strip:** HEALTH · PHANTOM · CALENDAR · SYNCED 2M, in Mono 9px, tracking .18em, `#8C887F`, each with a 5px bone dot. **Show a source only when it's actually connected.**
3. **The orb stage:** 290×290 canvas, with a "TAP TO TALK" hint below (Mono 9.5px, .22em).
4. **Transcript:** the member's words at 21px/500. Each word fades in over 0.28 s, rising 4px from a 3px blur.
5. **Operations flow:** a vertical log of steps, 22px rail and 10px dots:
   - Bone filled = done.
   - Solid red, **no glow** = LOCK-IN.
   - Solid blue `#2765FF`, **no glow** = Social.
   - Blinking outline = waiting.
   - Each step enters over 0.4 s with the same rise and blur.
   - The plan appears as a **Bone card** (`#F7F4EF`, black text, 14px radius) with Mono time labels.
6. **Input bar:** "Talk or type to AFORCE", a mic, and send. The seal bar shows "Hold to seal", with "Or just say 'Seal it'" above it.

### The orb (canvas 660×660 internal, displayed at 290)
- **Bezel:** 120 ticks on radii 250→266. Every 10th tick is major (longer, 3px stroke, 38% bone); the rest are 2px at 14% bone.
- **Body:** radius 170. The edge is a living organic outline built from three sine harmonics (3, 5 and 7), so it is never a perfect circle.
- **Fill:** radial gradient `#FF7A7F` → `#EE2C37` (35%) → `#B5121C` (70%) → `#33040A`.
  - Red outer glow with shadow blur 80 + 70×level.
  - Three slow internal light caustics, additive.
  - A lower-right inner shade for depth.
- **Background:** a soft red radial behind the orb, 10% at center, over `#070808`.

### States: what the machine shows
| State | Orb | Bezel ticks | Status |
|---|---|---|---|
| Idle | Breathes ±1.8% at about 1.1 rad/s | Static | STANDBY |
| **Sealed** | Steady breath. A thin **bone ring** closes around the bezel once, then stays. | Static | **SEALED · 6:30 AM** (the Moment time) |
| **Completed / Returned** | Rests at 85% brightness | Static | **COMPLETE** + "Replay" chip |
| **Queued / Offline** | Breath continues. The system strip shows "OFFLINE". | Static | **NOT SEALED · SAVED ON THIS PHONE** (never "Sealed" until the server confirms) |
| **Failed** | Steady, no breath | Static | **COULDN'T SAVE · YOUR PLAN IS KEPT** + Retry |
| Listening | Swells with the real mic level (up to +7%); edge ripple increases | Ticks light up with the voice level in a moving 3/5 wave. Above 60% they turn **red**. | LISTENING (blinking **bone** dot) |
| Thinking | Steady | A single bright arc sweeps around at 1.6 rev/s | OPERATING |
| Responding (speaking) | Pulses with the speech envelope | The voice wave as in listening | RESPONDING |
| Awaiting seal | Slow ±8% shimmer | Static | AWAITING SEAL |
| Quiet | 94% size, 55% opacity, very slow breath | Static | QUIET |

- **Reduced motion:** the level is forced to 0. No ripple, sweep or breath; state is shown by text and dot only.
- **Seal (hold):**
  - The fill completes over 1.0 s on the conversation seal bar, and 1.2 s on the ring screen.
  - Then a haptic, and a 7-second confirmation window for "Seal it" or "Send it".
  - The window closes with an honest line: "Closed after 7 seconds · nothing heard."
  - A one-tap seal with a "Seal this plan?" confirm is required for accessibility (6 Dec ruling 2).
  - A 5-second Undo follows a typed, spoken or one-tap seal.

### Glow and colour rules (v1.3.3 reconciliation)
- The founder rule "the orb is the only glowing object" means **the orb is the only *red* light source.**
- The bezel ticks reddening at high voice level belong to the orb and are allowed.
- **One rule (v1.3.5): only the orb emits red light; HydroScan's bone-white optical light is the only other light, and only inside HydroScan.** Every other coloured mark is flat: LOCK-IN red and Social blue are solid colour with no glow or shadow. Bezel ticks reddening at high voice level are part of the orb.
- LOCK-IN's red dot in the flow log is a flat red mark (LOCK-IN is a red element). The prototype still draws a glow on it and on the Social dot: remove in production (touch-up list).
- The Social blue dot is allowed in Social only.
- **HydroScan's light is bone-white only** (core glow, scan plane, drop). That is an approved, separate instrument language; it is never red.
- Nothing else glows.

### Voice and text: one conversation (v1.3.4, M21.1)
| Mode | Orb | Screen |
|---|---|---|
| Voice (default, keyboard closed) | Full size: 290 px on the operator, 230 px on an empty Apex One Breath | Orb is the centrepiece; status word top left |
| Conversation in progress | 176 px (operator) or a 64 px live orb pinned under the header (Apex) | Transcript, plan card and log take the space |
| **Text (keyboard open)** | **64 px live status**, same renderer, still reacting to real state | Conversation and plan get priority; hint text, system strip and wave hide |
| Keyboard closed, nothing typed | Returns to its size over 0.32 s (no animation with Reduce Motion) | — |

- **One renderer.** The prototype's Apex layer now calls the same drawing code as the operator (`apex.js` → `axOrbPaint`, copied from `opDraw`). Production: **one** `Orb` component (Skia) imported by every One Breath surface and the tab-bar orb's open state. Copying the drawing code into a second component is a defect; the prototype's copy exists only because it is a prototype.
- **Input bar:** "Talk or type to AFORCE", mic (bone outline; **bone fill while listening, never red**), Send (bone). While responding, Send becomes **Stop** (bone square). Typing while AFORCE speaks stops the speech.
- **Streaming:** written replies appear word by word as they arrive; nothing about a plan is shown as saved until the server confirms.
- **Status dot:** bone, blinking while live. Never red (fixed in both prototype layers in v1.3.4).
- **Touch-up (not changed, approved design of record):** the operator's "Confirmation window" and "Listening for 'Seal it'" rows use small red dots. Keep them only if the founders confirm they read as a live microphone indicator; otherwise make them bone (U23).

### Truthfulness rules built into the look
- The system strip, the "SYNCED" text and any source chip appear only for sources that are actually connected.
- Simulated items are labeled "scripted test" or "simulated" in reviewer builds and never shown to members.
- The orb never animates "thinking" for work that isn't happening.

---

## 2. HydroScan v3 — "The Drop"

### Flow
Camera → reticle locks → **digital twin** builds → member sets the amount → **Log** → the drink becomes one drop that falls into the hydration core → the level rises → done.

### Scan view (the twin)
- **Reticle:** rounded corners. On lock it gets a bone halo (`drop-shadow 0 0 14px rgba(245,240,232,.35)`) and a lock dot.
- **Twin:** a rotating **point cloud** of the container's shape: 20 rows × 22 meridians, wireframe meridians every 4th, front points brighter, edge-weighted.
  - A **scan plane** rises through it: a glowing ellipse plus a horizontal line, shadow blur 14.
  - When the liquid is known, a colored liquid volume fills to the estimated level, with a glowing meniscus.
  - On lock, a halo pulse expands around the twin.
- **Copy:** "Read from the label · matched by barcode · counts fully today" or "Partial credit pending" (coffee, energy). When the camera can't see inside, it says so plainly: "It's an opaque can, so the camera can't see inside. Set what you drank."

### The Drop (after Log), with exact timing
| Time | What happens |
|---|---|
| 0.00–0.30 s | The scanned drink reappears as its point-cloud ghost above the core, spinning slowly |
| 0.42–0.78 s | The point cloud **collapses into a single glowing drop** (ease in-out cubic) |
| 0.78–1.15 s | The drop **falls**, accelerating, trailing a 26px light streak, and stretching slightly as it falls |
| impact | The surface ripples (wave sim with 48 columns), **14 splash droplets** fly up, and **40 rising particles** appear. Glow 1.5. Haptic `[22,40,10]`. Soft tone 980 Hz. |
| +0 → 0.9 s | The level fills to the previous value (ease-out cubic) |
| then 1.0 s | The level **rises to the new value**, with particles rising in the liquid |
| end | Confirm haptic `[0,40,36]`, plus a two-note chime (1320 Hz, then 1980 Hz 60 ms later). The level settles. |

- **Core:** a 160px circle (R 80): dark glass `#17171a`→`#070708`, a liquid surface line in bone at 78% with a soft glow, a top-left specular highlight arc, and a faint lower rim.
- **Reduced motion:** no ghost, drop, splash or particles. The level is set to the final value immediately. Haptics and the final state remain.
- **Sound:** off when the device is silent. The tones are soft sines; production should use designed audio assets with the same character.

### Rules the animation must never break
- The rise reflects the **real** credited amount from the approved formula table.
  - Partial-credit drinks (coffee, energy) **do not rise** until their coefficient is approved. The copy says so.
  - Alcohol never appears (founder decision H2).
- The animation plays only after the log is saved. If the save fails, there's no drop; the state is shown truthfully.
- Undo removes the log and reverses the level.

---

## 3. Where these connect in Brandon's repository
| Prototype element | Repository file (from the repo spec, S14) | Note |
|---|---|---|
| Conversation layout, transcript, plan card | `components/oneBreath/MomentPreparationScreen.tsx`, `services/oneBreathDraft.ts` | Conversation = One Breath (6 Dec ruling 1) |
| Seal ring and hold | `components/oneBreath/SealRing.tsx` (150, fixed by test) | Add one-tap seal; replace the test in the same PR |
| Confirmation window | `utils/oneBreath/confirmationWindow.ts` | 7 s; voice-timing dependency (D2) |
| Voice output | `services/textToSpeech.ts`, `services/coachMode.ts`, `services/voiceService.ts` | D2 provider ruling |
| Opening sequence and N–И | `components/opening/OpeningSequence.tsx`, `components/ui/AFMark.tsx` | D5 ™ placement, D10 vector |
| HydroScan screens | `components/scan/HydrationScanScreenV2.tsx`, `components/SmartCaptureModal.tsx`, `services/smartCaptureApi.ts` | SS-10: no consent step before photo upload. **Fix before v3 ships.** |
| Drink crediting | `utils/hydration/drinkRoute.ts`, `data/drinkCatalog.ts`, `config/hydroStateModel.ts` | Coefficients per U12; thresholds only in config |
| Log, idempotency and Undo | `api-server/src/routes/aforce/intake.ts`, `services/drinkLogIdempotency.ts` | D17 edit window |
| Score display | `components/hydration/signalV3Presentation.ts`, `theme/statusColor.ts` (protected) | D7: one band table |
