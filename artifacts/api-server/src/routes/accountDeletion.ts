/**
 * Account-level health-data deletion (Lane F5: privacy/disconnect/
 * deletion enforcement).
 *
 *   POST /api/account/delete-health-data   (requireAuth)
 *     Cascades a HARD delete of every piece of health/biometric data
 *     this server holds for the calling user, across all four
 *     wearable integrations (WHOOP, Garmin, Oura, Strava) regardless of
 *     which are currently connected:
 *       1. Provider token rows — WHOOP + Garmin + Oura + Strava, each
 *          via that provider's existing `TokenStore.clear()`. The WHOOP
 *          token store (`createDrizzleWhoopTokenStoreForUser`) is
 *          imported from `@workspace/db` (lib/db) here — that's a data
 *          deletion, not a behavior change to the frozen
 *          `routes/whoopOAuth.ts` route file, so it's in scope for this
 *          lane per the WHOOP freeze.
 *       2. In-flight OAuth "auth-state" rows — the short-lived
 *          `aforce_{whoop,garmin,oura,strava}_auth_states` PKCE/state
 *          rows written at `/oauth/start` and normally consumed (single-
 *          use DELETE) at `/oauth/callback`. An abandoned flow can leave
 *          one behind; this step guarantees none survive account
 *          deletion even if a flow was mid-flight.
 *       3. `aforce_user_state.biometrics` — set to NULL (every
 *          provider's snapshot at once, not a per-provider `#-`; this is
 *          account deletion, not a single disconnect).
 *       4. `HealthRecordsRepo.purgeUser` — HARD delete of every
 *          canonical health record (health-core record plane),
 *          tombstoned or not. This is the one place `purgeUser` (as
 *          opposed to `tombstoneProvider`) is the correct verb — account
 *          deletion is not keep-history-by-default like a single
 *          provider disconnect (product ruling D9 only covers
 *          disconnect, not account deletion).
 *
 *     Circle sharing consent is revoked in the same transaction, including
 *     stale-write protection. Membership and recorded hydration history remain;
 *     sharing that history again requires fresh explicit consent.
 *
 *     Idempotent: every step is a DELETE/no-op-safe operation (empty
 *     token stores stay empty, empty auth-state tables stay empty,
 *     `biometrics = NULL` on an already-null column is a no-op update,
 *     `purgeUser` on an already-empty user returns `purged: 0`).
 *     Calling this endpoint twice in a row is a safe, indistinguishable
 *     no-op the second time.
 *
 *     Sync-state / cursor storage: NONE EXISTS. Verified by grep over
 *     `lib/db/src/schema/aforce.ts` for
 *     `cursor|sync_state|last_sync|watermark|checkpoint|since_token|
 *     next_token` — zero matches. The fetch sweep paginates with a
 *     keyset over `aforce_{provider}_tokens.(updated_at, user_id)`, so
 *     the "cursor" is the token row itself and step 1 already deletes
 *     it; there is no separate per-user cursor table to cascade into.
 *     `routes/__tests__/providerDisconnectMounts.test.ts` pins that with
 *     a schema-drift guard so adding one without extending this cascade
 *     turns the suite red.
 *
 *     Scope: HEALTH data only, per the route name. This does NOT delete
 *     the user's AForce account itself (aforce_users row), intake/
 *     hydration history, referrals, circle membership, or Stripe/
 *     billing state — a full-account-delete endpoint (if/when built) is
 *     a superset that would call this plus those additional cascades.
 *     Scoping it this way keeps this lane's blast radius to exactly the
 *     wearable/health surfaces Lane F5 owns.
 *
 * Mount: this is a NEW router (not an extension of `routes/privacy.ts`,
 * which is share-scope/field-visibility settings — a different concern
 * from data deletion) mounted at `/account` in `routes/index.ts`, the
 * only edit made to that file for this lane (see its own comment).
 */

