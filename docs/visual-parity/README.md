# AFORCE OS · Visual parity with the approved prototype

**Started:** 2026-11-18 · **Governing spec:** Complete App Spec v1.8.2 · **Visual reference:** "Every tab, one system." prototype (version `1794374401-aafd`)
**Acceptance standard:** a screen matches the prototype, except for documented functional, safety, accessibility or platform constraints. CI passing is not acceptance. Nothing here is accepted until it is seen on a physical device.

## 1. What build 165 actually contains

| | |
|---|---|
| iOS build 165 | EAS `2da3b5ad`, profile `internal-social`, commit **`85d8a708`**, clean tree |
| In build 165 | #1229 Profile entry on Home · #1231 tokens · #1232 mark component · #1233 bottom bar · #1234 warm-white buttons · #1237 Profile entry on other tabs |
| **Not** in 165 (in 166) | #1238 hidden empty Hydration rows · #1239 orb geometry · #1240 opening-screen mark · #1241 Circle header |
| In no build yet | The Home rebuild in this pull request |

Why 165 did not look like the prototype: those changes replaced colours, the mark, the bar and button fills. **No screen's layout was rebuilt.** Home was still the older "focused" layout (a red-railed One Breath card, a large state word and number, a signals footer, a button at the foot).

## 2. How reference and app images are captured

- **Reference:** the prototype is opened in a browser at phone width and photographed. These are real captures of the approved prototype.
- **App:** the real component is rendered in a browser harness at the same width with fixed example values. **This is not a device screenshot.** It shows layout, type, colour and spacing; it cannot show safe areas, the status bar, native fonts rendering, motion or touch.
- **Why not the simulator:** the app shows nothing until the sign-in service answers (a deliberate safety gate). I have no sign-in key on this machine and did not bypass the gate. With the development publishable key supplied locally by a founder, the app's own capture mode would give true simulator screenshots.
- **Device:** every screen still needs a physical-device check. None has been done for this work.

## 3. Home

| Reference | Rebuilt (what ships: no photograph) | Rebuilt with the prototype's sample photo (**not shipped**) |
|---|---|---|
| ![](home/reference-home-top.jpg) | ![](home/rebuilt-home-planned.jpg) | ![](home/rebuilt-home-with-sample-photo-NOT-SHIPPED.jpg) |

Reference, lower half: ![](home/reference-home-lower.jpg) · Nothing planned: ![](home/rebuilt-home-nothing-planned.jpg)

| Element | Reference | Rebuilt | Match |
|---|---|---|---|
| Mark + date, greeting, member photo top right | Yes | Yes; greeting follows the time of day and the member's real name | ✔ |
| Next Moment: when, name in 42pt, status with arrow | Yes | Yes, from the member's real next Moment | ✔ |
| Full-bleed World photograph, 540pt, fading to black | Yes | **No photograph.** The component supports it; no licensed World photography exists | ✘ asset |
| One panel, 20pt radius, hairline border | Yes | Yes | ✔ |
| Panel overlaps the photo and is translucent with blur | Yes | Overlap only when a photo is present; solid panel, no blur | ◐ |
| Status line ("1 Moment to plan · Not sealed") | Yes | Yes, counted from real Moments; hidden when nothing is planned | ✔ |
| HydroState ring, 104pt, ticks, warm-white arc, end dot | Shows intake as a percentage ("44%") | Shows the **HydroState score** ("44"); "Collecting" with no number when evidence is limited | ◐ decision H1 |
| "Your next move" + one line | "Hydrate: 16 oz now." (sample) | The scoring engine's real next move | ✔ |
| Intake and last update | "42 of 96 oz · updated 6:12 PM" | Same shape, real values | ✔ |
| Extra line under it | None | "Confidence · Moderate" kept beside the reading | ◐ safety (stop-ship SS-22) |
| Primary + ghost buttons | "Log a drink" · "Scan" | "**Log water**" · "Scan" | ◐ functional H2 |
| "Why?" link and data source | Yes | Yes; "Why?" shows the engine's reason in place | ✔ |
| Side gutter | 20pt | 20pt on Home (the rest of the app is 32pt) | ✔ decision H3 |
| Red callouts, state word, big number, signals footer, foot button | None | Removed from the internal Home | ✔ |
| Quiet list at the foot | Not shown | "Your protocol", and "Skin intelligence" behind its flag (Appendix G) | ✔ spec |
| "Sample data · sample photos" footer | Yes | Not shown: the app shows real data | n/a |
| Slow photo drift (Ken Burns), still under Reduce Motion | Yes | Not built (no photograph) | ✘ asset |

