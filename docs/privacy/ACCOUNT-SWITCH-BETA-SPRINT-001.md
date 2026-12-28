# Account switch on one handset — Beta Sprint 001

Status: implemented on a branch, **not run under Vitest and not run on a device** by the author.
Checked with a plain-Node harness only (see "Evidence"). No flag, build, deployment, database or
workflow was changed.

## The defect

`per_user_storage_isolation_enabled` is `false` in `DEFAULT_FLAGS`, which is what every store build
and the `beta-external` profiles run (stop-ship register RA-N2). With it off:

- every "scoped" key resolved to one bare key shared by everyone on the handset;
- the scope generation never moved and no store was told the person had changed, so the stale-read
  and queued-write guards never fired;
- the shell rebuild on identity change existed only when `EXPO_PUBLIC_BETA_STAGING=1`, which the
  external beta does not set.

So A → sign out → B, or A → B directly, left B looking at A's Moments, an active Quiet Moment, A's
reminder settings and A's cached server responses, and A's scheduled reminders could still fire.

## What changed

1. **The bare-key namespace has one owner** (`services/userScope.ts`). The first member to
   authenticate after the marker `aforce.identity.legacyNamespaceOwner` has been read becomes the
   owner and keeps the bare keys exactly as they are. Any other member gets `${base}:${userId}`
   (the cutover's key shape). A signed-out handset that has an owner reads empty and drops writes.
   An identity that is not known yet waits; one that cannot be known is refused.
2. **Every change of hands is now a real transition with the flag off.** The generation bumps and
   every scope-aware store drops its memory in the same tick, so a read or queued write issued by A
   that completes in B's session is refused or skipped (the existing W1–W4 guards, now live).
3. **Reminders** (`services/userScopeCleanup.ts`). When a member leaves, their scheduled
   `aforce.moment.*` and `aforce.cadence.day*` notifications are cancelled. Nothing stored is
   deleted on this path: no WHOOP wipe, no calendar purge. Those remain flag-on only.
4. **The shell is rebuilt in every build** when the signed-in member leaves or is replaced
   (`utils/launch/shellSession.ts`, `app/_layout.tsx`), and each shell gets its own React Query
   cache. A first sign-in does not rebuild the shell. Staging keeps its existing key.

Nothing is copied, renamed, migrated or deleted. The flag is not turned on.

## Behaviour to expect on a device (not verified)

- Signing out replays the opening and Welcome, as a cold signed-out launch does. This is what
  staging already did.
- A second member starts with empty device-local data (Moments, voice and unit preferences,
  reminder level, notification settings). Anything they saved before signing in on a handset that
  already has an owner is not kept.
- On a handset with an owner, storage reads now wait for Clerk to answer instead of being served
  immediately. If Clerk never answers they fail after the 8-second watchdog, as they do flag-on.
- The owner's cached data is no longer readable while signed out.

## Remaining release blockers

These are not fixed by this change. Complete isolation needs the founder-gated cutover (RA-N2).

| # | Gap | Why it is not fixed here |
|---|-----|--------------------------|
| 1 | **Handsets already used by more than one member.** The bare keys already hold mixed data; whoever signs in first after this update becomes the owner and keeps reading it. | Separating it means attributing or quarantining legacy bytes, which is the cutover migration (#987, DR-016). |
| 2 | **The owner's data stays in unscoped keys.** Only the routing protects it. | Moving it is a migration. |
| 3 | **Device-global keys are still shared**: `aforce.hasCompletedOnboarding` (B can skip onboarding because A finished it), the cart (`store/useCartStore.tsx`, W2-N4), `@aforce/devMode`, pre-auth activation keys, analytics pending/id keys. | Classified device-global by design (`storageClassification.test.ts`); changing them is outside a focused fix. |
| 4 | **WHOOP token** is one global SecureStore key and is not wiped with the flag off. | Wiping is destructive. `health_whoop_enabled` is false in store defaults, so it should not be linkable in the external beta; confirm before enabling WHOOP. |
| 5 | **Calendar-derived data of a non-owner is not deleted at sign-out** (O-2 runs flag-on only). It is unreadable by others but remains on disk. | Deleting is destructive. |
| 6 | **A reminder that has already been delivered** stays in the notification centre with whatever it showed. Titles are hidden by default (RA-N11). | Not addressable without clearing delivered notifications; not attempted. |
| 7 | **Reminders scheduled by a build before this one** are cancelled only when that member signs out in this build. A member who was replaced without an in-app sign-out before updating keeps them until then. | Cancelling on arrival would also cancel the arriving member's own reminders. |
| 8 | **Live Activity / widget / Health data** were not audited for cross-member state. | Out of the bounded scope. |
| 9 | **The owner marker is written best-effort.** If the app is killed before the write lands, the next launch has no owner and the first member to sign in claims the bare keys. | A blocking write would put storage I/O inside the synchronous transition. |
| 10 | **Not run on iOS or Android, and not run under the repo's Vitest suite by the author** (dependencies were not installed; no network beyond git). | Needs Codex's Vitest run and a two-account device pass. |

## Device pass still needed

Two accounts, one handset, external-beta build: save a Moment and lock it in as A; sign out; confirm
the sign-in surface shows nothing of A; sign in as B; confirm no Moments, no Quiet, no A reminder
fires; save a Moment as B; sign out; sign in as A; confirm A's Moment is back and B's is absent.
Repeat with a force-quit between each step, and once with a direct account switch.

## Evidence

- `services/__tests__/accountSwitchIsolation.test.ts` — 21 cases over the real state machine,
  storage facade, Moments store and Quiet check.
- `utils/__tests__/launch/shellSession.test.ts` — 8 cases for the shell-rebuild rule.
- Both files, plus the existing `calendarLocalDeletion.test.ts`, passed in a throwaway Node
  harness (type stripping and a minimal `vitest` stand-in). The harness could not run the other
  existing scope suites (`it.each`, fake timers, React), so those are unverified here.