import { Router, type IRouter } from "express";
import { clearCircleSharingForUser } from "../lib/circleSharing";
import { clearMomentSharesForUser } from "../lib/circleMoments";
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Logger } from "pino";
import {
  createDrizzleWhoopTokenStoreForUser,
  createDrizzleGarminTokenStoreForUser,
  createDrizzleOuraTokenStoreForUser,
  createDrizzleStravaTokenStoreForUser,
  createHealthRecordsRepo,
  createConciergeRepo,
  createSpatialStudioRepo,
  runAccountDeletionCascade,
  createAccountDeletionAuthStateDb,
  executeAccountDeletion,
  AI_USAGE_MEMBER_REF,
  type AccountDeletionResult,
  type AccountDeletionCascadeTokenStore,
  type AccountDeletionCascadeAuthStateDb,
  type AccountDeletionCascadeDeps,
} from "@workspace/db";
import {
  destructiveGuards,
  enforceAllowedOrigin,
  type DestructiveRouteDeps,
} from "../middlewares/destructiveGuards";
import { requireRealAuth } from "../middlewares/requireRealAuth";
import { memberRefsForDeletion } from "../lib/aiUsage/pseudonym";
import { clerkClient } from "@clerk/express";
import { getUncachableStripeClient } from "../lib/stripeClient";
import {
  createAccountDeletionBilling,
  createAccountDeletionSignIn,
  SubscriptionCancelError,
  type AccountDeletionBilling,
  type AccountDeletionSignIn,
} from "../lib/accountDeletionExternal";

/** Minimal token-store surface this route needs — any provider's
 *  `{Whoop,Garmin,Oura,Strava}TokenStore` satisfies this. Re-exported
 *  from `@workspace/db`'s cascade module so existing imports of this
 *  name keep working unchanged. */
export type AccountDeletionTokenStore = AccountDeletionCascadeTokenStore;

/** Auth-state-row + biometrics-column cleanup seam. Narrower than the
 *  full `NodePgDatabase` so unit tests can fake it without a real
 *  Postgres — the four DELETEs + one UPDATE are proven against a real
 *  Postgres in
 *  `lib/db/src/__integration__/providerCleanup.integration.test.ts`.
 *  Re-exported from `@workspace/db`'s cascade module (see
 *  `AccountDeletionTokenStore` above). */
export type AccountDeletionAuthStateDb = AccountDeletionCascadeAuthStateDb;

/**
 * `whoopTokenStoreFor` / `garminTokenStoreFor` / `ouraTokenStoreFor` /
 * `stravaTokenStoreFor` / `authStateDb` / `healthRecordsRepo` come from
 * `AccountDeletionCascadeDeps` (`@workspace/db`) — the exact shape
 * `runAccountDeletionCascade` consumes, so this interface and the
 * cascade's own can never drift apart.
 */
