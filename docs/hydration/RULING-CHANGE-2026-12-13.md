# Hydration tab ruling changes — 13 December 2026

Approved by Brandon on 13 December 2026, after the audit of the app prototype
("Every tab, one system.") against the app. Julius has not reviewed these yet.

1. **The daily figure is back on the Hydration tab.** This reverses v7.1 S2 of
   29 November ("Hydration shows confirmed ounces only"). It is always worded
   as a "starting target" while it is the same for every member (RA-N8), and
   the approved line ("…the same for every member. It is not a personal
   recommendation.") sits behind "How the target works". The figure is
   displayed only; the tab does not set it. Code: `hydrationHero`,
   `hydrationMeter`, `HydrationV71` (`target`).
2. **The Week / Month History chart is back on the tab.** This reverses D10 of
   29 November ("drop the chart, keep a row"). The row to the full history
   screen stays under it. A day can be tapped to read it out. Missed days are
   not flagged. Code: `HydrationHistory`.

How the app differs from the prototype, on purpose:

- No red on the meter or the chart except the small Moment mark. The
  prototype lights the last meter mark and today's top cell red; here they
  are the brightest bone mark, because red on an intake meter reads as a
  status colour.
- "Log a drink" and "Scan" keep their names (ruling H1) and their place.
- The HydroState card, the HydroScan card and the Today list stay.
- On the first day the large number is a dash, not a zero.
- A past day with nothing on the books reads "NOTHING RECORDED".

Not built: the "Shortcut" card (needs a scan count and one-tap presets that
do not exist), the "Watch it operate" demo button, and the "Updating from
Apple Health…" loader.