**Scope of the change.** Internal builds only (the "focused" Home that TestFlight testers see). The store-build Home layout is unchanged until this one is approved.

**Kept working:** water logging through the existing open-only picker, the offline banner, the last-known-delivery notice, the Travel card and Concierge entry behind their flags, the Social indicator, Profile entry.

## 3b. Hydration tab

Founder instruction, 2026-11-18: the Hydration screen must look 100% like the demo, and anything not in the demo must not be there.

| Demo, top | Rebuilt, top | Demo, lower | Rebuilt, lower |
|---|---|---|---|
| ![](hydration/reference-hydration-top.jpg) | ![](hydration/rebuilt-hydration-top.jpg) | ![](hydration/reference-hydration-lower.jpg) | ![](hydration/rebuilt-hydration-lower.jpg) |

| Element | Demo | Rebuilt | Match |
|---|---|---|---|
| Member photo top right; nothing else in the top row | Yes | Yes (the Concierge quick buttons are removed from this screen) | ✔ |
| Mark + "Hydration · today", ounces at 96pt light, "of 96 oz starting target · logged" | Yes | Yes | ✔ |
| Status line pill | Yes | Yes; hidden when nothing is planned, as the demo does for a new member | ✔ |
| Ring card: 120pt ring, "44% of starting target", "Estimated from what you logged · time" | Yes | Yes | ✔ |
| "How the target works" link opening a sheet | Yes | Yes; the sheet holds the starting-point explanation | ✔ |
| "Scan a drink" and "Log manually", equal width | Yes | Yes | ✔ |
| Recent: up to four hairline rows; "Nothing logged yet." when empty | Yes | Yes | ✔ |
| History: Week / Month switch, a bar per day, dashed target line, footnote | Yes | Yes, from the member's real daily totals | ✔ |
| Red Moment marks above the bars | Yes | **Not drawn**; the footnote does not mention them | ✘ data |
| "Shortcut" card | Yes (sample) | **Not drawn**: the one-tap repeat feature does not exist | ✘ feature |
| Electrolytes row, Recovery row, week dots, separate history row, always-visible target note | Not in the demo | **Removed** | ✔ |

**Kept though not visible in the demo, because they are not always on screen:** the offline banner (only when logs are waiting to sync), and Gentle mode (only when its switch is on).

**Kept working without adding anything to the screen:** Performance Signal used to open from a separate history row. That row is gone; tapping the History chart opens it.

**History data:** read-only, from the existing daily-totals request. If it cannot be read, the History section is not drawn.

## 3c. One Breath · opening screen

Founder instruction, 2026-11-18: One Breath must look 100% like the demo.

| Demo | Rebuilt |
|---|---|
| ![](one-breath/reference-one-breath.jpg) | ![](one-breath/rebuilt-capture.jpg) |

