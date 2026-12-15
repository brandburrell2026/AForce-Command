/**
 * AI usage recorder — turns one provider call into one ledger row.
 *
 * RULES THIS FILE ENFORCES
 *   - It never receives a prompt, a reply, an image or audio. `AiUsageEvent`
 *     has no field that could carry one, and the three text fields it does
 *     have are forced through strict patterns before they are stored.
 *   - The member id is replaced by a keyed pseudonym before anything is
 *     written. With no usable secret the recorder writes NOTHING — it does
 *     not fall back to a plain hash.
 *   - A ledger failure never reaches the member. `record` does not throw and
 *     callers do not wait for it.
 *   - If the table has not been created yet, the recorder switches itself off
 *     for the life of the process after one warning, instead of failing on
 *     every call.
 */
import { randomUUID } from "node:crypto";
import type { AiUsageRecord, AiUsageRepo } from "@workspace/db";
import { incCounter } from "../../observability/metrics";
import { estimateCostMicroUsd } from "./pricing";
import { memberRefFor, requestIdFor } from "./pseudonym";

export interface AiUsageEvent {
  userId: string;
  provider: string;
  model: string;
  feature: string;
  /** The provider's own id for the call, when it returned one. */
  providerRequestId: string | null;
  /** All input tokens, cached included. null = the provider reported no usage. */
  inputTokens: number | null;
  cachedInputTokens: number | null;
  outputTokens: number | null;
  status: "ok" | "error";
  /** A short machine code. Never a provider message. */
  errorCode: string | null;
}

export type AiUsageOutcome = "written" | "duplicate" | "disabled" | "failed";

export interface AiUsageRecorder {
  enabled(): boolean;
  record(event: AiUsageEvent): Promise<AiUsageOutcome>;
}

interface RecorderLog {
  warn?: (o: unknown, msg?: string) => void;
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,79}$/;
const CODE = /^[a-z0-9_]{1,48}$/;

const name = (value: string): string => (NAME.test(value) ? value : "unknown");
const code = (value: string | null): string | null => (value === null ? null : CODE.test(value) ? value : "error");
const count = (value: number | null): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

/** Postgres "relation does not exist". */
function isMissingTable(err: unknown): boolean {
  const seen = new Set<unknown>();
  let cur: unknown = err;
  while (cur && typeof cur === "object" && !seen.has(cur)) {
    seen.add(cur);
    if ((cur as { code?: unknown }).code === "42P01") return true;
    cur = (cur as { cause?: unknown }).cause;
  }
  return false;
}

/** Builds the row for one event. Exported for tests: it is the privacy boundary. */
export function toAiUsageRecord(key: string, event: AiUsageEvent): AiUsageRecord {
  const provider = name(event.provider);
  const model = name(event.model);
  const usageKnown = event.inputTokens !== null && event.outputTokens !== null;
  const inputTokens = count(event.inputTokens);
  const cachedInputTokens = Math.min(count(event.cachedInputTokens), inputTokens);
  const outputTokens = count(event.outputTokens);
  // No reported usage means no estimate: unknown is recorded as unknown.
  const cost = usageKnown
    ? estimateCostMicroUsd(provider, model, { inputTokens, cachedInputTokens, outputTokens })
    : { microUsd: null, priceVersion: null };
  return {
    // A call with no provider id (it failed before one was issued) is its own
    // event; a random id keeps it distinct instead of colliding with another.
    requestId: requestIdFor(key, provider, event.providerRequestId ?? `local:${randomUUID()}`),
    memberRef: memberRefFor(key, event.userId),
    provider,
    model,
    feature: name(event.feature),
    inputTokens,
    cachedInputTokens,
    outputTokens,
    estimatedCostMicroUsd: cost.microUsd,
    priceVersion: cost.priceVersion,
    status: event.status,
    errorCode: code(event.errorCode),
  };
}

export function createAiUsageRecorder(opts: {
  repo: AiUsageRepo;
  /** The pseudonym secret, or null. With null nothing is ever written. */
  key: string | null;
  log?: RecorderLog;
}): AiUsageRecorder {
  let off = opts.key === null;
  return {
    enabled: () => !off,
    async record(event) {
      if (off || opts.key === null) {
        incCounter("ai_usage.disabled");
        return "disabled";
      }
      try {
        const written = await opts.repo.record(toAiUsageRecord(opts.key, event));
        incCounter(written ? "ai_usage.written" : "ai_usage.duplicate");
        return written ? "written" : "duplicate";
      } catch (err) {
        if (isMissingTable(err)) {
          off = true;
          opts.log?.warn?.({}, "ai usage: ledger table is missing; recording is off until restart");
          incCounter("ai_usage.table_missing");
        } else {
          // The error object is not logged: a driver error can echo values.
          opts.log?.warn?.({ name: err instanceof Error ? err.name : "unknown" }, "ai usage: write failed");
          incCounter("ai_usage.write_failed");
        }
        return "failed";
      }
    },
  };
}

/** A recorder that does nothing. Used wherever none is wired. */
export const NO_AI_USAGE_RECORDER: AiUsageRecorder = {
  enabled: () => false,
  record: async () => "disabled",
};
