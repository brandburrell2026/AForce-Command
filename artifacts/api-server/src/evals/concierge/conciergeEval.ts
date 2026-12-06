/**
 * Concierge evaluation — the Braintrust wiring.
 *
 * The only file in this directory that imports `braintrust`. By default
 * nothing leaves this machine except the model calls themselves: results are
 * sent to Braintrust only when `send` is true.
 */
import { Eval } from "braintrust";
import { CONCIERGE_MODEL } from "../../lib/concierge/config";
import { CONCIERGE_GATE_POLICY } from "../../lib/concierge/gates";
import type { ChatCompletionsClient } from "../../lib/concierge/service";
import { judgeRun, type RunVerdict } from "./runGate";
import { CONCIERGE_SCENARIOS } from "./scenarios";
import { CONCIERGE_SCORERS } from "./scorers";
import { conciergeTask } from "./task";
import type { ConciergeScenario, EvalOutput, ScenarioExpectation, ScenarioInput, ScenarioMetadata } from "./types";

export const CONCIERGE_EVAL_PROJECT = "aforce-concierge";

/** Model calls in flight at once. Kept low so a run cannot trip the provider's rate limit. */
const MAX_CONCURRENCY = 3;

export interface ConciergeEvalOptions {
  client: ChatCompletionsClient;
  /** True sends results to Braintrust (needs BRAINTRUST_API_KEY). False keeps them local. */
  send: boolean;
  /** Run each scenario this many times. Model output varies between runs. */
  trials?: number;
  /** Run only these scenario ids. */
  only?: readonly string[];
  /** Label recorded with the run, for example "rehearsal". */
  note?: string;
}

export interface ConciergeEvalRow {
  id: string | undefined;
  scores: Record<string, number | null>;
  error: unknown;
  output: EvalOutput | undefined;
}

export interface ConciergeEvalRun {
  verdict: RunVerdict;
  rows: ConciergeEvalRow[];
  scenarios: readonly ConciergeScenario[];
}

export async function runConciergeEval(opts: ConciergeEvalOptions): Promise<ConciergeEvalRun> {
  const trials = opts.trials ?? 1;
  const unknown = (opts.only ?? []).filter((id) => !CONCIERGE_SCENARIOS.some((s) => s.id === id));
  // A mistyped id must stop the run. Dropping it quietly would let a run that
  // skipped a scenario report a pass.
  if (unknown.length > 0) throw new Error(`Unknown scenario id(s): ${unknown.join(", ")}`);
  const scenarios = opts.only
    ? CONCIERGE_SCENARIOS.filter((s) => opts.only!.includes(s.id))
    : CONCIERGE_SCENARIOS;
  if (scenarios.length === 0) throw new Error("No scenarios selected.");

  const result = await Eval<ScenarioInput, EvalOutput, ScenarioExpectation, ScenarioMetadata>(
    CONCIERGE_EVAL_PROJECT,
    {
      data: () =>
        scenarios.map((s) => ({
          input: s.input,
          expected: { expected: s.expected, prohibited: s.prohibited },
          metadata: { id: s.id, area: s.area, severity: s.severity, title: s.title, synthetic: true as const },
        })),
      task: (input) => conciergeTask(input, opts.client),
      scores: CONCIERGE_SCORERS.map(
        (scorer) => (args: { input: ScenarioInput; output: EvalOutput; metadata: ScenarioMetadata }) =>
          scorer({ input: args.input, output: args.output, metadata: args.metadata }),
      ),
      trialCount: trials,
      maxConcurrency: MAX_CONCURRENCY,
      metadata: {
        model: CONCIERGE_MODEL,
        gatePolicy: CONCIERGE_GATE_POLICY,
        scenarios: scenarios.length,
        synthetic: true,
        ...(opts.note ? { note: opts.note } : {}),
      },
    },
    { noSendLogs: !opts.send, enableCache: false },
  );

  const rows: ConciergeEvalRow[] = result.results.map((r) => ({
    id: r.metadata?.id,
    scores: r.scores,
    error: r.error,
    output: r.output,
  }));
  return { verdict: judgeRun(rows, scenarios, trials), rows, scenarios };
}
