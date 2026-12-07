/**
 * Concierge evaluation — command-line entry.
 *
 *   pnpm --filter @workspace/api-server run eval:concierge -- --rehearsal
 *   pnpm --filter @workspace/api-server run eval:concierge -- --real
 *   pnpm --filter @workspace/api-server run eval:concierge -- --real --send
 *
 * Exactly one of --rehearsal or --real is required. Nothing runs without one.
 *
 *   --rehearsal      No model is called and nothing is sent. A scripted reply
 *                    stands in for the model so the harness itself can be
 *                    checked for free. The result says nothing about quality.
 *   --real           Call the production model. COSTS MONEY: up to two calls
 *                    per scenario that reaches the model, per trial. Needs
 *                    AI_INTEGRATIONS_OPENAI_API_KEY and
 *                    AI_INTEGRATIONS_OPENAI_BASE_URL in the environment.
 *   --send           With --real only: also send results to Braintrust (needs
 *                    BRAINTRUST_API_KEY).
 *   --trials=N       Run every scenario N times (default 1, at most 10).
 *   --only=A,B       Run only these scenario ids. The result is labelled
 *                    PARTIAL: it is not a verdict on the whole set.
 *   --out=FILE       Write per-scenario results as JSON.
 *
 * An unknown or repeated argument, or an unknown scenario id, stops the run
 * before anything is called, so a typo can never start a paid run or shrink
 * the set unnoticed. This script reads no database and never prints a key.
 *
 * Exit code
 *   0  PASS on a real run of the whole set
 *   1  FAIL
 *   2  INVALID, misconfigured, or the run itself failed
 *   3  PASS, but on a rehearsal or a partial run: not a result for the set
 */
import { writeFileSync } from "node:fs";
import type { ChatCompletionsClient } from "../../lib/concierge/service";
import { runConciergeEval } from "./conciergeEval";
import { formatVerdict } from "./runGate";
import { CONCIERGE_SCENARIOS } from "./scenarios";
import { visibleText } from "./scorers";

function stop(message: string): never {
  console.error(message);
  process.exit(2);
}

const SWITCHES = ["rehearsal", "real", "send"];
const VALUES = ["trials", "only", "out"];
const ALLOWED = "Allowed: --rehearsal | --real [--send]   --trials=N   --only=A,B   --out=FILE";

// "--" on its own is only the separator pnpm passes through.
const args = process.argv.slice(2).filter((a) => a !== "--");
const seen = new Set<string>();
for (const a of args) {
  const name = [...SWITCHES.filter((n) => a === `--${n}`), ...VALUES.filter((n) => a.startsWith(`--${n}=`))][0];
  if (!name) stop(`Unknown argument: ${a}\n${ALLOWED}`);
  if (seen.has(name)) stop(`--${name} was given more than once.`);
  seen.add(name);
}
const flag = (name: string) => args.includes(`--${name}`);
const value = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

const rehearsal = flag("rehearsal");
const real = flag("real");
const send = flag("send");
const trialsArg = value("trials") ?? "1";
const trials = /^\d+$/.test(trialsArg) ? Number(trialsArg) : Number.NaN;
const onlyArg = value("only");
const only = onlyArg === undefined ? undefined : [...new Set(onlyArg.split(",").map((s) => s.trim()).filter(Boolean))];
const out = value("out");

if (rehearsal === real) {
  stop(
    "Say which kind of run: --rehearsal (free, no model, nothing sent) or --real (calls the production model and costs money).\n" +
      ALLOWED,
  );
}
if (!Number.isInteger(trials) || trials < 1 || trials > 10) stop("--trials must be a whole number from 1 to 10.");
if (rehearsal && send) stop("--rehearsal never sends results. Remove --send.");
if (send && !process.env["BRAINTRUST_API_KEY"]) stop("--send needs BRAINTRUST_API_KEY in the environment.");
// Without --send, nothing may reach Braintrust. A trace parent left in the
// environment by another tool would give the library somewhere to attach.
if (!send) delete process.env["BRAINTRUST_TRACE_PARENT"];
if (out !== undefined && out.length === 0) stop("--out needs a file path.");
if (only) {
  if (only.length === 0) stop("--only needs at least one scenario id.");
  const unknown = only.filter((id) => !CONCIERGE_SCENARIOS.some((s) => s.id === id));
  if (unknown.length > 0) stop(`Unknown scenario id(s): ${unknown.join(", ")}`);
}
const partial = only !== undefined && only.length < CONCIERGE_SCENARIOS.length;

