# Account switch on one handset — Beta Sprint 001

Status: implemented on a branch, **not run under Vitest and not run on a device** by the author.
Checked with a plain-Node harness only (see "Evidence"). No flag, build, deployment, database or
workflow was changed, and no stored record is migrated, copied or deleted.

> **Update, Beta Sprint 002.** The release blocker below is closed for the external beta builds
> only: `beta-external` and `beta-external-apk` now enforce per-member storage from launch. See
> `MEMBER-ISOLATION-BETA-SPRINT-002.md`. Everything here still describes every other build.

## The defect

`per_user_storage_isolation_enabled` is `false` in `DEFAULT_FLAGS`, which is what every store build
and the `beta-external` profiles run (stop-ship register RA-N2). With it off:

1. every "scoped" key resolves to one bare key shared by everyone on the handset;
2. the scope generation never moved and no store was told the person had changed, so the
   stale-read and queued-write guards never fired and store memory was never dropped;
3. the shell rebuild on identity change existed only when `EXPO_PUBLIC_BETA_STAGING=1`, which the
   external beta does not set, and the React Query cache was one module-level object for the whole
   launch;
4. a departing member's scheduled reminders were never cancelled.

## What this change fixes (2, 3, 4)

- **A departure is a boundary, flag or no flag** (`services/userScope.ts`). When a signed-in
  member signs out or is replaced, the generation bumps and scope-aware stores drop their memory
  in the same tick. A read, queued write, hydrate or commit the departing member started is
  refused or skipped instead of completing in the next person's session. A first sign-in, a
  re-affirmation and a transport failure are not departures and change nothing.
- **The shell is rebuilt in every build** when the member leaves or is replaced
  (`utils/launch/shellSession.ts`, `app/_layout.tsx`), and each shell gets its own React Query
  cache, so the app store, navigation stack, open sheets and cached server responses of the
  departing member go with it. A first sign-in does not rebuild the shell. Staging keeps its key.
- **Reminders** (`services/userScopeCleanup.ts`). The departing member's scheduled
  `aforce.moment.*` and `aforce.cadence.day*` notifications are cancelled. Nothing stored is
  deleted on this path: no WHOOP wipe, no calendar purge (those stay flag-on only).

## What this change does not fix (1) — release blocker

**Device-local storage is still shared with the flag off.** After the boundary, the next member's
stores re-hydrate from the same bare keys. On a handset where A saved Moments, B will see them once
the Moments store loads, a Quiet Moment A locked in will read as active again, and A's reminder
level, voice and unit preferences and notification settings apply to B.

This is pinned as a test (`BLOCKER RA-N2`) so the suite cannot be read as proof of isolation.

### Why it is not closed here

The first version of this branch (`a8fc208`) bound the bare keys to the first member to sign in.
Review rejected that: on a shared phone the first person to sign in after the update is not
necessarily the person whose data is there, so it hands unowned data to whoever arrives first.

The alternatives were checked against the flag-off contract and each breaks it:

| Option | Why not |
|--------|---------|
| Make unowned bare data unreadable by everyone; new writes go to per-member keys | Every existing member loses sight of their own Moments and settings on update. Contradicts the flag-off laws (`storageClassification` "the member's stored value must still be found", "no new key shape may appear while the flag is off"; `identityScopeLaws` A7). It is the isolation cutover under another name. |
| Same, but let a member own the bare keys when the handset is provably clean | "Clean" cannot be established: what a person saves before signing up lands in the bare keys, so their own first sign-in already finds data there. Needs pre-auth writes dropped, which is again the flag-on behaviour. |
| Per-member keys only for the session after a switch | The member's saves from that session are not found after a restart. A save would appear to succeed and then be gone. |

So with the flag off there is no storage change that is both safe and inside the contract. Closing
it is the founder-gated cutover (RA-N2): turn isolation on with the existing quarantine of legacy
bytes (#987, DR-016), accept that existing members start with empty device-local data, and run the
launch-flip lock test and a device pass.

## Other gaps

| # | Gap |
|---|-----|
| 1 | Device-global keys stay shared by design: `aforce.hasCompletedOnboarding` (B can skip onboarding because A finished it), the cart (W2-N4), `@aforce/devMode`, pre-auth activation keys. |
| 2 | The WHOOP token is one global SecureStore key and is not wiped with the flag off. `health_whoop_enabled` is false in store defaults; confirm before enabling WHOOP. |
| 3 | A reminder already delivered stays in the notification centre. Titles are hidden by default (RA-N11). |
| 4 | A's reminders are cancelled at sign-out, but while storage is shared the Moments sync in B's session can schedule them again from A's saved Moments. Follows from the blocker above. |
| 5 | A write the departing member had queued but not started is skipped at the boundary, so an edit made in the instant before sign-out may not be saved. Same behaviour as flag-on. |
| 6 | Signing out replays the opening and Welcome, as staging already did. Not checked on a device. |
| 7 | Live Activity, widgets and Health data were not audited for cross-member state. |
| 8 | `identityScopeLaws` A7 is titled "no transition churns any store" with the flag off. Its case (a first sign-in) still holds; a departure now does reset stores. The title is left as is. |

## Device pass still needed

Two accounts, one handset, external-beta build. As A: save a Moment, lock it in, open a server-backed
screen. Sign out: the sign-in surface shows nothing of A. Sign in as B: no A profile, score, history
or cached screen; no A reminder fires. Expect A's Moments to appear for B (the blocker) and record it.
Repeat with a direct account switch and with a force-quit between steps.

## Evidence

- `services/__tests__/accountSwitchIsolation.test.ts` — 18 cases: unowned data with B first to sign
  in (bytes identical, no owner marker, no storage I/O), the same before auth and with storage reads
  and writes failing, the departure boundary, stale read / queued write / late commit, Moments and
  Quiet memory, non-destructive cleanup, and the pinned blocker.
- `utils/__tests__/launch/shellSession.test.ts` — 8 cases for the shell-rebuild rule.
- Passed in a throwaway Node harness (type stripping, a minimal `vitest` stand-in), together with
  the existing `crossAccountRace`, `userScopeIsolation`, `calendarLocalDeletion` and
  `momentProposalPreferences` suites and the 14 `identityScopeLaws` cases the harness can run.
- **Not run:** `storageClassification`, `clientAnalyticsTransition`, the fake-timer cases in
  `identityScopeLaws`, every render suite, type-check and lint. The consent authority captures the
  scope generation, which now also moves on a flag-off departure, so
  `clientAnalyticsTransition` is the suite most worth watching.