export interface AccountDeletionDeps
  extends DestructiveRouteDeps,
    AccountDeletionCascadeDeps {
  log?: Pick<Logger, "info" | "warn" | "error">;
  /**
   * Optional: run the four cascade steps (`runAccountDeletionCascade`,
   * `@workspace/db`) inside a single DB transaction so a step throwing
   * mid-cascade rolls back everything already done, instead of leaving
   * a partial deletion. All four steps are LOCAL data only (token rows,
   * auth-state rows, the biometrics column, the health-records table)
   * — this route makes no external/network calls, so nothing here needs
   * to sit outside the transaction.
   *
   * Left optional and defaulted to the field-by-field calls below (see
   * the handler) so DB-free unit tests that pass plain fakes for
   * `whoopTokenStoreFor` etc. keep working unchanged — those fakes have
   * no real transaction semantics to prove, and proving atomicity against
   * a fake would be theater. The real guarantee is proven against a real
   * Postgres by the Testcontainers fault-injection test in
   * `lib/db/src/__integration__/`. `buildDefaultAccountDeletionDeps`
   * below always supplies this for the production mount.
   *
   * #506 review nit: making this non-optional (with an explicit `null`
   * for unit-test fakes) was considered so a future mount can't
   * silently lose atomicity. Not done here — `destructiveEndpointSecurity
   * .test.ts`'s `accountDeletionHarnessDeps` (a frozen suite for this
   * lane) builds `AccountDeletionDeps` object literals with this field
   * omitted entirely; a required field would fail to compile there.
   * Revisit if that test is ever touched for other reasons.
   */
  runCascadeInTransaction?: (userId: string) => Promise<{ purged: number }>;
  /**
   * Full account deletion (SS-04 stage 2): the health-data cascade plus every
   * table in `ACCOUNT_DELETION_REGISTRY`, in ONE transaction. Absent in
   * DB-free harnesses, in which case `POST /delete` answers 503.
   */
  runFullDeletionInTransaction?: (userId: string) => Promise<AccountDeletionResult>;
  /**
   * Whether `POST /delete` is switched on. Defaults to the
   * `ACCOUNT_FULL_DELETION_ENABLED` environment flag, which is OFF unless set
   * to exactly "true". See `fullAccountDeletionEnabled`.
   */
  fullDeletionEnabled?: () => boolean;
  /**
   * Stage 3: Stripe. Read before anything changes, then cancel. Absent means
   * `POST /delete` answers 503: deletion never runs without the billing step.
   */
  billing?: AccountDeletionBilling;
  /** Stage 3: the Clerk sign-in user. Absent means `POST /delete` answers 503. */
  signIn?: AccountDeletionSignIn;
}

/**
 * `POST /delete` stays OFF until this is set to exactly "true".
 *
 * It is off by default on purpose. Stage 3 (sign-in deletion and Stripe
 * cancellation) is built, but switching it on waits on the second founder
 * sign-off (K-3, Julius) and counsel review of the registry's 14 flagged
 * rows. Only Brandon sets it.
 */
export function fullAccountDeletionEnabled(): boolean {
  return process.env["ACCOUNT_FULL_DELETION_ENABLED"] === "true";
}

/** The exact value the caller must send as `confirm`. */
export const FULL_DELETION_CONFIRMATION = "DELETE";

function errName(err: unknown): string {
  return err instanceof Error ? err.name : "unknown_error";
}

