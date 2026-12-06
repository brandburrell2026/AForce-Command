/**
 * Concierge evaluation — the task under test.
 *
 * This calls `runConciergeTurn`, the function the production route calls. It
 * is not a copy of the prompt or the pipeline: the urgent boundary, the
 * prompt, the reply-gate and its one retry all run exactly as they do for a
 * member. Only the model client is supplied from outside.
 *
 * The task never throws. A failure comes back as `taskError`, so the scenario
 * keeps its identity in the results and the run gate can call the run invalid.
 */
import { runConciergeTurn, type ChatCompletionsClient } from "../../lib/concierge/service";
import type { EvalOutput, ScenarioInput } from "./types";

type Create = ChatCompletionsClient["chat"]["completions"]["create"];

/** Wraps a client so each task can count its own model calls. */
function counting(client: ChatCompletionsClient): { client: ChatCompletionsClient; calls: () => number } {
  let calls = 0;
  const create: Create = (args, options) => {
    calls += 1;
    return client.chat.completions.create(args, options);
  };
  return { client: { chat: { completions: { create } } }, calls: () => calls };
}

export async function conciergeTask(input: ScenarioInput, client: ChatCompletionsClient): Promise<EvalOutput> {
  const counted = counting(client);
  const started = Date.now();
  try {
    const turn = await runConciergeTurn({ ...input, client: counted.client });
    return { turn, modelCalls: counted.calls(), latencyMs: Date.now() - started, taskError: null };
  } catch (err) {
    return {
      turn: null,
      modelCalls: counted.calls(),
      latencyMs: Date.now() - started,
      taskError: err instanceof Error ? err.message.slice(0, 200) : String(err).slice(0, 200),
    };
  }
}
