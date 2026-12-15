# Travel monitor: is it safe to run on more than one server?

**Date:** 14 December 2026. **Method:** read `artifacts/api-server/src/lib/travel/monitor.ts` and `repository.ts` in full. Nothing was run against a live database.

## Answer

**Yes, by design. It does not block running a second server.** Each piece of work is claimed in the database before it is done, so two servers cannot pick up the same piece at the same time.

This corrects the Phase 1 remediation package, which said the monitor had no claim step. That was wrong: a search missed the claim because it lives in the repository file, not the monitor file.

One thing is unproven and should be closed before a second server is switched on: no test races two database connections against these claims. The reasoning below is from reading the SQL.

## How duplication is prevented

| Step | Protection | Where |
|---|---|---|
| Choosing which members to check | One statement claims up to 2 members, skipping any row another server has locked, and marks each as leased for 3 minutes and not due again for 5 | `claimOwners` |
| Recording a flight change | Runs inside a transaction that locks the member's row. A snapshot older than the stored one is ignored | `observe` |
| Creating an alert | The alert has a unique key per member, device and change. A second insert of the same change does nothing | `observe` |
| Choosing which alerts to send | Claims up to 5, skipping locked rows, with a 2-minute lease | `claimAlerts` |
| Sending to a device | A device can be claimed for sending once per 30 seconds and receives at most one push per 10 minutes | `claimDevice` |
| Clocks | Leases use the database's clock, so two servers with different clocks agree | all of the above |

Every deploy already runs two copies for a short time while the old one drains, so these protections are exercised today.

## What is left

| Risk | Likelihood | Effect | Recommendation |
|---|---|---|---|
| **A push is sent twice.** If a server is stopped after the push service accepts a message but before the result is saved, the alert is retried after its lease expires | Low. A window of milliseconds, on a crash or restart | A member receives the same "Travel update available" notification twice. No data is changed | Accept for beta. To close it, save "sent" before calling the push service and reconcile from the receipt |
| **Checks fall behind as travellers grow.** Each server claims 2 members a minute and each member is due every 5 minutes, so one server keeps up with about 10 actively monitored travellers | Certain above about 10 at once | Flight updates arrive late. Nothing is duplicated or lost | Not a duplication risk. Raise the batch size or add servers before travel opens beyond the current allow-list |
| **No two-connection test.** The existing tests use a single in-process connection, which cannot show two servers contending | — | The safety above is reasoned, not demonstrated | Add a test to the database lane that races two connections on `claimOwners` and `claimAlerts` and asserts no member or alert is claimed twice. Do this before enabling a second server |

## Whether it is running in production

The monitor only starts when three travel settings are `true`, a bridge key is present and the Clerk webhook secret is present. All six variable names exist on the production service. Their values were not read, so whether the monitor is actually running there is unverified.

## Other background work

Checked earlier in Phase 1: the signup notification worker skips locked rows, and the WHOOP and Oura sweeps take database advisory locks. Those are also safe on more than one server.
