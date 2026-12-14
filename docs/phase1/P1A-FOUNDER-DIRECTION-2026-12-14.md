# Phase 1 founder direction — recorded 14 December 2026

**What this is:** a record of the direction Brandon gave when approving package P1-A, so later phases can be reconciled against it. It records decisions; it authorises no work beyond P1-A.

**Julius:** not yet recorded as having reviewed these. Items that change what a member sees or pays (the AI allowances, offline logging, account handling) should go to him before they are built.

## Direction for the phases that follow

| # | Direction | Status today (verified in the repository on 14 December) | What it authorises now |
|---|---|---|---|
| 1 | Add Sign in with Apple. Keep Google. | The app offers Google and email with password. There is no Apple sign-in code. Apple requires it of any iOS app that offers another third-party sign-in | Planning only. See the Clerk checklist |
| 2 | Use PostgreSQL for shared limits during beta | Rate limits and the Concierge daily cap live in each process's memory. They reset on restart and would not be shared between two servers | Nothing built. The AI usage ledger (P1-A) is the first shared table this will read |
| 3 | Evaluate Redis when measured demand justifies it | No Redis is configured. The cache check reports "memory mode" | Nothing. Revisit with measurements |
| 4 | Enable offline hydration logging after testing | The outbox exists (`services/intakeOutbox.ts`) behind `offline_intake_outbox_enabled`, which is off | Nothing. The flag stays off until tested |
| 5 | Evaluate privacy-controlled Sentry | No crash reporting is installed | Evaluation only |
| 6 | Clean start for disposable tester accounts only | Every account is on the Clerk development instance. How many there are, and whether any belongs to a real member, is unverified | Nothing. See the standing rule below |

## Standing rule on accounts

> Do not delete, abandon or migrate any existing member account without an inventory, backup, identity mapping and explicit approval.

A clean start is approved only for accounts shown to be disposable tester accounts. Before any account is left behind on the old sign-in instance, all four of these must exist:

1. **Inventory:** every account on the current instance, with who it belongs to and whether it is a tester.
2. **Backup:** a restorable copy of the database taken before the change.
3. **Identity mapping:** for each account that is kept, its old id and its new id.
4. **Approval:** Brandon's explicit go-ahead for that list.

None of the four exists today.

## What P1-A itself covers

| Section | Outcome |
|---|---|
| 1. Railway health check | Prepared in a pull request. Not deployed. Staging rehearsal still owed |
| 2. Server kill switches | Four switches wired and tested |
| 3. AI usage tracking | Table, migration and recorder built and tested. Not applied to any database |
| 4. Concierge daily cap | Lowered from 150 to 25. Further controls evaluated, not activated |
| 5. This record | This document |
| 6. Clerk parallel planning | Founder checklist written. Travel monitor investigated |

## Limits that stay in force

No merge, deploy, purchase, production credential change, production database migration, account deletion or paid load test without a separate approval. Nothing beyond P1-A without separate authorisation.
