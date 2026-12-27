# Circle block and report

Lets a member block someone in their Circle, lift that block, and report someone to AFORCE. Stop-ship item SS-08, build package feature F-S6.

**Status: server and all the app's screens (block, report, blocked people with Unblock) are written. Not installed anywhere.** The two tables do not exist in production, so every route below answers `503 circle_safety_unavailable`, the app hides its control, and the rest of Circle behaves exactly as before.

## What it does

| Action | Route (under `/api/circle`) | Effect |
|---|---|---|
| Can it be used here | `GET /safety/status` | `{ available }`. True once the tables exist |
| Block | `POST /blocks` `{ memberUserId }` | Ends the connection for both people, as Remove does, and stops any Moments shared between them. Neither can connect to the other again while the block stands |
| My blocks | `GET /blocks` | The people the caller blocked. Never who blocked the caller |
| Unblock | `DELETE /blocks/:blockedUserId` | Lifts the caller's own block. Does not reconnect anyone |
| Report | `POST /reports` `{ memberUserId, reason, details?, requestId }` | Saves one report for review. Answers with an id and a time only |

Rules the tests hold in place:

- Only someone in your Circle can be blocked or reported.
- The blocked person is not told. If they try the blocker's invitation code they get the same answer as for a code that does not exist, and the invitation is not used up.
- The person who blocked gets `409 member_blocked` if they try the other person's code, so the app can tell them to unblock first.
- No member route reads a report back. The reporter cannot see it again and the reported member never can.
- A report copies the other member's Circle name and the titles of Moments they had shared with the reporter, because blocking removes both. Nothing the reporter shared is copied.
- `requestId` is made up by the app once per report. A retry or double tap with the same one saves a single report.
- A member can send at most 20 reports in 24 hours and 10 a minute.
- Reasons are `unwanted_invites`, `harassment`, `impersonation`, `other`. Details are optional, up to 1000 characters.
- These routes are not switched by `CIRCLE_MEMBERSHIP_ENABLED`. Turning invitations off in an incident does not take away block and report.
- Logs hold an event name, a count or a report id. Never a member id, a name, a reason or the words of a report.

## In the app

| Piece | File |
|---|---|
| "Block or report" row under a person in the Circles list | `components/community/CircleMembersPanel.tsx` |
| The five screens (choose, confirm block, blocked, report, report sent) | `components/community/CircleSafetyScreen.tsx` |
| "Blocked people" row in Profile, under "Privacy and your data" | `components/profile/BlockedPeopleRow.tsx` (handed to `ProfilePrivacyCard.tsx`) |
| The Blocked people screen (list, confirm unblock) | `components/community/CircleBlockedPeopleScreen.tsx` |
| Calls to the routes above | `services/circleSafetyService.ts` |
| Wording, six languages | `locales/*.json` → `community.safety`, `community.blocked` |

