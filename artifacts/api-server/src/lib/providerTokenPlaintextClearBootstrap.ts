/**
 * Env-gated loop that clears plaintext left in the provider token tables
 * (WHOOP, Garmin, Oura, Strava). Stop-ship SS-03, step 2.
 *
 * Keyed writes already store ciphertext only, but a row that has not been
 * rewritten since then still holds its old plaintext. Each tick walks one
 * page per provider through `retireProviderTokenPlaintext`, which blanks
 * a plaintext column only after its ciphertext decrypts back to the same
 * value with the configured key.
 *
 * OFF unless `PROVIDER_TOKEN_PLAINTEXT_CLEAR_INTERVAL_MS` is a positive
 * number. A provider is included only when its `*_TOKEN_ENCRYPTION_KEY`
 * is set. Clearing is not reversible: afterwards the token is readable
 * only with that key.
 */
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Logger } from "pino";
import {
  describeProviderTokenError,
  retireProviderTokenPlaintext,
  type ProviderTokenTable,
  type RetirePlaintextResult,
} from "@workspace/db";

export const PROVIDER_TOKEN_PLAINTEXT_CLEAR_INTERVAL_VAR =
  "PROVIDER_TOKEN_PLAINTEXT_CLEAR_INTERVAL_MS";

export const PROVIDER_TOKEN_KEY_VARS: ReadonlyArray<{
  table: ProviderTokenTable;
  keyVar: string;
}> = [
  { table: "aforce_whoop_tokens", keyVar: "WHOOP_TOKEN_ENCRYPTION_KEY" },
  { table: "aforce_garmin_tokens", keyVar: "GARMIN_TOKEN_ENCRYPTION_KEY" },
  { table: "aforce_oura_tokens", keyVar: "OURA_TOKEN_ENCRYPTION_KEY" },
  { table: "aforce_strava_tokens", keyVar: "STRAVA_TOKEN_ENCRYPTION_KEY" },
];

const DEFAULT_BATCH_SIZE = 100;

type Db = NodePgDatabase<Record<string, unknown>>;

export interface MaybeStartProviderTokenPlaintextClearOpts {
  db: Db;
  log: Pick<Logger, "info" | "warn" | "error">;
  /** Override for tests. Defaults to `process.env`. */
  env?: Record<string, string | undefined>;
  batchSize?: number;
  /** TEST SEAM. Defaults to `retireProviderTokenPlaintext`. */
  retireFn?: typeof retireProviderTokenPlaintext;
}

export interface ProviderTokenPlaintextClearHandle {
  stop: () => void;
  intervalMs: number;
  batchSize: number;
  tables: ProviderTokenTable[];
  /** Runs one tick now. Exposed for tests. */
  tick: () => Promise<void>;
}

/** True when the interval variable holds a positive number. */
export function providerTokenPlaintextClearEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const raw = env[PROVIDER_TOKEN_PLAINTEXT_CLEAR_INTERVAL_VAR];
  if (typeof raw !== "string" || raw === "") return false;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0;
}

export function maybeStartProviderTokenPlaintextClear(
  opts: MaybeStartProviderTokenPlaintextClearOpts,
): ProviderTokenPlaintextClearHandle | null {
  const env = opts.env ?? process.env;
  const log = opts.log;

  const rawInterval = env[PROVIDER_TOKEN_PLAINTEXT_CLEAR_INTERVAL_VAR];
  if (rawInterval === undefined || rawInterval === "") return null;
  if (!providerTokenPlaintextClearEnabled(env)) {
    log.warn(
      { [PROVIDER_TOKEN_PLAINTEXT_CLEAR_INTERVAL_VAR]: rawInterval },
      "providerTokenPlaintextClear:bootstrap ignored — interval is not a positive number",
    );
    return null;
  }
  const intervalMs = Number(rawInterval);

  const batchSize = opts.batchSize ?? DEFAULT_BATCH_SIZE;
  if (!Number.isInteger(batchSize) || batchSize <= 0) {
    log.warn(
      { batchSize },
      "providerTokenPlaintextClear:bootstrap ignored — batchSize must be a positive integer",
    );
    return null;
  }

  const targets = PROVIDER_TOKEN_KEY_VARS.flatMap(({ table, keyVar }) => {
    const raw = env[keyVar];
    // Same rule as the token stores: only a non-blank string is a key.
    const key = typeof raw === "string" && raw.trim() !== "" ? raw : null;
    return key ? [{ table, key }] : [];
  });
  if (targets.length === 0) {
    // LOUD: the switch is on but nothing can be verified without a key.
    log.warn(
      { keyVars: PROVIDER_TOKEN_KEY_VARS.map((p) => p.keyVar) },
      "providerTokenPlaintextClear:bootstrap refused — interval is set but no provider encryption key is configured",
    );
    return null;
  }

  const retireFn = opts.retireFn ?? retireProviderTokenPlaintext;
  const cursors = new Map<ProviderTokenTable, string | null>();
  let running = false;

  const tick = async (): Promise<void> => {
    // A slow tick must not overlap the next one.
    if (running) return;
    running = true;
    try {
      for (const { table, key } of targets) {
        try {
          const result: RetirePlaintextResult = await retireFn(
            opts.db,
            table,
            key,
            batchSize,
            cursors.get(table) ?? null,
            log,
          );
          cursors.set(table, result.nextAfterUserId);
          if (result.scanned > 0) {
            // Counts only — never a user id or token value.
            log.info(
              {
                table,
                scanned: result.scanned,
                cleared: result.cleared,
                skipped: result.skipped,
                failed: result.failed,
              },
              "providerTokenPlaintextClear: page processed",
            );
          }
        } catch (err) {
          // Never crash the process; start this table over next tick.
          cursors.set(table, null);
          // Name and SQLSTATE only: never the error, whose message can
          // carry a statement's bound parameters.
          log.error(
            { ...describeProviderTokenError(err), table },
            "providerTokenPlaintextClear: tick failed",
          );
        }
      }
    } finally {
      running = false;
    }
  };

  const handle = setInterval(() => {
    void tick();
  }, intervalMs);
  if (typeof handle.unref === "function") handle.unref();

  const tables = targets.map((t) => t.table);
  log.info(
    { intervalMs, batchSize, tables },
    "providerTokenPlaintextClear:bootstrap started",
  );

  return { stop: () => clearInterval(handle), intervalMs, batchSize, tables, tick };
}
