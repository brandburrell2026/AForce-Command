# Reviewing Circle reports

How a report a member sends from "Block or report" gets read by a person at AFORCE. Stop-ship item SS-08, build package feature F-S6.

**Status: DRAFT. Not in force.** Julius and Brandon have not approved it, and nobody has been named as the reviewer. Lines marked *proposed* are suggestions to accept or change. The code this describes is in `docs/runbooks/circle-safety.md`.

## What the app promises the member

The app says two things about a report, and this procedure has to make them true:

- "This goes to AFORCE for review."
- The reported person "isn't told who reported or why".

It promises no time and no outcome.

## Who

| Role | Person | Needs |
|---|---|---|
| Reviewer | **Not named yet** | An AFORCE sign-in with the admin role |
| Stand-in when the reviewer is away | **Not named yet** | The same |

One reviewer at a time. The reviewer says who covers before they are away.

## When

- *Proposed:* once a day, every day that anyone outside AFORCE can use Circles.
- *Proposed:* every report is read within one day of being sent.
- Nothing tells the reviewer a report has arrived. The server cannot send email, so the check has to be a habit. The number waiting is `circleReports.waiting` in the admin numbers (`GET /api/admin/metrics`).

## Steps

There is no screen for this yet. The reviewer calls two routes while signed in as an admin.

1. Read the ones waiting, oldest first: `GET /api/admin/circle-reports`. Add `?include=all` to see ones already read.
2. For each report, read what it holds:

   | Field | Meaning |
   |---|---|
   | `reason` | One of: unwanted invitations, harassment, impersonation, other |
   | `details` | The reporter's own words, if they wrote any |
   | `reportedName` | The Circle name the reported person had chosen, copied when the report was sent |
   | `sharedMoments` | Titles of Moments the reported person had shared with the reporter, copied when the report was sent |
   | `reporterUserId` | Who sent it. Empty once that person has deleted their account |
   | `reportedUserId` | Who it is about |
   | `sentAt`, `reviewedAt` | When it was sent, and when it was marked as read |

3. Decide what to do (next section).
4. Mark it as read: `POST /api/admin/circle-reports/<id>/reviewed`. This records that someone read it and nothing else. It does not warn, suspend, remove or contact anyone.

## What the reviewer can do

| Step | Possible today | Notes |
|---|---|---|
| Read it and mark it as read | Yes | |
| Tell both founders the same day | Yes | *Proposed* for any report that describes a threat of harm, involves someone who may be under 18, or is the second report about the same person |
| Contact the reporter | No route for it | Would be by hand, and only if the founders decide AFORCE does this |
| Warn, suspend or remove the reported member | **No** | No such tool exists. Removing an account by hand needs explicit founder approval each time (founder direction, 2026-12-14) |
| Report something to the police or another authority | Not decided | For counsel. AFORCE is not an emergency service and the app does not say it is |

The reporter can already block the person themselves; a report does not block for them.

## Never

- Never tell the reported person who reported them or what was said. This includes hinting ("someone in your Circle").
- Never copy a report's words, a name, a member id or a Moment title into GitHub, a pull request, an issue, Slack, email or a screenshot. **This repository is public.**
- Never look up a reporter or a reported member in other systems out of curiosity. Open what the decision needs.
- Never mark a report as read without reading it.

## Where the decision is written down

**Not decided.** The report keeps only the time it was read. If the founders want a record of what was decided and why, it needs a private place that is not this repository. Until one is chosen, the reviewer tells both founders what they decided for anything beyond "read, no action".

## How long a report is kept

**Not decided; for counsel.** Today a report stays until it is removed by hand. A report about a member is removed when that member deletes their account. A report a member sent is kept when they delete their account, with the sender cleared.

## What Julius and Brandon need to decide

1. Who the reviewer is, and who stands in.
2. Whether "once a day, read within one day" is the rule.
3. What AFORCE does about a reported member, and who is allowed to do it.
4. Whether AFORCE ever replies to a reporter.
5. Where decisions are recorded.
6. With counsel: how long reports are kept, and when something is passed to an authority.
7. Whether to build a screen for this and an alert when a report arrives.

Block and report should not be installed (the migration in `circle-safety.md`) until at least 1 and 2 are answered.
