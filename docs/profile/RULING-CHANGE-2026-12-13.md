# Profile ruling changes — 13 December 2026

Approved by Brandon on 13 December 2026, after the audit of the app prototype
("Every tab, one system.") against the app. Julius has not reviewed these yet.

1. **Profile has three sections.** Under the header the page shows one of
   Performance, Devices or Account at a time, and opens on Performance. This
   replaces the one long page of 29 November (v7.1 S3). It is display only:
   every block is still built once and placed by `PROFILE_PAGE_ORDER`, and a
   section draws its blocks in that order. There is no Developer section; the
   developer blocks sit at the end of Account and are built only where
   developer controls are available.
   - Performance: Gentle hydration (with its flag), performance profile,
     modes and checks, body details.
   - Devices: the provider list, the device-data card, the zero-devices line.
   - Account: everything else, from membership to legal.
   Code: `components/profile/profileTabs.ts`, `ProfileScreenV2`.
2. **Three kinds of row are held to internal builds.** They show only where
   developer controls are available (local development, internal TestFlight,
   demo builds). The screens behind them are unchanged.
   - Achievements ("Streaks · badges · unlock progress").
   - On the Invite card: the tier badge, the progress-to-next-tier line and
     the leaderboard link. The invite code and Share stay for everyone.
   - The Hardware section (PHANTOM Band, CLUTCH Clip).
   Reason: the approved design has no streaks, ranks or unreleased hardware.
3. **Devices has a card on how device data is treated.** Three lines, each
   checked against the code on the day:
   - "A workout or a reminder is never counted as water you drank. Only water
     you log or confirm counts."
   - "If two sources report your sleep or a workout, the amounts are never
     added together."
   - "Device data can change your HydroState. It never changes your lessons,
     your Circle sharing or your daily target."

   Two of the prototype's lines were not used because the app does not do
   them yet: "AFORCE uses one [source] and shows which" (source choice is
   switched off; the score takes the freshest value per measure) and "device
   data can shape a plan line" (no Moment plan reads device data).
   Code: `DEVICE_DATA_RULES`.

Known limits:

- The first device line is not true in internal builds with the PHANTOM Band
  switched on: each band "sip" is logged as water with no confirmation. That
  is off in the beta.
- The hidden screens are closed as well as unlinked. Outside internal builds
  the Achievements and Leaderboard routes return to Profile, and the voice
  command "open rewards" answers "Command not recognized." instead of
  announcing a screen that will not open. The PHANTOM route was already
  closed by its own flag.
- "What AFORCE remembers" stays in Account with the privacy rows; the
  prototype shows it under Performance.
- Not built from the prototype: the photo behind the header, Add a photo,
  the Moment Cards strip, "How AFORCE works", the first-week list, a page per
  device, Settings as its own screen, Shop, Download your data, and the
  "About you" rows of the December 13 prototype (preferred name, pronouns,
  birthday note).
- Still shown and not in the prototype: Membership with Manage and Upgrade,
  height and weight always visible, sweat calculator, sensor import, science
  and weekly report.
