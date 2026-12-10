# Screen-Level Visual Reference Map
v1.3.3 · 9 December 2026 · Master Directive M44 (answers ChatGPT review item 8)

**One rule per screen,** so no screen ends up mixing two visual languages.

**Sources:**
- **v7.1** = [Founder demo v7.1](../../visual-parity/v7-1/README.md), the repository's design of record since 30 Nov.
- **Spec** = the One Breath spec plus the 6 Dec rulings.
- **Proto** = the Claude prototype (version `1796874480-e593`). Screenshots are in the ChatGPT review pack.
- **App Spec** = repo App Spec v1.8.2, with Appendix G for existing-screen fixes.

| Screen / area | Reference | Notes and required refinements |
|---|---|---|
| Opening sequence (3 frames) | App Spec Part 8, plus the built `OpeningSequence.tsx` | Keep. ™ placement per D5. |
| Home / Today | v7.1 | One meaningful next action leads. The amount (e.g. "16 oz now" in the prototype) is **always computed** by the approved deterministic guidance and capped by the overdrinking rule. **Design examples are never hardcoded quantities** (repo already removed "18 to score" for this reason). No dashboards. |
| One Breath, conversation | **Spec + Proto** (`#op`) | The machine look in [signature experiences](SIGNATURE_EXPERIENCES.md) §1 |
| One Breath, step screens (existing Moment, calendar proposal) | v7.1 look, Spec behavior | Ring 150. Add one-tap seal. No "Try it once". |
| HydroScan scanner and result | **Proto v3 "The Drop"** | [signature experiences](SIGNATURE_EXPERIENCES.md) §2. Consent step before any photo upload (SS-10). |
| Hydration tab | v7.1 | One status-colour band table (D7) |
| Moments, Replay, Journal | v7.1 | — |
| Travel / TravelGate | v7.1 if covered; otherwise Proto C17 **refined** | **Refine:** lead with the next preparation action ("Tonight: 30-minute daylight walk"), then the timeline. Collapse the full itinerary behind "See the whole trip". |
| **Moment setup / goal** ("What do you want from it?") | App Spec §10.3, v7.1 look | Optional, private, one line. A recreation option ("Just enjoy it") sits beside performance goals. |
| **Before the Moment** card | App Spec Appendix A stage 2 | "Your preparation is current" or exactly what changed, plus one action |
| **LOCK-IN** (lock-screen card / Live Activity, in-app) | App Spec Appendix A stage 7 + Proto L1 | LOCK-IN in red. Updates in place. |
| **During / Quiet** | App Spec stage 8 | Near-black, nothing interrupting. The orb dims. |
| **Return** | App Spec stage 9 | One card: "Did that plan work for you?" Once only. |
| **Replay, Learn, Revisit, Prepare better** | App Spec stages 10–13 + Proto B12 | One question. Lessons show their source and "Why this changed". Approve, edit or dismiss. |
| Concierge | App Spec | One prompt, one answer, proposals only |
| Circle home (Living Circle) | **Proto B14 / E01** | Keep the orbit composition. Provide an accessible list alternative. Progressive disclosure: show Shared Moments first; reveal advanced functions (Huddle, Cinematic, Time Capsules) only after the member's first shared Moment. |
| Circle Breath, Shared Moment, Time Capsule | Proto E-series | Phase 7, behind flags |
| Coach / team | Proto C20 **refined** | **Refine:** top card = "This week's team focus" plus one action. Athlete details are one tap deeper. No dense roster table first. |
| Ambition | Proto B11 | Goals set by speaking one sentence. Ask only for what's missing. No questionnaire. |
| Playbook ("What AFORCE remembers") | Proto B12 | Keep: shows the source, edit and remove |
| Evidence / Clutch recording | Proto B13, C18 | Intentional recording only, labeled |
| SkinIA | Proto C16 | **Internal only** until the biometric safeguards and legal review are done |
| Phantom | Proto C19 | "No real hardware connected" banner until EVT hardware exists |
| Profile, Settings, Account | App Spec + Appendix G | Destructive buttons outlined, not red (D13). Account deletion and export are required (SS-04). |
| Store / Shop | App Spec | Prices only after U11. Server-side entitlement (SS-02). |

## Touch-up list: older screens that must be brought up to the identity
These prototype screens predate the final identity. Each must pass the identity checks below before release:
- Protocols (Recovery, Sleep, Travel)
- Calendar (all Moments)
- Environment (weather, heat, bugs, sweat)
- Settings
- Account / download data
- Shop
- Devices and apps
- Free / Upgrade preview
- Offline, Too noisy, and Past planned time states
- Profile (from photo/initials), onboarding, language and region, connected apps and devices, permissions, membership, account: one design system, no clutter, no promo cards (v1.3.5, M47)
- Flow-log LOCK-IN and Social dots: remove the glow, keep the flat colour (v1.3.5 glow rule)
- One Breath (v1.3.4): fixed in prototype: one orb renderer in both layers, text-mode compact orb, Stop, bone mic and status dot, "Awaiting seal" label. Open: the red live-mic dots in the operator's confirmation rows (U23)

The typical fixes:
- Lead with one action.
- Replace any decorative red.
- Use Inter, with Mono only for system labels.
- Use bone primary buttons.
- Show truthful states.
- Licensed photography only.

## Never in the member app
These are for reviewer and internal builds only:
- The reviewer panel and its jump buttons.
- The "Watch Circle work" guided tour. It's a demo, not onboarding.
- "The intelligence underneath" (E15) and the Cognitive Core reviewer view.
- The Sport Intelligence Registry (C22). Members pick a sport inside a Moment; they never browse a registry.
- The Engineering map, simulation controls ("Simulate Sat 5:45 AM", "Reset Circle") and Founder Mode (repo Architecture Appendix §62, internal only, with a watermark).

## Identity checks on every screen (design-regression tests)
- Red `#E51E2A` only on: N–И, the One Breath orb, LOCK-IN and genuine urgency. Never on scores, deletes or decoration.
- Bone `#F7F4EF` primary buttons. Black `#090A0A` surfaces. Social blue `#2765FF` only in Social.
- Inter for all UI text. IBM Plex Mono only for system labels and status lines, as in the prototype.
- One primary action per screen. Cinematic photography must come from licensed assets before public release (D8).
- The orb is the only glowing object.