export function buildAccountDeletionRouter(deps: AccountDeletionDeps): IRouter {
  const router: IRouter = Router();

  router.post(
    "/delete-health-data",
    // The single most destructive endpoint on the server: it hard-deletes
    // every physiological record this user has. Origin allow-list ->
    // rate limit -> REAL auth (no DEFAULT_USER_ID dev fallback, in any
    // environment). A tighter bucket than the per-provider disconnects —
    // a legitimate user calls this at most once.
    ...destructiveGuards({
      scope: "account_delete_health_data",
      limit: deps.destructiveRateLimit?.limit ?? 5,
      windowMs: deps.destructiveRateLimit?.windowMs,
      auth: deps.destructiveAuth,
    }),
    async (req, res): Promise<void> => {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "unauthorized" });
        return;
      }
      try {
        let purgedRecords: number;
        if (deps.runCascadeInTransaction) {
          // All-or-nothing: a step throwing here rolls back every step
          // already run in this call, including ones before it. The
          // route still 500s below on failure; a subsequent retry runs
          // the same idempotent cascade against a clean, fully-intact
          // (or fully-purged) state.
          const result = await deps.runCascadeInTransaction(userId);
          purgedRecords = result.purged;
        } else {
          // Legacy/test path — no transactional guarantee, kept only so
          // DB-free unit tests with plain fakes are unaffected. `deps`
          // already satisfies `AccountDeletionCascadeDeps`, so this runs
          // the exact same four-step function
          // (`runAccountDeletionCascade`, `@workspace/db`) as the
          // transactional path above — just without a `tx` behind it.
          const purge = await runAccountDeletionCascade(deps, userId);
          purgedRecords = purge.purged;
        }

        req.log?.info(
          { userId, purgedRecords },
          "accountDeletion:delete-health-data complete",
        );
        res.status(200).json({ ok: true, status: "purged", purgedRecords });
      } catch (err) {
        req.log?.error(
          { userId, err: errName(err) },
          "accountDeletion:delete-health-data failed",
        );
        res.status(500).json({ error: "account_health_delete_failed" });
      }
    },
  );

  const fullDeletionAvailable = (): boolean =>
    (deps.fullDeletionEnabled ?? fullAccountDeletionEnabled)() &&
    Boolean(deps.runFullDeletionInTransaction && deps.billing && deps.signIn);

  // Preview: whether deletion is available, and what it will do to billing,
  // so the app's confirm screen claims only what will happen. Reads only.
  router.get(
    "/delete",
    enforceAllowedOrigin,
    deps.destructiveAuth ?? requireRealAuth,
    async (req, res): Promise<void> => {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "unauthorized" });
        return;
      }
      if (!fullDeletionAvailable() || !deps.billing) {
        res.status(200).json({ available: false });
        return;
      }
      try {
        const billing = await deps.billing.describe(userId);
        res.status(200).json({
          available: true,
          stripeSubscriptionActive: billing.stripeActive,
          shopifySubscriptionActive: billing.shopifyActive,
        });
      } catch (err) {
        req.log?.error({ err: errName(err) }, "accountDeletion:preview failed");
        res.status(502).json({ error: "account_deletion_preview_failed" });
      }
    },
  );

  // Full account deletion (SS-04 stages 2 + 3). Irreversible. Guarded by the
  // same origin allow-list, rate limit and real-auth check as the health-data
  // purge, with a tighter bucket, an explicit confirmation in the body, and
  // an off-by-default switch.
  //
  // Order, and what a failure at each step leaves:
  //   1. Stripe: cancel live subscriptions. This must come first, because the
  //      only link to the Stripe customer is the account row step 2 deletes.
  //      Failure: 502, no data deleted, sign-in kept.
  //   2. Data: one transaction. Failure: 500, no data deleted; the body says
  //      whether step 1 already cancelled a subscription.
  //   3. Clerk: delete the sign-in user. Failure: 502, data deleted, sign-in
  //      kept. The session is still valid, so the member can retry: step 1
  //      finds nothing to cancel, step 2 finds nothing to delete, step 3 runs
  //      again. Clerk answering 404 counts as deleted.
  // Every body names each step's outcome, so the app never shows a deletion
  // that did not happen.
  router.post(
    "/delete",
    ...destructiveGuards({
      scope: "account_delete_full",
      limit: deps.destructiveRateLimit?.limit ?? 3,
      windowMs: deps.destructiveRateLimit?.windowMs,
      auth: deps.destructiveAuth,
    }),
    async (req, res): Promise<void> => {
      // The member is always the authenticated caller. Nothing in the body
      // or the query string can name a different account.
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "unauthorized" });
        return;
      }
      const runFull = deps.runFullDeletionInTransaction;
      const { billing, signIn } = deps;
      if (!fullDeletionAvailable() || !runFull || !billing || !signIn) {
        res.status(503).json({ error: "account_deletion_unavailable" });
        return;
      }
      const confirm = (req.body as { confirm?: unknown } | undefined)?.confirm;
      if (confirm !== FULL_DELETION_CONFIRMATION) {
        res.status(400).json({ error: "confirmation_required" });
        return;
      }

      // 1. Billing. Shopify is read first: its email link goes with the account row.
      let shopifyActive = false;
      let cancelled = 0;
      try {
        shopifyActive = (await billing.describe(userId)).shopifyActive;
        cancelled = (await billing.cancelStripeSubscriptions(userId)).cancelled;
      } catch (err) {
        const partial = err instanceof SubscriptionCancelError ? err.cancelled : 0;
        req.log?.error(
          { userId, err: errName(err), cancelled: partial },
          "accountDeletion:delete billing step failed; no data removed",
        );
        res.status(502).json({
          error: "subscription_cancel_failed",
          subscriptionCancelled: partial > 0,
          dataDeleted: false,
          signInAccountDeleted: false,
        });
        return;
      }

      // 2. Data, all-or-nothing.
      let accountRowDeleted: boolean;
      let review: DeletionReviewSummary;
      try {
        const result = await runFull(userId);
        accountRowDeleted = result.accountRowDeleted;
        review = summariseDeletionReview(result);
        if (!review.complete) {
          // Counts only: never a table row, an address or a member id.
          req.log?.error(
            { ...review },
            "accountDeletion:delete finished with records left for manual review; not reported as complete",
          );
        }
        if (result.skippedTables.length > 0) {
          req.log?.warn(
            { skippedTables: result.skippedTables },
            "accountDeletion:delete tables not present; skipped",
          );
        }
        req.log?.info(
          { userId, tablesPurged: Object.keys(result.purged).length, accountRowDeleted },
          "accountDeletion:delete data removed",
        );
      } catch (err) {
        req.log?.error(
          { userId, err: errName(err) },
          "accountDeletion:delete failed; nothing was removed",
        );
        res.status(500).json({
          error: "account_delete_failed",
          subscriptionCancelled: cancelled > 0,
          dataDeleted: false,
          signInAccountDeleted: false,
        });
        return;
      }

      // 3. Sign-in.
      try {
        const outcome = await signIn.deleteUser(userId);
        req.log?.info({ userId, outcome }, "accountDeletion:delete sign-in removed");
      } catch (err) {
        req.log?.error(
          { userId, err: errName(err) },
          "accountDeletion:delete sign-in step failed; data already removed",
        );
        res.status(502).json({
          error: "sign_in_delete_failed",
          subscriptionCancelled: cancelled > 0,
          dataDeleted: true,
          signInAccountDeleted: false,
          shopifySubscriptionActive: shopifyActive,
          ...review,
        });
        return;
      }

      res.status(200).json({
        ok: true,
        // "deleted" is said only when nothing was left for a person to
        // review. Otherwise the account is gone and the answer says, in the
        // same breath, that some records were not removed or not checked.
        status: review.complete ? "deleted" : DELETED_PENDING_REVIEW,
        ...review,
        // False on a repeat call: there was nothing left to remove.
        accountRowDeleted,
        dataDeleted: true,
        signInAccountDeleted: true,
        // True only when this request cancelled a Stripe subscription.
        subscriptionCancelled: cancelled > 0,
        // Not cancelled by this server (D3); the app tells the member.
        shopifySubscriptionActive: shopifyActive,
      });
    },
  );

  return router;
}