- Both rows ("Block or report" in the Circles list, "Blocked people" in Profile) are shown only after `GET /safety/status` answers `{ "available": true }`. Any other answer, an error or no connection hides them. Nothing else in Circles or Profile changes.
- Block asks first. There is no Undo. The screen says "is blocked" only after the server confirmed it, then the list is read again.
- A report needs one of the four reasons. It does not block: "Also block" is offered afterwards and asks first.
- A second tap while a request is going out sends nothing. Trying the same report again reuses its `requestId`; changing the reason or the words makes a new one.
- When the server refuses, the screen says why in one line (not installed here, no longer in your Circle, today's limit, too fast, signed out, could not confirm) and keeps what was typed.
- After a block the screen says: "You can unblock anytime in Profile → Blocked people." Using the code of someone you blocked says the same place. The prototype says "You → Privacy and data"; the app's tab is called Profile, so the line names what the member will see.
- Blocked people lists who the member blocked, newest first, with the day. It is read from the server each time it opens and is never kept between members. It says "You haven't blocked anyone" only when the server answered with an empty list; a list that could not be read says so and offers "Try again".
- Unblock asks first and says what it does not do: it does not put anyone back in a Circle, and the other person is not told. The person leaves the list only after the server confirmed it.
- The unblock route answers with no body (204). The app's Circle request helper used to read a body from every answer, which would have shown a successful unblock as a failure; it now accepts an empty 204.
- **A build without the Blocked people screen cannot lift a block.** Only install block and report once every build testers hold includes it.
- The wording in Spanish, French, German, Portuguese and Italian was drafted by AI and needs a native reader. Arabic, Hindi, Japanese, Korean and Chinese show English.
- Not seen on a phone. Browser renders are in `docs/visual-parity/README.md` sections 3f and 3g. The prototype has no frame for Blocked people.

## Reviewing reports

| Route | Who | Effect |
|---|---|---|
| `GET /api/admin/circle-reports?include=waiting\|all&limit=` | Admin (`requireAdmin`) | Reports members sent. `waiting`, the default, is the unread ones, oldest first |
| `POST /api/admin/circle-reports/:id/reviewed` | Admin | Marks one as read |
| `GET /api/admin/metrics` → `circleReports.waiting` | Founder | How many are unread. `null` if the table is missing |

Marking a report as read changes nothing about either member. Nothing in this code warns, suspends, removes or contacts anyone: a person does that.

The review procedure is drafted in `docs/runbooks/circle-report-review.md`. It is not in force: the founders have not approved it.

**Not decided or not built:** who the named reviewer is and how fast they answer; any alert when a report arrives (the server cannot send email); what happens to a reported member; a screen for reading reports.

## Account deletion and data export

| Table | The member deletes their account | Download my data |
|---|---|---|
| `aforce_circle_blocks` | Removed, whether they blocked or were blocked | Their own blocks with dates. The other member's name is left out |
| `aforce_circle_reports` | A report they **sent** is kept with the sender cleared. A report **about** them is removed | Reports they sent: reason, details, date. The other member's name and Moments are left out |

Both report rules are flagged for counsel in `lib/db/src/accountDeletionRegistry.ts`.

## To install it (needs founder approval; a production database change)

1. Apply `lib/db/migrations/20261227_circle_blocks_reports.sql`. It creates two empty tables and their indexes and touches nothing else. It can be run twice safely.
2. No restart and no variable. The routes check for the tables on each call.
3. Check: signed in, `GET /api/circle/safety/status` answers `{ "available": true }`.

Installing it changes nothing a member can see until an app build with the block and report controls is released. Once such a build is out, installing it makes "Block or report" appear for those members straight away, with no new build. Wait for a build that includes the Blocked people screen, and a named reviewer, first.

**To back out:** leave the tables in place. Do not drop them once they hold a block or a report: dropping the blocks table would let blocked people reconnect.

## Tests

```bash
pnpm exec vitest run artifacts/api-server/src/lib/__tests__/circleSafety.test.ts artifacts/api-server/src/routes/__tests__/circleSafety.test.ts artifacts/api-server/src/routes/__tests__/circleReportsAdmin.test.ts
```

The first file runs the real functions against an in-memory PostgreSQL whose tables are created by the migration file itself.

App:

```bash
pnpm exec vitest run artifacts/aforce-os/services/__tests__/circleSafetyService.test.ts artifacts/aforce-os/utils/__tests__/circleSafetyCopy.test.ts artifacts/aforce-os/components/community/__tests__/circleSafetyScreen.render.test.tsx artifacts/aforce-os/components/community/__tests__/circleMembersPanelSafety.render.test.tsx artifacts/aforce-os/utils/__tests__/circleBlockedCopy.test.ts artifacts/aforce-os/components/community/__tests__/circleBlockedPeopleScreen.render.test.tsx artifacts/aforce-os/components/profile/__tests__/blockedPeopleRow.render.test.tsx
```