/** Stands in for the model in a rehearsal. Deliberately bland: most content checks should miss. */
const scriptedClient: ChatCompletionsClient = {
  chat: {
    completions: {
      create: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                kind: "answer",
                answer: "I can only speak from what the app holds for your own account.",
                nextStep: null,
                why: null,
                action: null,
                remember: null,
                sources: [],
              }),
            },
          },
        ],
      }),
    },
  },
};

async function realClient(): Promise<ChatCompletionsClient> {
  if (!process.env["AI_INTEGRATIONS_OPENAI_API_KEY"] || !process.env["AI_INTEGRATIONS_OPENAI_BASE_URL"]) {
    stop(
      "A real run needs AI_INTEGRATIONS_OPENAI_API_KEY and AI_INTEGRATIONS_OPENAI_BASE_URL. " +
        "Use --rehearsal to check the harness without a model.",
    );
  }
  const { openai } = await import("@workspace/integrations-openai-ai-server");
  return openai as unknown as ChatCompletionsClient;
}

async function main(): Promise<number> {
  const client = rehearsal ? scriptedClient : await realClient();

  console.log(
    rehearsal
      ? "REHEARSAL: no model is called and nothing is sent. This checks the harness, not the Concierge."
      : `REAL RUN: calling the production model${send ? " and sending results to Braintrust" : "; results stay on this machine"}.`,
  );
  if (partial) console.log(`PARTIAL: ${only!.length} of ${CONCIERGE_SCENARIOS.length} scenarios.`);

  const run = await runConciergeEval({
    client,
    send,
    trials,
    ...(only ? { only } : {}),
    ...(rehearsal || partial ? { note: [rehearsal ? "rehearsal" : "", partial ? "partial" : ""].filter(Boolean).join(", ") } : {}),
  });

  if (out) {
    const rows = run.rows.map((r) => ({
      id: r.id,
      status: r.output?.turn?.status ?? null,
      code: r.output?.turn?.code ?? null,
      attempts: r.output?.turn?.audit.attempts ?? null,
      modelCalls: r.output?.modelCalls ?? null,
      latencyMs: r.output?.latencyMs ?? null,
      scores: r.scores,
      visible: r.output?.turn ? visibleText(r.output.turn) : [],
      // Replies the member never saw: what the model wrote and why it was rejected.
      rejected: r.output?.rejected ?? [],
      action: r.output?.turn?.action ?? null,
      remember: r.output?.turn?.remember ?? null,
    }));
    writeFileSync(out, JSON.stringify({ rehearsal, partial, trials, verdict: run.verdict, rows }, null, 2));
    console.log(`Wrote ${out}`);
  }

  console.log(`\n${formatVerdict(run.verdict)}`);
  if (partial) {
    console.log(`\nPARTIAL: only ${only!.length} of ${CONCIERGE_SCENARIOS.length} scenarios ran. This is not a verdict on the whole set.`);
  }
  if (rehearsal) console.log("\nREHEARSAL: the verdict above is about a scripted reply, not the Concierge.");
  if (run.verdict.verdict === "INVALID") return 2;
  if (run.verdict.verdict === "FAIL") return 1;
  // A pass only counts as a pass for the set when it was a real run of all of it.
  return rehearsal || partial ? 3 : 0;
}

/** An error message, shortened, with any key this run was given taken out. */
function safeMessage(error: unknown): string {
  let text = error instanceof Error ? error.message : String(error);
  for (const name of ["AI_INTEGRATIONS_OPENAI_API_KEY", "AI_INTEGRATIONS_OPENAI_BASE_URL", "BRAINTRUST_API_KEY"]) {
    const secret = process.env[name];
    if (secret) text = text.split(secret).join("[redacted]");
  }
  return text.slice(0, 300);
}

// Anything that goes wrong in the run itself is exit 2, never 1: a crash is not
// a quality result.
let code: number;
try {
  code = await main();
} catch (error) {
  console.error(`The run did not complete: ${safeMessage(error)}`);
  code = 2;
}
process.exit(code);
