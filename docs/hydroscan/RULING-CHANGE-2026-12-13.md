# HydroScan ruling changes — 13 December 2026

Approved by Brandon on 13 December 2026, after the audit of the app prototype
("Every tab, one system.") against the app. Julius has not reviewed these yet.

1. **Smart Capture is hidden outside local and internal builds.** It sends a
   photograph to the server and on to a vision model with no consent step and
   no retention rule (stop-ship SS-10, still open). It comes back when both
   exist. Code: `smartCaptureAvailable` in `featureFlags/flags.ts`.
2. **The film layout may show in the beta build.** This changes the 21 November
   ruling ("for the flagged reader only"). A build shows it only when it sets
   `EXPO_PUBLIC_CAP_HYDROSCAN_FILM=true`; internal builds keep their Developer
   toggle. The label is still read on the phone and nothing is sent.
3. **The HydroState number may show on the Done screen.** This reverses D1
   ("no score on Scan") for the Done screen only, in the film layout, for a
   log that moved HydroState. It is the real score before and after. Nothing
   else on Scan shows a score. Code: `HydroScanDropOverlay`, `HydroScanDrop`.
4. **The lock light is bone, not red.** The orb is the only red light.

Not changed: Level still shows a dash; only plain water moves HydroState;
alcohol is refused; no sound (needs designed audio); the cloud in The Drop is
a plain sphere, not a container shape.