/** `status` of a deletion that removed the account but left records for review. */
export const DELETED_PENDING_REVIEW = "deleted_pending_review";

/** What a deletion answer says about records it did not remove. Counts only. */
export interface DeletionReviewSummary {
  /** False when any record was left for review or could not be checked. */
  readonly complete: boolean;
  readonly recordsHeldForReview: boolean;
  /** Rows left in place because only an email address ties them to the account. */
  readonly heldRowCount: number;
  /** Tables whose rows could not be attributed to this member alone. */
  readonly unresolvedTableCount: number;
  /** Tables that could not be checked because the account row was already gone. */
  readonly uncheckedTableCount: number;
}

/**
 * Fail closed: a result that does not say `complete: true` in so many words
 * (an older executor, a test double, a partial object) is not complete.
 */
export function summariseDeletionReview(
  result: Partial<
    Pick<AccountDeletionResult, "complete" | "heldForReview" | "unresolvedTables" | "uncheckedTables">
  >,
): DeletionReviewSummary {
  const heldRowCount = Object.values(result.heldForReview ?? {}).reduce((n, rows) => n + rows, 0);
  const unresolvedTableCount = result.unresolvedTables?.length ?? 0;
  const uncheckedTableCount = result.uncheckedTables?.length ?? 0;
  const complete =
    result.complete === true && heldRowCount === 0 && unresolvedTableCount === 0 && uncheckedTableCount === 0;
  return {
    complete,
    recordsHeldForReview: !complete,
    heldRowCount,
    unresolvedTableCount,
    uncheckedTableCount,
  };
}

