# Circle block and report

Lets a member block someone in their Circle, lift that block, and report someone to AFORCE. Stop-ship item SS-08, build package feature F-S6.

**Status: server code only. Not installed anywhere.** The two tables do not exist in production, so every route below answers `503 circle_safety_unavailable` and the rest of Circle behaves exactly as before. The app has no block or report control yet.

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

## Reviewing reports

| Route | Who | Effect |
|---|---|---|
| `GET /api/admin/circle-reports?include=waiting\|all&limit=` | Admin (`requireAdmin`) | Reports members sent. `waiting`, the default, is the unread ones, oldest first |
| `POST /api/admin/circle-reports/:id/reviewed` | Admin | Marks one as read |
| `GET /api/admin/metrics` → `circleReports.waiting` | Founder | How many are unread. `null` if the table is missing |

Marking a report as read changes nothing about either member. Nothing in this code warns, suspends, removes or contacts anyone: a person does that.

**Not decided or not built:** who the named reviewer is and how fast they answer; any alert when a report arrives (the server cannot send email); what happens to a reported member; a written review procedure.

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

Installing it changes nothing a member can see until an app build with the block and report controls is released.

**To back out:** leave the tables in place. Do not drop them once they hold a block or a report: dropping the blocks table would let blocked people reconnect.

## Tests

```bash
pnpm exec vitest run artifacts/api-server/src/lib/__tests__/circleSafety.test.ts artifacts/api-server/src/routes/__tests__/circleSafety.test.ts artifacts/api-server/src/routes/__tests__/circleReportsAdmin.test.ts
```

The first file runs the real functions against an in-memory PostgreSQL whose tables are created by the migration file itself.
