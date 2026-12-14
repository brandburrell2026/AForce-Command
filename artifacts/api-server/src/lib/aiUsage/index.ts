/**
 * AI usage ledger — process-wide recorder.
 *
 * Built on first use from the environment. With no usable secret in
 * `AI_USAGE_PSEUDONYM_KEY` the recorder is a no-op, so deploying this code
 * before the secret and the table exist changes nothing.
 */
import { createAiUsageRepo, db } from "@workspace/db";
import { logger } from "../logger";
import { readAiUsageKey } from "./pseudonym";
import { createAiUsageRecorder, NO_AI_USAGE_RECORDER, type AiUsageRecorder } from "./recorder";

let recorder: AiUsageRecorder | null = null;

export function getAiUsageRecorder(): AiUsageRecorder {
  if (!recorder) {
    const key = readAiUsageKey();
    recorder = key
      ? createAiUsageRecorder({ repo: createAiUsageRepo(db as never), key, log: logger })
      : NO_AI_USAGE_RECORDER;
  }
  return recorder;
}

/** TEST-ONLY. Pass null to rebuild from the environment on next use. */
export function __setAiUsageRecorderForTests(next: AiUsageRecorder | null): void {
  recorder = next;
}

export { meterChatClient, openAiCounts, anthropicCounts, fireAndForget } from "./meter";
export { NO_AI_USAGE_RECORDER, type AiUsageEvent, type AiUsageRecorder } from "./recorder";