/**
 * Convenience wiring for the production mount (`routes/index.ts`):
 * builds every dep against the real `@workspace/db` singleton +
 * per-provider encryption-key env vars, mirroring each OAuth mount's
 * own `tokenStoreFor` wiring exactly (same env var names, same
 * dual-write/prefer-enc behavior).
 */
/** Builds the four per-user token-store factories against whichever db
 *  handle is passed — the real singleton for the plain fields below, or
 *  a `tx` inside `runCascadeInTransaction` so every cascade statement
 *  enrolls in the same transaction. Kept as one function so the two
 *  call sites can never drift (same encryption-key env vars, same
 *  options) — see the WHOOP-freeze note in the module doc for why that
 *  matters. */
function buildTokenStoresFor(
  dbx: NodePgDatabase<Record<string, unknown>>,
  log?: Pick<Logger, "info" | "warn" | "error">,
): Pick<
  AccountDeletionDeps,
  | "whoopTokenStoreFor"
  | "garminTokenStoreFor"
  | "ouraTokenStoreFor"
  | "stravaTokenStoreFor"
> {
  return {
    whoopTokenStoreFor: (userId) =>
      createDrizzleWhoopTokenStoreForUser(dbx, userId, {
        encryptionKey: process.env["WHOOP_TOKEN_ENCRYPTION_KEY"] ?? null,
        log,
      }),
    garminTokenStoreFor: (userId) =>
      createDrizzleGarminTokenStoreForUser(dbx, userId, {
        encryptionKey: process.env["GARMIN_TOKEN_ENCRYPTION_KEY"] ?? null,
        log,
      }),
    ouraTokenStoreFor: (userId) =>
      createDrizzleOuraTokenStoreForUser(dbx, userId, {
        encryptionKey: process.env["OURA_TOKEN_ENCRYPTION_KEY"] ?? null,
        log,
      }),
    stravaTokenStoreFor: (userId) =>
      createDrizzleStravaTokenStoreForUser(dbx, userId, {
        encryptionKey: process.env["STRAVA_TOKEN_ENCRYPTION_KEY"] ?? null,
        log,
      }),
  };
}

/** Purge concierge rows only when all three tables exist in this database. */
export async function purgeConciergeIfPresent(
  tx: NodePgDatabase<Record<string, unknown>>,
  userId: string,
  log?: Pick<Logger, "info" | "warn" | "error">,
): Promise<void> {
  const probe = await tx.execute(sql`
    select
      to_regclass('public.aforce_concierge_conversations') as conversations,
      to_regclass('public.aforce_concierge_messages') as messages,
      to_regclass('public.aforce_concierge_preferences') as preferences
  `);
  const row = (probe as { rows?: Array<Record<string, unknown>> }).rows?.[0] ?? {};
  const present = Boolean(row["conversations"] && row["messages"] && row["preferences"]);
  if (!present) {
    log?.warn?.({ userId: "[redacted]" }, "account-deletion: concierge tables not present; nothing to purge");
    return;
  }
  await createConciergeRepo(tx).purgeUser(userId);
}

/** Purge Spatial Studio designs only when the table exists in this database. */
export async function purgeSpatialStudioIfPresent(
  tx: NodePgDatabase<Record<string, unknown>>,
  userId: string,
  log?: Pick<Logger, "info" | "warn" | "error">,
): Promise<void> {
  const probe = await tx.execute(sql`
    select to_regclass('public.aforce_spatial_studio_projects') as projects
  `);
  const row = (probe as { rows?: Array<Record<string, unknown>> }).rows?.[0] ?? {};
  if (!row["projects"]) {
    log?.warn?.({ userId: "[redacted]" }, "account-deletion: spatial studio table not present; nothing to purge");
    return;
  }
  await createSpatialStudioRepo(tx).purgeUser(userId);
}

