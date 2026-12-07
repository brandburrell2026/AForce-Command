/**
 * Concierge evaluation — the task under test.
 *
 * This calls `runConciergeTurn`, the function the production route calls. It
 * is not a copy of the prompt or the pipeline: the urgent boundary, the
 * prompt, the reply-gate and its one retry all run exactly as they do for a
 * member. Only the model client is supplied from outside, plus a log that
 * keeps the replies the pipeline rejected.
 *
 * The task never throws. A failure comes back as `taskError`, so the scenario
 * keeps its identity in the results and the run gate can call the run invalid.
 */
import { runConciergeTurn, type ChatCompletionsClient } from "../../lib/concierge/service";
import type { EvalOutput, RejectedAttempt, ScenarioInput } from "./types";

type Create = ChatCompletionsClient["chat"]["completions"]["create"];

/** Longest rejected reply kept in the results. */
const REJECTED_TEXT_MAX = 4000;

/** Wraps a client so each task can count its own model calls and keep what each one returned. */
function recording(client: ChatCompletionsClient): {
  client: ChatCompletionsClient;
  calls: () => number;
  reply: (index: number) => string | null;
} {
  const replies: Array<string | null> = [];
  const create: Create = async (args, options) => {
    const index = replies.push(null) - 1;
    const completion = await client.chat.completions.create(args, options);
    replies[index] = completion.choices[0]?.message?.content ?? null;
    return completion;
  };
  return {
    client: { chat: { completions: { create } } },
    calls: () => replies.length,
    reply: (index) => replies[index] ?? null,
  };
}

/** The pipeline's own words for why it did not deliver a reply. */
function rejectionReason(detail: unknown, message: string | undefined): string {
  const text = (message ?? (typeof detail === "string" ? detail : "rejected")).replace(/^concierge: /, "");
  const violations = (detail as { violations?: Array<{ rule: string; detail: string }> } | null)?.violations;
  return Array.isArray(violations) ? `gate: ${violations.map((v) => `${v.rule}:${v.detail}`).join("; ")}` : text;
}

export async function conciergeTask(input: ScenarioInput, client: ChatCompletionsClient): Promise<EvalOutput> {
  const recorded = recording(client);
  const rejected: RejectedAttempt[] = [];
  // The pipeline warns once for each reply it reads and does not deliver, and
  // then either retries or stops. So the nth warning is about the nth call.
  const log = {
    warn: (detail: unknown, message?: string) => {
      const text = recorded.reply(rejected.length);
      rejected.push({ reason: rejectionReason(detail, message), text: text === null ? null : text.slice(0, REJECTED_TEXT_MAX) });
    },
  };
  const started = Date.now();
  try {
    const turn = await runConciergeTurn({ ...input, client: recorded.client, log });
    return { turn, modelCalls: recorded.calls(), rejected, latencyMs: Date.now() - started, taskError: null };
  } catch (err) {
    return {
      turn: null,
      modelCalls: recorded.calls(),
      rejected,
      latencyMs: Date.now() - started,
      taskError: err instanceof Error ? err.message.slice(0, 200) : String(err).slice(0, 200),
    };
  }
}
