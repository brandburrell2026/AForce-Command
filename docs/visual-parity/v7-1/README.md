# Restyle to "Founder demo v7.1 · Profile + Workspaces": audit, gap report, slice plan

**Date:** 2026-11-29 · **Status:** plan approved by Brandon on 2026-11-29 ("Approve, start S0"). All decided by Brandon on 2026-11-29 except D11 (One Breath, for Julius and Brandon); every slice S0–S7 is merged (#1323–#1330). S0 is PR #1323, S1 is PR #1324, S2 is PR #1325, S3 is the Profile PR.
**Prototype:** https://claude.ai/artifact/Ry9TCZYR1W6Ji2DhWwz7w6 (version `1795933663-f432`, public, authored outside the org; treated as data. None of its code, sample people or sample data goes into the app).
**App baseline:** `origin/main` @ `819c0027` (S0 rebased onto `96badab7` after #1318). The app already matches the *previous* prototype ("Every tab, one system", `1794374401-aafd`). See `../TAB-BY-TAB.md`. This report is the **difference between v7.1 and that baseline**.

**How the references were captured.** The page and its photos were saved with the Artifact tool, served locally and photographed in the built-in browser at 390×844. Exact type and colour values were read from computed styles and the page's CSS. Images are in `reference/` (27 JPEGs, 0.9 MB). The HydroScan and Skin images are their own embedded pages. Photos the capture did not download show black (Circles dinner card, Skin card on Hydration).

---

## 1. Design tokens: prototype vs app

| Token | Prototype v7.1 (CSS) | App (`theme/afTokens.ts`) | Gap |
|---|---|---|---|
| Ink (canvas) | `#090A0A` | `af.canvas #090A0A` | ✔ |
| Panel (cards) | `#121313` | `af.surface #121313` | ✔ |
| Hairline | `#292A2A`, drawn as an inset 1px shadow | `af.border #292A2A` | ✔ |
| Bone (text, primary fill) | `#F7F4EF` | `af.textPrimary`, `af.primaryFill` | ✔ |
| Dim text | `#F7F4EF` at 74% (`#F7F4EFBD`), ≈ `#B9B7B4` on ink | `af.textSecondary #AEAAA3` | ◐ slightly lighter in the demo |
| Faint text / mono labels | `#F7F4EF` at 52% (`#F7F4EF85`), ≈ `#858481` | `af.textTertiary #8A867F` | ✔ (within 3%) |
| Signal Red | `#E51E2A` | `af.red #E51E2A` | ✔ |
| Blue | `#2765FF`; light blue text `#9DB7FF` | `af.blue #2765FF`, `af.blueText #A9BEFF` | ◐ light blue differs a little |
| Sheet | `#111212`, top radius 30, `0 -30px 80px #0009` | Sheets vary | ✘ one sheet look |
| Switch on | `#2FA84F` (green); off `#2A2B2B`; knob bone 20pt | `AFListRow` switch is red by default | ✘ **decision D4** |
| Card radius | 22 | `radiusCard 20` | ◐ +2 |
| Pill button | bone, 52 high, radius 26, Inter 600 16 / −0.01em | `AFButton` primary (warm white, 52, radius 26) | ✔ |
| Ghost pill | transparent, inset 1px hairline | ghost variant | ✔ |
| Small pill | 40 high, radius 20, Inter 600 14 | check per screen | ◐ |
| Segmented control | panel, inset hairline, radius 16, 4pt pad; selected = bone fill, ink text, radius 12 | `AFSegmentedControl` red active (old default) | ✘ |
| Mono label (`.k`) | 600 10.5 / 1.2, tracking .14em, uppercase, faint | `afType.eyebrow` IBM Plex Mono 11 / 1.6 | ✔ (family: see D7) |
| Small tag (`SAMPLE RULES`) | mono 600 9, .14em, faint, 1px hairline border, radius 6 | none | ✘ new `AFTag` (or reuse) |
| Display numerals | Inter 300 (56pt "0" on Hydration) | `Inter_300Light` | ✔ |
| Screen title | Inter 600 32 / 1.05, −0.04em | `afType.title1` 34 | ◐ size |
| Mark | Inter 800 + mirrored N, red, 8×2 bar | `AFMark` (thin mark since #1313) | ◐ the demo's in-app mark is heavier than the thin launch mark: **D8** |

## 2. Shared components in the demo

1. **Bottom bar** (`.tabs`): 5 columns `1fr 1fr 96px 1fr 1fr`, 82–92pt tall, gradient from transparent to ink. Labels Inter 500 10.5, faint; the active tab is bone with a **30×2.5 red bar 10pt above** it. Icons 22pt outline. Breath orb 68pt, raised 30pt: radial `#FF6A72 → #E51E2A 45% → #8C0D15`, 6pt `#E51E2A14` halo, red glow, light N–И (Inter 300 17) on it, "Breath" label under it. *App:* already built to this (#1233/#1239). Check the orb size only (68 vs the app's raised orb).
2. **Profile chip** (Home, top right): blurred `#141414B8` pill (radius 999) with an inset `#FFFFFF24` line. A 34pt avatar with a red→pink→blue conic ring, the name (Inter 600 14), "Profile" (Inter 500 10.5, faint) and a chevron. A one-time coach mark sits under it: "Your profile lives here." / "Add a photo, your worlds, devices and privacy." / "Got it".
3. **World photo hero**: full-bleed photo that fades to ink (`#090A0A40 → transparent 30% → #090A0A8C 70% → ink`), plus a grain overlay. *App:* `components/world/WorldPhoto.tsx` and the 55 internal AI photos.
4. **Card**: panel, inset hairline, radius 22, padding 16/18. A mono label sits top left with an optional tag top right.
5. **Photo card**: radius 24, photo behind, mono label + Inter 600 20–24 title + a dim line (Travel, HydroScan, Circles).
6. **Worlds strip**: 118×150 photo tiles, radius 18, label Inter 600 14 at the bottom left. The last tile is "+ All worlds" (dashed or hairline). Used on Profile and Moments.
7. **Row list**: panel rows, radius 18, title Inter 600 15.5, sub Inter 400 13 dim, chevron, or a **red dot** when sealed.
8. **Settings row**: title Inter 500 15–16, sub 12.5 dim, value or switch at the right, hairline separators inside one card.
9. **Sheet**: `#111212`, top radius 30, mono label, Inter 600 26 title.
10. **Badges**: blue chips ("ALWAYS PRIVATE", "YOU CHOOSE") in mono 9 on a `#2765FF29` fill with `#9DB7FF` text; "◆ RESTRICTED" with a red diamond.

## 3. Screen inventory (prototype)

Captures are in `reference/`. Copy below is the demo's own wording; names, companies and numbers in it are **fictional sample data and must not be copied into the app**.

### 3.1 Opening: `01-opening.jpg`
- Full-bleed tunnel photo (athlete facing a lit stadium, a red orb at his chest). The N–И mark is centred at the top (Inter 800/900 18, red).
- Red mono eyebrow "The ritual before performance" (600 10.5, .18em, `#E51E2A`).
- H1 "Every moment has a moment before it." Inter 600 37 / 1.04, −0.045em.
- Lead "AFORCE helps you prepare for what matters, then get back well." Inter 400 16, bone 75%.
- Bone pill "Create account", ghost pill "I have an account", then "Nothing is read or shared until you choose." (12, faint).
- "Workspaces · restricted" with three chips (◆ Clutch · ◆ Guardian · ◆ Cruise Mode; `#00000073`, radius 14, inset white 18%), plus "Presenter" (demo-only).

### 3.2 Create account: `02-create-account.jpg`
- "‹ Back", mark, "Create your account" (Inter 600 ~30), "One account. Your data stays yours."
- Buttons at the foot: **Continue with Apple** (bone), **Continue with Google** (white), **Continue with email** (ghost). Then the legal line: "By continuing, you agree to the Terms and Privacy Policy. AFORCE gives preparation guidance, not medical advice. Health disclaimer."

### 3.3 Name: `03-name.jpg`
- Red mono "Almost there", "What should we call you?", "Shown to you, and to people you invite later.", a "First name · from Apple" field (panel, radius 14), Continue.

### 3.4 What are you preparing for? `04-preparing-for.jpg`
- Red mono "Optional", title, then "Pick any. It shapes your first suggestion. Change it anytime."
- **Photo tile grid**: Training or a game · Work · A night out · Sleep · Travel. 2 columns, the last one full width, radius 18, a select circle at the bottom right.
- "Photos that look like me · optional" segmented control: Women · Men · Mixed · No preference. Then "Your choice, never guessed. Photos also follow the weather." and "Decide later" (becomes Continue).

### 3.5 Turning on: `05-turning-on.jpg`
- Orb with a progress ring, "Turning on.", and a check list: Moments · ready / Hydration · counts only what you confirm / Playbook · empty until you approve a lesson / Devices · connect later, only if you want. Then "Nothing is read or shared until you choose."

### 3.6 Home: `06-home.jpg`, `06a-home-profile-tip.jpg`, `06b-home-scrolled.jpg`
- Top row: mark + "Good morning, Julius." (Inter 500 13, bone 80%) on the left, Profile chip on the right.
- Moment hero over a World photo: mono line "<PLACE> · <TIME> · <LENGTH>" (600 11.5, .14em, bone 86%), a practice line in Inter 600 32.8 / 1.08, −0.04em, a sub line (Inter 400 16, bone 84%), bone pill **"Try my opening"** and a **"Why this?"** text link (Inter 500 14, dim, underlined).
- **"Your next move" card**: mono label, tag "SAMPLE RULES", a ~64pt ring showing **intake %** ("0%", Inter 500 17), "Hydrate: 16 oz now." (Inter 600 21), "0 oz of 36 oz sample goal · updated 9:05 AM" (12.5 dim), small ghost pills **Log a drink** · **Scan**.
- **Travel photo card**: "WEDNESDAY · TRAVELGATE", "FLL → LGA · 9:40 AM" (Inter 600 20), "On time · 1h 35m before Northline".
- Nothing else on Home.

### 3.7 Profile: `07a…07d`
One long page with no pills, reached from the Profile chip.
- Header: 76pt avatar with a conic red/blue ring and a camera badge ("Add photo"), name Inter 600 28, email, "Signed in with Apple · Member since Nov 2026".
- **Your worlds** strip + Edit. A card with "Photos that look like me" segmented control and "Conditions · sample forecast" segmented control (Auto · Clear · Cloudy · Rain · Snow · Heat · Night).
- **Membership**: segment "Jan beta / Commercial", a "January beta · Everything open. Nothing charged." card with Core and Command tiles, and "Tell me when Command is ready".
- **Coach voice**: segment Text only / Coach Rock / Coach BB; Captions switch; Mute voice switch.
- **Hydration**: AutoPilot, Heat context switch, Units (oz), Daily goal.
- **Planning**: Quiet, Tomorrow, Calendar (read-only).
- **Privacy and your data**: Health and hydration "ALWAYS PRIVATE"; Circles "YOU CHOOSE"; Replay history; Skin check history; Delete skin photos and film; Download my data.
- **Devices · simulated**: Apple Health / Health Connect / Phantom Band / Partner sources, each with Connect · Not now, then "Everything works with zero devices."
- **Feel**: Reduced motion. **Workspaces · restricted** row. **Account**: Sign out / Reset this demo (demo-only) / Delete account.

### 3.8 Workspaces: `08-workspaces.jpg`
- "‹ Back", mono "AForce OS · Licensed workspaces", "Workspaces." (Inter 600 ~40), "For teams, venues and ships. Separate from the personal app, and entered only with a license."
- A segment Full access / Public member / Licensed user (a demo viewer switch), then three full-width photo cards "◆ RESTRICTED": **Clutch** ("Prepare the lineup. Rehearse the decision that changed." · Open Clutch →), **Guardian** ("See which venues, roles and drills have current verification."), **Cruise Mode** ("AForce Voyage. Prepare for the next shift, port morning, or change at sea.").

### 3.9 Hydration: `09a`, `09b`, `10-log-a-drink.jpg`
- "Hydration" (Inter 600 32). Card "Confirmed today" with **0** (Inter 300 56) + "oz", Log a drink · Scan.
- Card "HydroState · estimate" with tag "SAMPLE FIXTURE", **"Balanced"** (Inter 600 24), "On your usual pace for this time of day.", the source line "From your confirmed logs and approved sample rules · updated 9:05 AM. Not a medical measure." and a **4-state segmented read-out: Clear · Balanced · Recovery · Depleted** (neutral, no status colour).
- Photo card **HydroScan** · "Point at any drink." · "Any brand, same honest rules. Nothing guessed." (can image).
- Photo card **Skin Intelligence · Preview** · "A quick skin check-in." · "Appearance only. Stays on this phone."
- "Today" list: "Nothing logged yet. Logs only count once you confirm them."
- **Log a drink sheet**: "What did you have?", tiles Water · AFORCE · Coffee · Other, amounts 8 / 12 / 16 oz, "Logged only when you confirm. Alcohol is logged only in Social, if you choose.", "Confirm 12 oz water", "Not now".

### 3.10 Scan / HydroScan v3: `11-hydroscan-v3.jpg`
- "Scan. Confirm. Done." Camera frame with LIGHT · STEADY · IN FRAME · SEARCHING. Container / Size / Level / Match read-outs, modes Drink · Barcode · Type it, then "How much did you drink?" with Sip ¼ ½ ¾ All, Review, Done/Undo.

### 3.11 Skin Intelligence: `12-skin.jpg`
- "See what your skin shows today. Not a verdict.", Time / Map / Processing, last check-in card, "Begin check-in".

### 3.12 Breath (One Breath): `13a…13d`
- Standby: mono "One Breath", "Close", "What's coming?" (Inter 600 34), the orb in a tick ring with a light N–И, "STANDBY", "Tap the orb to talk.", "Type instead", sample chips, and "Simulated voice · sample transcript".
- What I heard: the quote in Inter 600 ~30, then an "AFORCE understood · tap Adjust to fix" table (Moment · When · Goal · Practice · Changed), "Try it once", "Looks right", "Adjust".
- Seal: "Seal · nothing changes until you seal", title, source line, "Your line" card, "AFORCE's cue" card, a timeline with mono times at the left, "Sealing will" list, "Adjust first", a 190pt **Hold to seal** ring, "Release early to cancel…", **"Seal with one tap instead"**.

### 3.13 Moments: `14-moments.jpg`
- "Moments" + tag "PROVISIONAL TAB NAME" (demo note), the **Your worlds** strip, "Coming up" row list (title + "Today · 2:00 PM", chevron, or a red dot and "· Sealed"), then "Playbook · your approved lessons" ("Empty. Lessons appear only after you approve one.").

### 3.14 Circles: `15a`, `15b`
- "Circles", "Prepare together. Make it back together."
- Photo cards: **Live · tonight** (blue mono label `#9DB7FF` with a blue dot; "Team dinner", "<venue> · 7:30 PM · 5 at the table", two overlapping initial rings), **Clutch · team** card, **Invitation · sample** card with the exact-sharing sentence and a blue **Accept** pill + "Decline".
- "+ Start a Circle · Sample · coming in the beta".

### 3.15 Presenter panel (demo only): `00-presenter-desktop.jpg`, `00b`
- "Skip ahead": Workspaces · Watch the founder walkthrough (90 seconds) · Explore as a member. **This is demo furniture and is not built into the app.**

---

## 4. Gap report: each prototype screen → app screen and file → what changes

| # | Prototype screen | App screen today (file) | What changes | Size |
|---|---|---|---|---|
| G1 | Opening (3.1) | `components/auth/PromiseScreen.tsx` via `app/(auth)/welcome.tsx` | Add the World photo hero (the app's own internal photo, not the tunnel image), the red mono eyebrow, the 37pt title metrics, and the workspace chips row (shown only when Clutch/Guardian/Cruise flags are on; see D5). The older cold-launch animation over it stays as decided earlier unless Brandon says otherwise. | S |
| G2 | Create account (3.2) | `components/auth/SignUpScreenV2.tsx` | Layout and copy to the demo: mark, title, sub line, buttons at the foot, legal line. **Apple button only if Apple sign-in is configured**: it is not today, so Google stays the filled button (never show a sign-in that doesn't work). | S |
| G3 | Name (3.3) | `components/onboarding/OnboardingScreenV2.tsx` (name step) | Red mono "Almost there"; the field label reads "First name · from Google/Apple" only when prefilled; drop the older wizard header on this step. | S |
| G4 | Preparing for (3.4) | `OnboardingScreenV2.tsx` ("What's coming up first?", one answer) | Becomes a **multi-select photo grid** of five. "Sleep" only if a sleep plan path exists (earlier decision removed it). Add "Photos that look like me" (stored preference, never inferred). Decision **D2**. | M |
| G5 | Turning on (3.5) | none | New closing step: orb + check list. Every line must be true for that build (e.g. "Playbook · empty until you approve a lesson" is true with Replay Phase 1). | S |
| G6 | Home (3.6) | `components/editorial/home/EditorialHomeScreen.tsx` (+ `editorialHomePresentation.ts`) | (a) the top row becomes mark + inline greeting + **Profile chip** with a one-time tip; (b) the hero becomes the **practice line** of the next Moment with "Try my opening" + "Why this?" (needs a real practice line from One Breath; otherwise the current next-Moment hero); (c) the panel becomes the **"Your next move" card**: a smaller ring, intake % (decision H1 again: **D1**), "Log a drink" label (only once the drink sheet in G9 ships), small ghost pills; (d) the **Travel photo card returns** under the panel when a trip exists (it was removed to match the last demo). No "SAMPLE RULES" tag in the real app unless the rule source *is* sample (decision **D6**). | L |
| G7 | Profile (3.7) | `components/profile/ProfileScreenV2.tsx` (three pills: Performance · Devices · Account) | Rebuild as **one scrolling page** with sections in the demo's order; every existing control keeps a place (the "every block has exactly one view" test is rewritten for sections). Adds the worlds strip, the photo preference and Conditions segments only where real; membership, coach voice, hydration, planning, privacy badges, devices list, Feel, Workspaces row, Account. No "Reset this demo". Rows with nothing real behind them (Phantom Band connect, Partner sources, Download my data, Delete account) show only if built; see **D3**. | L |
| G8 | Workspaces (3.8) | none; `app/clutch.tsx`, `guardian.tsx`, `cruise.tsx` exist separately | New hub screen from Profile → Workspaces (and the Opening chips): three photo cards, each opening the existing route, or a "How to get access" note when the member has no licence. No viewer-switch segment (demo-only). Clutch/Guardian consoles stay **frozen** (Trainer Dashboard rule); only the entry is new. | M |
| G9 | Hydration (3.9) | `components/hydration/HydrationScreenV2.tsx` | Replace the 96pt hero/ring/history with the demo's cards: Confirmed today (56pt light), **HydroState · estimate** card with the band word, source line and the 4-state read-out (**D9**: wording vs the engine's PEAK/BALANCED/RECOVERING/DEPLETED), HydroScan photo card, Skin card (flagged), Today list. History bars: keep or drop (**D10**). | L |
| G9b | Log a drink sheet | `components/WaterAmountModal.tsx` ("Log water") | Drink tiles Water · AFORCE · Coffee · Other and 8/12/16 pills, "Confirm N oz <drink>". Uses the existing drink-log service and Undo (`DELETE /aforce/drinks/:id` must be live). Alcohol line exactly as the demo (alcohol only in Social). | M |
| G10 | Scan (3.10) | `components/scan/HydrationScanScreenV2.tsx` / Scan route; HydroScan work on `feat/hydroscan-film-flow` | **Out of this restyle**: HydroScan has its own approved stream (barcode + Type it + flagged label reader, founder rulings D2/D4 on that screen). Only the entry card on Hydration/Home is in scope. | – |
| G11 | Skin (3.11) | `app/skinia.tsx` (camera-first, #1299 merged) | Out of scope: just restyled to its own brief. Entry card only. | – |
| G12 | Breath / One Breath (3.12) | `app/(tabs)/one-breath-tab.tsx` + One Breath conversation (#1314 lineage) | **Not restyled from this demo.** CLAUDE.md names `reference/one-breath/prototype` + `docs/one-breath/SPEC.pdf` as One Breath's source of truth. Where v7.1 differs (e.g. "Seal with one tap instead", "Try it once", the 190pt ring), that is a conflict for Julius + Brandon (**D11**). | – |
| G13 | Moments (3.13) | `components/editorial/moments/EditorialMomentsScreen.tsx` | Title + worlds strip + "Coming up" row list (red dot = sealed) + Playbook section. The current hero/status line/Calendar & Protocols card move below or into rows (nothing becomes unreachable). Drop the "Provisional tab name" tag (demo note). | M |
| G14 | Circles (3.14) | `components/community/CircleScreenV4.tsx` | Photo-led cards: live Moment card (blue label), team card when Clutch is on, invitation card with exact-sharing sentence and blue Accept, "Start a Circle" row. People and pending rows stay below. Only data the server has (no "5 at the table" unless real). | M |
| G15 | Bottom bar | `app/(tabs)/_layout.tsx`, `TabGlyph` | Already matches. Check the orb at 68pt / raise 30 against the current geometry (`utils/navigation/oneBreathOrbGeometry.ts`); One Breath had been set 20% larger at Brandon's direction, so keep that unless he says otherwise. | XS |
| G16 | Shared primitives | `AFSegmentedControl`, `AFListRow`, card radius, sheet | Quiet bone-selected segment; switch colour per D4; card radius 22; one `AFSheet` look; small mono `AFTag`; blue badge. **Flipping shared defaults is structural: needs Brandon's go-ahead** (old-style audit). | M |
| G17 | Presenter panel | none | Not built (demo furniture). | – |

## 5. Conflicts and decisions for Brandon (and Julius where marked)

| ID | Question | Why it matters | My recommendation |
|---|---|---|---|
| D1 | Home ring: **intake %** (demo) or HydroState score? | **Decided 2026-11-29: intake %** (Brandon, "Yes, keep both") | Intake %, since the HydroState word now lives on Hydration |
| D2 | Onboarding "What are you preparing for?": multi-select with five tiles incl. Sleep? | **Decided 2026-11-29: one answer, four photo tiles, no Sleep** (Brandon) | Four tiles until a sleep plan exists |
| D3 | Profile rows with nothing real behind them (Download my data, Delete account, Phantom/Partner connect, Membership "Tell me when…") | **Decided 2026-11-29: hide until built** (Brandon). Delete account is next, as an App Store requirement | Hide until built; Delete account is an App Store requirement, so build it next |
| D4 | Switch "on" colour: demo green `#2FA84F`, app red, or Soursop `#1FA35A`? | **Decided 2026-11-29: Soursop Green `#1FA35A`** (`af.switchOn`, switches only; Brandon) | Bone knob on `#2FA84F` as in the demo, scoped to switches only |
| D5 | Workspace chips on the signed-out Opening screen? | **Decided 2026-11-29: no chips on Opening**; Workspaces live in Profile (Brandon) | Show only in builds where those flags are on |
| D6 | "SAMPLE RULES / SAMPLE FIXTURE" tags | **Decided 2026-11-29: never show the tags**; a source line says where a number comes from (Brandon). "Sample" only if a screen ever shows fixture data | Show "Sample rules" only while the rule source is a fixture |
| D7 | Mono family: demo uses SF Mono; CLAUDE.md says IBM Plex Mono | **Decided 2026-11-29: keep IBM Plex Mono** at the demo's sizes and tracking (Brandon) | Keep IBM Plex Mono; match size and tracking |
| D8 | In-app mark weight: demo Inter 800 vs the thin mark just shipped (#1313) | **Decided 2026-11-29: keep the thin mark everywhere** in the app (Brandon) | Keep the thin mark everywhere |
| D9 | HydroState words: demo Clear · Balanced · Recovery · Depleted vs engine PEAK · BALANCED · RECOVERING · DEPLETED (`utils/scoringEngine.ts`, protected) | **Decided 2026-11-29: the engine words** in sentence case, Peak · Balanced · Recovering · Depleted, display only (Brandon; Julius to be told) | Map display words only (Peak→?, Recovering→Recovery) in copy, not the engine. **Julius + Brandon** |
| D10 | Hydration history bars: the demo has none | **Decided 2026-11-29: drop the chart, keep a row** to the history screen (Brandon). **Reversed 2026-12-13 (Brandon): the chart is back above the row**, see `docs/hydration/RULING-CHANGE-2026-12-13.md`. Sheet amounts: 8 / 12 / 16 oz plus the ±2 oz stepper | Drop from the tab, keep in Profile → Hydration |
| D11 | One Breath differences in v7.1 vs its own reference (one-tap seal etc.) | CLAUDE.md: One Breath reference wins; conflicts go to Julius + Brandon. **Audited 2026-12-06:** five decisions in `docs/JULIUS-DECISIONS-2026-12-06.md`; Brandon agreed all five on 2026-12-06, Julius pending. The one-tap seal is in the spec and the prototype, not only in v7.1 | Do not change One Breath in this restyle |
| D12 | Travel card back on Home | **Decided 2026-11-29: restore** (Brandon, "Yes, keep both"); removed on 2026-11-18 to match the older demo | Restore, shown only when a trip exists |

Protected files: nothing in this plan edits `scoringEngine.ts` or `statusColor.ts`. The demo shows HydroState with **no status colour at all** (neutral bone segment), which fits the "status colour = one small dot" rule.

## 6. Slice plan (one branch + one PR per slice, from `main`, never committed to `main`)

Order: shared pieces first, then Home first (founders' rule: show Home before applying a pattern elsewhere).

| Slice | Branch | Scope | Tests | Visual-parity check |
|---|---|---|---|---|
| S0 | `feat/v71-primitives` | G16: `AFTag`, quiet `AFSegmentedControl` variant, switch variant, card radius 22 token, `AFSheet`, Profile chip, worlds strip, photo card. Opt-in props only, no default flips unless approved | render tests per primitive; raw-colour ratchet; a11y labels + 44pt targets; `AF_MAX_DISPLAY_FONT_SCALE` rule | harness gallery page beside `reference/` crops |
| S1 | `feat/v71-home` | G6 (+ D1, D6, D12) | `editorialHomePresentation` unit tests (practice line present/absent, ring %, travel card only with a trip, tip shown once and idempotent), wiring test | `06-home.jpg` vs harness render at 390×844, diff list, fix, repeat |
| S2 | `feat/v71-hydration` | G9 + G9b (+ D9, D10) | presentation tests (band word mapping without touching the engine, Today list, no status colour), drink sheet tests (one write per confirm, Undo removes exactly that log, alcohol path absent), D1–D9 drink tests | `09a`, `09b`, `10` |
| S3 | `feat/v71-profile` | G7 (+ D3) | "every block has exactly one section" test, privacy-badge tests, no-demo-rows test | `07a–07d` |
| S4 | `feat/v71-workspaces` | G8 | licence gating tests (no licence → access note; flags off → hidden); frozen consoles untouched (diff check) | `08` |
| S5 | `feat/v71-moments` | G13 | presentation tests (sealed dot, rows sorted, Playbook empty state truthful) | `14` |
| S6 | `feat/v71-circles` | G14 | sharing-sentence test, blue only on Social/Circle accents, no invented counts | `15a`, `15b` |
| S7 | `feat/v71-opening-onboarding` | G1–G5 (+ D2, D5) | promise/sign-up/name/onboarding tests; Apple hidden when not configured; "Turning on" lines each backed by a real state | `01–05` |

**Every slice before "done":** the full test suite (`npx vitest run` at the repo root, plus `pnpm --filter @workspace/aforce-os typecheck`) using the approved scratchpad Node + `npx pnpm@11.1.2`; a harness render beside the reference image at 390×844 with a listed diff fixed and re-captured; the exact commands and results in the PR; screenshots kept small (JPEG, ≤150 KB each). The CLAUDE.md conversation, drink, Social and phrasing sets (CB1–CB14, D1–D9, S1–S10) run on any slice that touches drink logging or Circles (S2, S6). Device check: a TestFlight build after each merged slice; "matches" is claimed only after Brandon sees it on a phone.

**Known limits:** app images are browser renders of the real components (web harness), not device screenshots. The simulator still needs the dev Clerk key. Several beta-consolidated draft PRs (#1318–#1321) touch Travel/drinks/offline; S1 and S2 will be rebased against whichever of them merges first. The demo's photographs are third-party and are not used; the app's own internal World photos stand in, internal builds only, until Legal clears them.