(The demo capture has a "Demo stopped" banner over its top row and some typed text in the bar; both come from the demo's tour.)

| Element | Demo | Rebuilt | Match |
|---|---|---|---|
| Mark + status word ("Standby") top left | Yes | Yes; reads "Listening" while the mic is on | ✔ |
| Round Close button top right | Yes | Yes | ✔ |
| Round "Spoken replies" button beside it | Yes | **Not shown**: spoken replies are set in Coach Mode, not here | ✘ feature |
| "Health · Phantom · Calendar · Synced 2m" row | Yes (simulated sample data) | **Not shown**: the app has no real source list on this screen | ✘ data |
| Orb inside a ring of ticks, "Tap to talk" under it | Yes | Yes | ✔ |
| One line of prompt | "Log a drink, check your HydroState, plan a Moment. Just say it." | "**Plan a Moment. Just say it.**" One Breath cannot log a drink or report HydroState yet, so it does not say so | ◐ truthful |
| "Operations · none yet" card | Yes | **Not shown**: it belongs to the conversational engine, which is off for beta (C3) | ✘ feature |
| Example chips in one scrolling row | Six, including "Log 16 oz of water", "How am I doing?", "Scan a drink" | Three, all things One Breath can plan | ◐ truthful |
| Bar at the foot: "Talk or type to AFORCE", mic, warm-white send | Yes | Yes | ✔ |
| Long question, separate typing step, "Type instead", "Use reservation details" | Not in the demo | **Removed** | ✔ |

**What Send does:** the same as before. It takes the words to review (Mirror). No AI model is used and nothing is saved until the member seals.

**Removed entry:** "Use reservation details" (paste a confirmation) is no longer reachable. The spec asks for its removal and it is not in the demo. Its review code is still in the screen and three of its tests are skipped; they should be deleted together, or the entry restored, on a founder's word.

**Not rebuilt yet:** Mirror, Plan, Seal, Lock In, Quiet, Return, Replay. Buttons in those steps are already warm-white pills.
## 3d. Moments tab

| Demo, top | Demo, lower | Rebuilt |
|---|---|---|
| ![](moments/reference-moments-top.jpg) | ![](moments/reference-moments-lower.jpg) | ![](moments/rebuilt-moments.jpg) |

| Element | Demo | Rebuilt | Match |
|---|---|---|---|
| Mark + "Moments", member photo | Yes | Yes | ✔ |
| Hero: "Next · day time", the Moment's name at 40pt, one line under it | Yes | Yes; "Now ·" when a sealed Moment has started | ✔ |
| Full-bleed World photograph behind the hero | Yes | **No photograph** (none licensed) | ✘ asset |
| Line under the name | Place and state ("CityPickle, Central Park · planned") | State only ("Sealed" / "Not prepared yet"); Moments carry no place yet | ◐ data |
| Status line | Yes | Yes | ✔ |
| "Plan a Moment · say it" (warm white) | Yes | Yes; opens One Breath | ✔ |
| "Upcoming": hairline rows, "Plan" / "Sealed" pill or chevron | Yes | Yes | ✔ |
| "Done": muted rows, "Replay ready" / "Replay done" | Yes | Yes; also "Cancelled" | ✔ |
| Card with Calendar and Protocols | Yes | Yes (Calendar only when the calendar feature is on) | ✔ |
| "Uses 1 lesson" on a row | Yes | Not shown: the learning loop is not built | ✘ feature |
| Red section heads, day-by-day calendar, "Your Moments" red card, "Prepare my day", the instruction repeated on a row | Not in the demo | **Removed** from the internal tab | ✔ |

**Kept though not in the demo:** the Travel entry, only when Travel mode is on.

**Unchanged:** the Moments store, what a row opens (the Moment's own screen), private-event masking, the store-build layout.

## 3e. Circles tab

| Demo, top | Demo, lower |
|---|---|
| ![](circles/reference-circles-top.jpg) | ![](circles/reference-circles-lower.jpg) |

**No rebuilt image.** The Circles screen loads people and invitations from the server, so it cannot be rendered in the browser harness. It needs a look on a device.

| Element | Demo | Rebuilt | Match |
|---|---|---|---|
| Mark + "Circles", member photo | Yes | Yes | ✔ |
| "Your people. Your Moments." at 40pt, one line under it | Yes | Yes | ✔ |
| Photograph behind the hero | Yes | **No photograph** (none licensed) | ✘ asset |
| Status line | Yes | Yes | ✔ |
| "Start a Moment" (warm white) and "Invite someone" | Yes | Yes. Start opens One Breath; the demo's Moment-type picker is not built. Invite opens the existing invite form in place | ◐ feature |
| "Your Circle · n": rows with initials, name, one line, chevron | Yes | Yes. Tapping a row shows Remove (the demo opens a member screen, which is not built) | ◐ feature |
| "Available" pill on a person | Yes | **Not shown**: there is no availability data | ✘ data |
| "Pending": rows with a pill | Yes | Yes; the pill is "Revoke", which is the action available | ◐ |
| Card "Choose what your Circle can see · Private by default" | Yes | Yes; opens the privacy promise in place | ✔ |
| Card "Your Moments · Private keepsakes" | Yes | **Not shown**: the gallery is not built | ✘ feature |
| Old header, intro paragraph, "Private by default" notice card, bordered member cards, red avatar ring, always-open invite form | Not in the demo | **Removed / restyled** | ✔ |

**Unchanged:** who is in a Circle, invitations, remove with confirmation, revoke, sharing a Moment, the membership disclosure (still shown), and the rule that no score, HydroState, rank or health data appears in a Circle.

## 3f. Circles · block and report (SS-08, F-S6)

Captured 2026-12-27. Left of each pair is the approved prototype; right is the real app component drawn in a browser at 390 × 844. **These are browser renders, not device screenshots.** The list images use the real `CircleMembersPanel` signed in as a made-up member, with the network answered by the capture page (two made-up people). Nothing here has been seen on a phone.

| | |
|---|---|
| Block or report | ![](circles/block-report/1-block-or-report.png) |
| Block, confirm | ![](circles/block-report/2-block-confirm.png) |
| Blocked | ![](circles/block-report/3-blocked.png) |
| Report | ![](circles/block-report/4-report.png) |
| Report sent | ![](circles/block-report/5-report-sent.png) |

App only (no prototype frame exists for these):

| | |
|---|---|
| The list where the server says the feature is not installed (left) and where it is (right) | ![](circles/block-report/list-row-off-and-on.png) |
| Opened from the list (left); the list after the block was confirmed (right) | ![](circles/block-report/opened-from-list-and-after-block.png) |
| A reason chosen with words typed (left); a report the server refused (right) | ![](circles/block-report/report-chosen-and-refused.png) |

| Element | Prototype | App | Match |
|---|---|---|---|
| Wording of all five screens | Yes | Same, except the line under "is blocked" | ◐ see below |
| "Blocked" second line | "You can unblock anytime in You → Privacy and data." | "You can unblock anytime in Profile → Blocked people." (changed with section 3g, and the image above was taken again then) | ◐ on purpose: the app's tab is called Profile and the row is "Blocked people" |
| Type sizes, weights, card radius, row heights, button heights, spacing | Yes | Same measures | ✔ |
| Distance from the top of the screen | 44pt | 60pt, to clear a real phone's status area and camera cut-out. Everything sits 16pt lower | ◐ platform |
| Back arrow and row chevrons | Drawn icons | Text characters "‹" and "›" | ◐ |
| Secondary text colour | `#C9C5BC` | `#AEAAA3` (`textSecondary`): the app has no token for the prototype's value | ◐ token |
| Outline of the reasons, the text box and the outline buttons | `#3a3833` | `#292A2A` (`border`) | ◐ token |
| A chosen reason | Warm-white outline with a faint warm wash | Warm-white outline on the raised surface colour | ◐ token |
| "Submit report" before a reason is chosen | Dimmed | Dimmed, and cannot be pressed | ✔ |
| Where "Block or report" sits | Third row of a card on a member screen, under "Pause sharing" and "Remove from Circle" | Under "Remove member" where a person's row opens in the list: the member screen and "Pause sharing" are not built | ◐ feature |
| A line saying why something did not go through | Not in the prototype | Added in red above the button; the screen never says "blocked" or "sent" unless the server confirmed it | ✔ rule |

## 3g. Profile · blocked people and Unblock (SS-08, F-S6)

Captured 2026-12-27. **The approved prototype has no frame for this screen**: it only promises one ("You can unblock anytime…"). So there is nothing to set it beside, and it needs a founder's eye rather than a parity tick. It reuses the measures of the block and report screens in 3f (same title size, body text, card, primary button, text button), and the small outline pill the prototype uses for "Revoke" in the Circles list. **These are browser renders of the real app components at 390 × 844, not device screenshots.** People and dates are made up by the capture page. Nothing here has been seen on a phone.

| | |
|---|---|
| "Privacy and your data" in Profile where the server says block and report are not installed (left) and where they are (right) | ![](circles/blocked-people/privacy-card-off-and-on.png) |
| Blocked people (left); the question before unblocking (right) | ![](circles/blocked-people/blocked-people-list-and-confirm.png) |
| After an unblock the server confirmed (left); nobody blocked (right) | ![](circles/blocked-people/unblocked-and-empty.png) |
| The list could not be read (left); an unblock could not be confirmed (right) | ![](circles/blocked-people/list-failed-and-unblock-failed.png) |
| Opened from the Profile row with the network answered by the capture page (left); after unblocking through the real request path (right) | ![](circles/blocked-people/opened-from-profile-and-after-unblock.png) |

| Element | Prototype | App | Match |
|---|---|---|---|
| A Blocked people screen | None | New | No reference: founder review |
| Where it is reached | "You → Privacy and data" (words only) | Profile → "Privacy and your data" card → "Blocked people", its last row | ◐ the app's names |
| Line after a block (image in 3f, "Blocked") | "You can unblock anytime in You → Privacy and data." | "You can unblock anytime in Profile → Blocked people." It wraps to two lines at this width | ◐ on purpose |
| Row style in the privacy card | n/a | The card's own row: same height, type, rule and chevron as "What AFORCE remembers" | ✔ against the app |
| Card unchanged where block and report are not installed | n/a | Identical to today | ✔ |

## 4. Parity checklist — remaining screens

Reference captured means a real image of the prototype exists in this folder. "—" means not yet done.

| Screen / state | Reference captured | App captured | Compared | Corrected | Device |
|---|---|---|---|---|---|
| Home · Moment planned | ✔ | ✔ harness | ✔ | this PR | — |
| Home · nothing planned / new member | — | ✔ harness | — | this PR | — |
| Home · Social tonight | ✔ (seen, not saved) | — | — | — | — |
| Hydration · tab (top, Recent, History) | ✔ | ✔ harness | ✔ | PR #1244 + demo-exact PR | — |
| Hydration · log sheet | — | — | — | — | — |
| Hydration · log result | — | — | — | — | — |
| One Breath · opening screen | ✔ | ✔ harness | ✔ | PR #1245 | — |
| One Breath · Mirror / Plan / Seal / Lock In / Quiet / Return / Replay | — | — | — | — | — |
| Moments · tab (hero, Upcoming, Done, links) | ✔ | ✔ harness | ✔ | PR (Moments) | — |
| Circles · empty / with people / invite / pending / privacy | — | — | — | — | — |
| Moments · Now / Upcoming / Done | — | — | — | — | — |
| Circles · tab | ✔ | — (needs a device) | ✔ | PR (Circles) | — |
| Profile | — | — | — | — | — |
| HydroScan · five steps | — | — | — | — | — |
| Opening / first launch | ✔ (seen, not saved) | — | — | — | — |

## 5. Missing assets register

| # | Asset | Needed for | Status |
|---|---|---|---|
| A1 | Licensed World photography (the prototype has about 116 photos; all are AI samples cleared for TestFlight and investor demos only) | Home hero, Moments cards, Circle cards, One Breath scenes | **Missing.** Register #20, founder decision D8 |
| A2 | The 19 "Activity only" scene assets | Solo Moments (Appendix D §8.1) | Missing |
| A3 | Approved N–И vector | The mark everywhere | Missing; the app uses the typed construction (D10) |
| A4 | Native splash image | App launch | Still the old heavy mark in bone with a red dash (seen in the simulator) |
| A5 | App icon | Home screen | Not inspected |
| A6 | Studio voice lines (46 audio files in the prototype) | One Breath read-backs | Not in the app; production voice undecided (#47) |
| A7 | Social v0.4.1 and HydroScan v2 sources | Circles/Social, HydroScan | Not in the repo (D16) |

## 6. Open design decisions raised by Home

| # | Decision | Recommendation |
|---|---|---|
| H1 | **What the Home ring shows.** The prototype's ring is intake ÷ target, labelled "HydroState". In the app HydroState is the 0–100 score. | Keep the score: it is what "HydroState" means everywhere else. Julius to confirm |
| H2 | **"Log a drink" vs "Log water".** The spec (register #40) wants "Log a drink" with a drink choice. Home's sheet logs water only. | Keep "Log water" until the drink-choice sheet is wired, then rename. Labelling a water-only sheet "Log a drink" would mislead |
| H3 | **Gutter.** Prototype 20pt; an earlier founder decision (D6) set 32pt. | Adopt 20pt screen by screen as each is rebuilt |
| H4 | **May internal TestFlight builds show the prototype's AI sample photos?** The spec clears them for TestFlight and investor demos. | Founders' call (D8). The Home hero is built to take a photo the moment this is answered |
| O1 | **One Breath's opening screen** now follows the demo's layout, but Send still goes to the fixed-rules review, not a conversation (C3). | Keep until C3 is decided |
| O2 | **Hold to speak.** The prototype holds; the app taps. Hold needs the safeguards in the orb gesture audit (accidental recording, the Seal boundary). | Keep tap until those are built and tested on devices |
| O3 | **"Use reservation details"** is removed from the screen (spec + demo). Its code and three skipped tests remain. | Confirm, then delete the code and tests |
| Y1 | **Above the target.** The app now shows "262 oz" and "273% of starting target" with a full ring and no caution. No overdrinking rule exists (stop-ship RA-N9). | Keep the plain facts; wording of any caution is Julius's |
| H5 | **Confidence line** beside the reading is not in the prototype. | Keep: stop-ship SS-22 depends on it |