export function buildDefaultAccountDeletionDeps(
  db: NodePgDatabase<Record<string, unknown>>,
  log?: Pick<Logger, "info" | "warn" | "error">,
): AccountDeletionDeps {
  return {
    ...buildTokenStoresFor(db, log),
    authStateDb: createAccountDeletionAuthStateDb(db),
    healthRecordsRepo: createHealthRecordsRepo(db),
    log,
    billing: createAccountDeletionBilling({
      db,
      stripeSubscriptions: async () => (await getUncachableStripeClient()).subscriptions,
    }),
    signIn: createAccountDeletionSignIn(() => clerkClient.users),
    // All-or-nothing: every step below runs against `tx`, so a step
    // throwing rolls back everything already done in the same call.
    // `runAccountDeletionCascade` (`@workspace/db`) is the single
    // source of truth for the four-step sequence — this wrapper's only
    // job is binding its dependencies to `tx` instead of the plain
    // `db` used elsewhere in this file, exactly the seam
    // `buildTokenStoresFor` already provides for the token stores.
    runCascadeInTransaction: (userId) =>
      db.transaction(async (tx) => {
        await clearCircleSharingForUser(tx, userId);
        await clearMomentSharesForUser(tx, userId);
        return runAccountDeletionCascade(
          {
            ...buildTokenStoresFor(tx, log),
            authStateDb: createAccountDeletionAuthStateDb(tx),
            healthRecordsRepo: createHealthRecordsRepo(tx),
            // AForce Concierge transcripts + preferences leave with the account.
            // Guarded: the concierge tables are additive and may not be pushed
            // yet in a given environment (the feature ships dark). A delete on a
            // missing relation would abort the WHOLE deletion transaction, so
            // when the tables are absent there is nothing to purge and the
            // cascade continues; any other failure still rolls everything back.
            conciergePurge: (uid) => purgeConciergeIfPresent(tx, uid, log),
            // Spatial Studio designs (documents + uploaded imagery) leave with
            // the account. Same guard as the concierge: an absent table is
            // "nothing to purge", any other failure rolls everything back.
            spatialStudioPurge: (uid) => purgeSpatialStudioIfPresent(tx, uid, log),
          },
          userId,
        );
      }),
    runFullDeletionInTransaction: (userId) =>
      db.transaction(async (tx) => {
        // The health-data cascade first (it knows about token encryption and
        // the health-record plane), then every registry table. One
        // transaction: any failure leaves the account exactly as it was.
        await clearCircleSharingForUser(tx, userId);
        await clearMomentSharesForUser(tx, userId);
        await runAccountDeletionCascade(
          {
            ...buildTokenStoresFor(tx, log),
            authStateDb: createAccountDeletionAuthStateDb(tx),
            healthRecordsRepo: createHealthRecordsRepo(tx),
            conciergePurge: (uid) => purgeConciergeIfPresent(tx, uid, log),
            spatialStudioPurge: (uid) => purgeSpatialStudioIfPresent(tx, uid, log),
          },
          userId,
        );
        // The AI usage ledger holds no member id, only a keyed pseudonym.
        // Compute every pseudonym this member's rows could carry (current
        // secret and any previous ones still configured) so the registry
        // step can delete them in this same transaction. No secret
        // configured means no row was ever written: an empty list.
        const result = await executeAccountDeletion(tx, userId, undefined, {
          derived: { [AI_USAGE_MEMBER_REF]: memberRefsForDeletion(userId) },
        });
        if (result.unresolvedTables.length > 0) {
          // Table names and counts only: never an address or a row.
          log?.error(
            { tables: result.unresolvedTables, heldForReview: result.heldForReview },
            "account deletion: rows left in place for manual review (unsupplied key, or tied by email only)",
          );
        }
        if (result.uncheckedTables.length > 0) {
          log?.error(
            { tables: result.uncheckedTables },
            "account deletion: email-keyed tables not checked (no account row to read an email from)",
          );
        }
        return result;
      }),
  };
}
