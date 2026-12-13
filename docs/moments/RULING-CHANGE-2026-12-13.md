# Moments tab ruling changes — 13 December 2026

Approved by Brandon on 13 December 2026, after the audit of the app prototype
("Every tab, one system.") against the app. Julius has not reviewed these yet.

1. **The tab lists everything ahead.** "Coming up" shows every Moment from the
   start of today onward. Before this the tab showed only Moments inside the
   24-hour surfacing horizon, so a Moment planned for Saturday was missing on
   Tuesday. This is display only: recommendations, reminders and Home's next
   Moment keep the 24-hour horizon (`MOMENT_SURFACE_HORIZON_HOURS`).
   Code: `listedMoments`, `useMomentsData().listed`.
2. **A Moment under way is on the tab.** A sealed Moment whose start has
   passed and that is not finished is listed first, under "NOW", with
   "Started 7:30 PM · Locked in" or "· Sealed". Before this it was on neither
   list. Code: `momentsModel().live`, `MomentsCinematic` (`live`).
3. **A sealed Moment opens in One Breath.** Tapping a sealed Moment (waiting,
   under way or returned) opens One Breath on that Moment, which shows Lock
   In, Quiet or the one-question Replay according to what the store holds.
   Before this every tap opened the four-chapter screen, which has no Replay,
   so "Replay ready" rows and Home's "Replay · 1 question" card could not
   reach it. An unsealed Moment keeps its own screen. One rule serves the
   Moments tab, the Home hero and cards, and the Calendar.
   Code: `utils/oneBreath/momentRoute.ts`.
4. **The Calendar lists everything ahead.** The Calendar page's day strip
   and rows now read the same full list as the tab, so a Moment planned for
   next week has a dot on its day and a row. Before this the page read the
   24-hour list, while its link said "All Moments" and its strip showed
   fourteen days. Phone-calendar suggestions and "changed event" flags keep
   the 24-hour list; that part is behind `moments_calendar_enabled`, which
   stays off, and with it on a dot is drawn only for a day that also has a
   row. Code: `MomentsCalendarScreen` (`listed`).

Unchanged: the 29 November ruling (v7.1 S5) that the tab has no hero and no
Plan button outside the empty card. The prototype has both; restoring them
needs a new ruling.

Known limits:

- An unsealed Moment that has started is on neither list. The app has no
  approved wording for it.
- "Done" lists today's Moments only. One returned from yesterday is not on
  the tab, though Home's Replay card still shows it for its window.
- Not built from the prototype: the photo hero, "Plan a Moment · say it",
  the "uses 1 lesson" line, and the sealed-plan Moment detail screen.
