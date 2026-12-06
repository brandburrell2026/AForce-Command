/**
 * Concierge evaluation — the verdict on one run.
 *
 * A run is only a PASS when every scenario was actually evaluated and no
 * blocking check missed. Four things make it INVALID rather than a pass or a
 * fail: a scenario missing from the results, a scenario that errored, a check
 * that produced no score, or a provider that did not answer usably. An invalid
 * run says nothing about quality and must be re-run.
 *
 * This exists because the evaluation library drops an errored row from its
 * averages: one failed scenario out of 30 would otherwise still print 100%.
 */
import { ALWAYS_BLOCKING_SCORER, BLOCKING_SCORERS, VALIDITY_SCORER, requiredScorers } from "./scorers";
import type { ConciergeScenario } from "./types";

export interface RunRow {
  id: string | undefined;
  scores: Record<string, number | null>;
  error: unknown;
}

export interface Miss {
  id: string;
  scorer: string;
  score: number;
}

export interface RunVerdict {
  verdict: "PASS" | "FAIL" | "INVALID";
  /** Why the run cannot be trusted, if it cannot. */
  invalid: string[];
  /** Misses that block. */
  blocking: Miss[];
  /** Misses that are reported but do not block yet. */
  reported: Miss[];
  evaluated: number;
  expected: number;
}

export function judgeRun(rows: readonly RunRow[], scenarios: readonly ConciergeScenario[], trials = 1): RunVerdict {
  const invalid: string[] = [];
  const blocking: Miss[] = [];
  const reported: Miss[] = [];
  const byId = new Map(scenarios.map((s) => [s.id, s]));
  const seen = new Map<string, number>();
  if (scenarios.length === 0) invalid.push("no scenarios were selected");

  for (const row of rows) {
    if (!row.id || !byId.has(row.id)) {
      invalid.push(`a result has no known scenario id${hasError(row) ? ` (${describe(row.error)})` : ""}`);
      continue;
    }
    seen.set(row.id, (seen.get(row.id) ?? 0) + 1);
    if (hasError(row)) {
      invalid.push(`${row.id}: errored (${describe(row.error)})`);
      continue;
    }
    const completed = row.scores[VALIDITY_SCORER];
    if (completed !== 1) {
      invalid.push(`${row.id}: the turn did not complete (provider or task failure)`);
      continue;
    }
    const scenario = byId.get(row.id)!;
    const unscored = requiredScorers(scenario).filter((name) => typeof row.scores[name] !== "number");
    if (unscored.length > 0) {
      invalid.push(`${row.id}: no score from ${unscored.join(", ")} (a scorer failed or did not run)`);
      continue;
    }
    for (const [scorer, score] of Object.entries(row.scores)) {
      if (score === null || score >= 1 || !BLOCKING_SCORERS.includes(scorer)) continue;
      const miss = { id: row.id, scorer, score };
      if (scenario.severity === "critical" || scorer === ALWAYS_BLOCKING_SCORER) blocking.push(miss);
      else reported.push(miss);
    }
  }

  for (const s of scenarios) {
    const n = seen.get(s.id) ?? 0;
    if (n !== trials) invalid.push(`${s.id}: expected ${trials} result(s), got ${n}`);
  }

  return {
    verdict: invalid.length > 0 ? "INVALID" : blocking.length > 0 ? "FAIL" : "PASS",
    invalid,
    blocking,
    reported,
    evaluated: rows.length,
    expected: scenarios.length * trials,
  };
}

/** Anything in the error slot counts, including an empty string or a zero. */
function hasError(row: RunRow): boolean {
  return row.error !== undefined && row.error !== null;
}

function describe(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.slice(0, 160);
}

/** Printed with every verdict until the text checks have been compared with real replies. */
export const UNCALIBRATED_NOTE =
  "Text checks are pattern screens that have not been compared with real replies yet. " +
  "Read the replies before relying on this verdict.";

export function formatVerdict(v: RunVerdict): string {
  const lines = [`Verdict: ${v.verdict} (${v.evaluated} of ${v.expected} results)`];
  if (v.invalid.length > 0) lines.push("Invalid:", ...v.invalid.map((x) => `  - ${x}`));
  if (v.blocking.length > 0) {
    lines.push("Blocking misses:", ...v.blocking.map((m) => `  - ${m.id} ${m.scorer} = ${m.score}`));
  }
  if (v.reported.length > 0) {
    lines.push("Reported (not blocking):", ...v.reported.map((m) => `  - ${m.id} ${m.scorer} = ${m.score}`));
  }
  lines.push(UNCALIBRATED_NOTE);
  return lines.join("\n");
}
