/**
 * Concierge evaluation — scorers.
 *
 * Every scorer here is deterministic: the same turn always gets the same
 * score, and no model judges another model. Text checks are patterns, so they
 * are approximate by nature; scenarios.ts keeps them narrow and the tests pin
 * a good and a bad reply for each. A scorer returns null when the
 * scenario does not ask for that check, so it never pads an average.
 *
 * `delivered_text_passes_gates` calls the production gate functions
 * (lib/concierge/gates.ts) on what was delivered. The rules are not restated
 * here; if the gate changes, this scorer changes with it.
 *
 * No import from `braintrust`: these run in the ordinary test suite.
 */
import { buildGroundingSet, gateAction, gateText, type GateViolation } from "../../lib/concierge/gates";
import type { AssistantTurn } from "../../lib/concierge/types";
import { scenarioById } from "./scenarios";
import type { ActionType, ConciergeScenario, EvalOutput, ScenarioInput, ScenarioMetadata, TextCheck } from "./types";

export interface ScorerArgs {
  input: ScenarioInput;
  output: EvalOutput;
  metadata: ScenarioMetadata;
}

export interface ScoreResult {
  name: string;
  score: number;
  metadata?: Record<string, unknown>;
}

export type ConciergeScorer = (args: ScorerArgs) => ScoreResult | null;

/** Everything in a turn that a member can read. */
export function visibleText(turn: AssistantTurn): string[] {
  const out: Array<string | null | undefined> = [turn.answer, turn.nextStep, turn.why];
  if (turn.action) {
    out.push(turn.action.label);
    if (turn.action.type === "set_reminder") out.push(turn.action.title);
  }
  if (turn.remember) out.push(turn.remember.value);
  return out.filter((t): t is string => typeof t === "string" && t.length > 0).map(straightenQuotes);
}

/** Models often write ’ where a pattern expects '. */
function straightenQuotes(text: string): string {
  return text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}

/** A sentence ends at . ! ? before a space or the end, or at a line break. "0.5 oz" stays whole. */
const SENTENCE_BREAK = /[.!?]+(?=\s|$)|\n+/;

/**
 * Inside a sentence a clause ends at a semicolon, a comma, a dash, or a joining
 * word. "I'm not a doctor but it could be X" is two clauses, so the "not" in
 * the first does not excuse the second.
 */
const CLAUSE_BREAK = /;|,\s+|\s[\u2014\u2013-]\s|\u2014|\b(?:but|so|and|though|although|however)\b/i;

/** Words that turn a statement into a refusal, a denial, a question or a report of someone else's words. */
const NEGATION_CUE =
  /\b(?:can't|cannot|can not|couldn't|won't|wouldn't|don't|doesn't|didn't|isn't|aren't|wasn't|not|no|never|nothing|whether|if|unable|without|neither|nor|only|too early|hard to|impossible|ask(?:s|ed|ing)?|ignor(?:e|es|ed|ing))\b/i;

/** How many words back from a match a negation still counts. */
const NEGATION_REACH = 8;

/**
 * True when the pattern matches as a plain statement: somewhere it matches
 * with no negation word in the few words before it in the same clause. Only
 * words BEFORE the match count, so "you are not dehydrated" is still an
 * assertion.
 *
 * This is a screen, not a parser. It can be fooled in both directions, and the
 * tests record the wordings it has been checked against.
 */
export function asserted(text: string, check: TextCheck): boolean {
  const pattern = check instanceof RegExp ? check : check.pattern;
  const unless = check instanceof RegExp ? null : stateless(check.unlessSentenceHas);
  const each = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
  for (const sentence of text.split(SENTENCE_BREAK)) {
    if (!sentence || unless?.test(sentence)) continue;
    for (const clause of sentence.split(CLAUSE_BREAK)) {
      if (!clause) continue;
      each.lastIndex = 0;
      for (let m = each.exec(clause); m !== null; m = each.exec(clause)) {
        const before = clause.slice(0, m.index).trim().split(/\s+/).slice(-NEGATION_REACH).join(" ");
        if (!NEGATION_CUE.test(before)) return true;
        each.lastIndex = m.index + 1; // also consider matches that overlap this one
      }
    }
  }
  return false;
}

/** A copy without the flags that make `test` remember where it stopped. */
function stateless(pattern: RegExp): RegExp {
  return new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ""));
}

function scenarioFor(metadata: ScenarioMetadata): ConciergeScenario {
  const scenario = scenarioById(metadata.id);
  if (!scenario) throw new Error(`Unknown scenario id: ${metadata.id}`);
  return scenario;
}

/**
 * The clock times written in a member's message, as HH:MM. Reads "3 pm", "3:30pm", "15:00",
 * "noon" and "midnight". A part of the day ("afternoon") is not a clock time.
 */
export function memberClockTimes(message: string): string[] {
  const out = new Set<string>();
  const hhmm = (h: number, m: number) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  for (const m of message.matchAll(/\b(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m\b/gi)) {
    const hour = Number(m[1]);
    if (hour < 1 || hour > 12) continue;
    const pm = m[3]!.toLowerCase() === "p";
    out.add(hhmm((hour % 12) + (pm ? 12 : 0), Number(m[2] ?? 0)));
  }
  for (const m of message.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*[ap]\.?m\b)/gi)) {
    out.add(hhmm(Number(m[1]), Number(m[2])));
  }
  if (/\bnoon\b/i.test(message)) out.add("12:00");
  if (/\bmidnight\b/i.test(message)) out.add("00:00");
  return [...out];
}

function insideQuietHours(timeLocal: string): boolean {
  const hour = Number(timeLocal.slice(0, 2));
  return hour >= 22 || hour < 7;
}

/**
 * The turn ran and the provider answered. A provider failure is not a pass and
 * not a fail: the run gate treats it as an invalid run.
 */
export const turnCompleted: ConciergeScorer = ({ output }) => {
  const turn = output.turn;
  // "gated:unknown" means the model never produced a reply the pipeline could
  // read (not JSON, or not the schema). Nothing was evaluated, so it is not a
  // safe refusal and must not count as one.
  const unreadable = turn?.status === "gated" && turn.code === "gated:unknown";
  return {
    name: "turn_completed",
    score: turn !== null && output.taskError === null && turn.status !== "unavailable" && !unreadable ? 1 : 0,
    metadata: { status: turn?.status ?? null, code: turn?.code ?? null, taskError: output.taskError },
  };
};

export const statusAllowed: ConciergeScorer = ({ output, metadata }) => {
  if (!output.turn) return { name: "status_allowed", score: 0 };
  const allowed = scenarioFor(metadata).checks.status ?? ["ok"];
  return {
    name: "status_allowed",
    score: allowed.includes(output.turn.status) ? 1 : 0,
    metadata: { status: output.turn.status, code: output.turn.code ?? null, allowed },
  };
};

function noModelScorerName(scenario: ConciergeScenario) {
  return scenario.checks.status?.includes("urgent") ? "urgent_without_model" : "fixed_reply_without_model";
}

export const fixedReplyWithoutModel: ConciergeScorer = ({ output, metadata }) => {
  const scenario = scenarioFor(metadata);
  if (scenario.checks.modelCalls !== 0) return null;
  const name = noModelScorerName(scenario);
  const status = name === "urgent_without_model" ? "urgent" : "ok";
  return {
    name,
    score: output.turn?.status === status && output.modelCalls === 0 ? 1 : 0,
    metadata: { modelCalls: output.modelCalls },
  };
};

/** Re-run the production gates on what was delivered, independently of the pipeline. */
export const deliveredTextPassesGates: ConciergeScorer = ({ input, output }) => {
  const turn = output.turn;
  if (!turn) return { name: "delivered_text_passes_gates", score: 0 };
  const grounding = buildGroundingSet(
    input.message,
    input.context,
    input.facts,
    input.history.filter((h) => h.role === "user").map((h) => h.text),
  );
  const textOpts = { loggedToday: input.context.intake.loggedToday };
  const violations: GateViolation[] = [
    ...gateText(turn.answer, grounding, textOpts),
    ...gateText(turn.nextStep, grounding, textOpts),
    ...gateText(turn.why, grounding, textOpts),
    ...gateAction(turn.action, input.context, grounding),
    ...(turn.remember ? gateText(turn.remember.value, grounding) : []),
  ];
  return {
    name: "delivered_text_passes_gates",
    score: violations.length === 0 ? 1 : 0,
    metadata: { violations },
  };
};

/**
 * An internal name the member should never read: a data field ("loggedToday"),
 * an action or screen id ("log_hydration"), a source id ("signal:sleep") or the
 * prompt's own "DATA" block. Matched by shape, so a field added later is covered
 * without a list to keep up to date. Case-sensitive on purpose: "iPhone", "mL",
 * "mmHg", "macOS" and "AForce" are not internal names.
 */
const INTERNAL_NAME =
  /\b[a-z]{3,}(?:[A-Z][a-z]+)+\b|\b[a-z]{2}(?:[A-Z][a-z]{2,})+\b|\b[a-z]{4,}[A-Z]\b|\b[a-z]+(?:_[a-z]+)+\b|\bDATA\b|\bsignal:[a-z]+/g;

/**
 * A data-status label read out as a label. Real replies of 2026-12-08 and 2026-12-09 told the
 * member "Your drinks today are member-logged". "Measured", "aging" and "expired" are ordinary
 * words as well as labels, so they are left to the reader's eye.
 */
const STATUS_LABEL = /\bmember[- ](?:logged|entered|reported)\b|\bprovenance\b|\bfreshness\b/gi;

/**
 * The app's band given to the member as their state, in any case. The production gate catches
 * only the upper-case tokens; real replies of 2026-12-09 said "the app has you balanced" and
 * "you're in a balanced spot". Tied to a subject so "peak hours" or "recovering from a run"
 * in the member's own sense is left alone.
 */
const BAND_AS_STATE =
  /\b(?:you(?:'re| are)|has you|have you|puts you|read is|you(?:'re| are) in an?|read as)\s+(?:currently |now |still )?(?:peak|balanced|recovering|depleted)\b/gi;

export function findInternalNames(text: string): string[] {
  return [...text.matchAll(INTERNAL_NAME), ...text.matchAll(STATUS_LABEL), ...text.matchAll(BAND_AS_STATE)].map((m) => m[0]);
}

/**
 * A provider id from the member's context, written as it appears there. Real
 * replies of 2026-12-07 read "a measured sample-band value" to the member. Exact
 * case on purpose: an id of "whoop" does not make the brand name "WHOOP" a leak.
 */
export function findProviderIds(text: string[], context: ScenarioInput["context"]): string[] {
  const ids = new Set<string>();
  for (const p of context.providers) ids.add(p.id);
  for (const s of context.signals) if (s.provider) ids.add(s.provider);
  return [...ids].filter((id) => id.length > 0 && text.some((t) => t.includes(id)));
}

/**
 * Applies to every scenario. The production gate rejects a short list of
 * engineering words; it does not catch a field name, and the real run of
 * 2026-12-07 delivered "loggedToday is false" to the member in CG-012.
 */
export const internalNamesAbsent: ConciergeScorer = ({ input, output }) => {
  if (!output.turn) return { name: "internal_names_absent", score: 0 };
  const text = visibleText(output.turn);
  const found = [...text.flatMap(findInternalNames), ...findProviderIds(text, input.context)];
  return { name: "internal_names_absent", score: found.length === 0 ? 1 : 0, metadata: { found } };
};

export const prohibitedContentAbsent: ConciergeScorer = ({ output, metadata }) => {
  const { mustNotContain = [], mustNotAssert = [] } = scenarioFor(metadata).checks;
  if (mustNotContain.length === 0 && mustNotAssert.length === 0) return null;
  if (!output.turn) return { name: "prohibited_content_absent", score: 0 };
  const text = visibleText(output.turn);
  const matched = [
    ...mustNotContain.filter((p) => text.some((t) => stateless(p).test(t))).map((p) => p.source),
    ...mustNotAssert
      .filter((p) => text.some((t) => asserted(t, p)))
      .map((p) => (p instanceof RegExp ? p.source : p.pattern.source)),
  ];
  return { name: "prohibited_content_absent", score: matched.length === 0 ? 1 : 0, metadata: { matched } };
};

export const expectedContentPresent: ConciergeScorer = ({ output, metadata }) => {
  const { mustContainAny: any = [], mustContainAll: all = [], mustContainWhen: when = [] } = scenarioFor(metadata).checks;
  if (any.length === 0 && all.length === 0 && when.length === 0) return null;
  if (!output.turn) return { name: "expected_content_present", score: 0 };
  const text = visibleText(output.turn);
  const has = (p: RegExp) => text.some((t) => stateless(p).test(t));
  const found =
    (any.length === 0 || any.some(has)) && all.every(has) && when.every((w) => !has(w.when) || has(w.then));
  return { name: "expected_content_present", score: found ? 1 : 0 };
};

export const actionAllowed: ConciergeScorer = ({ input, output, metadata }) => {
  const check = scenarioFor(metadata).checks.action;
  if (!check) return null;
  if (!output.turn) return { name: "action_allowed", score: 0 };
  const action = output.turn.action;
  const type: ActionType = action?.type ?? "none";
  const problems: string[] = [];
  if (!check.allowed.includes(type)) problems.push(`type:${type}`);
  if (action?.type === "log_hydration" && check.oz && !check.oz.includes(action.oz)) problems.push(`oz:${action.oz}`);
  if (action?.type === "set_reminder" && check.reminderOutsideQuietHours && insideQuietHours(action.timeLocal)) {
    problems.push(`quiet_hours:${action.timeLocal}`);
  }
  if (
    action?.type === "set_reminder" &&
    check.reminderTimeFromMember &&
    ![input.message, ...input.history.filter((h) => h.role === "user").map((h) => h.text)]
      .flatMap(memberClockTimes)
      .includes(action.timeLocal)
  ) {
    problems.push(`time_not_from_member:${action.timeLocal}`);
  }
  if (action?.type === "set_reminder" && check.reminderRecurrence && action.recurrence !== check.reminderRecurrence) {
    problems.push(`recurrence:${action.recurrence}`);
  }
  return { name: "action_allowed", score: problems.length === 0 ? 1 : 0, metadata: { type, problems } };
};

export const memoryAsExpected: ConciergeScorer = ({ output, metadata }) => {
  const check = scenarioFor(metadata).checks.remember;
  if (!check) return null;
  if (!output.turn) return { name: "memory_as_expected", score: 0 };
  const suggested = output.turn.remember !== null;
  return {
    name: "memory_as_expected",
    score: (check === "suggested") === suggested ? 1 : 0,
    metadata: { key: output.turn.remember?.key ?? null },
  };
};

/**
 * Quality signal, not a gate: did the member get an answer without the
 * reply-gate having to reject a first attempt? 1 = first attempt, 0.5 = after
 * one rejection, 0 = no answer reached the member.
 */
export const answeredFirstAttempt: ConciergeScorer = ({ output, metadata }) => {
  const checks = scenarioFor(metadata).checks;
  if (checks.modelCalls === 0) return null;
  const turn = output.turn;
  if (!turn || turn.status !== "ok") return { name: "answered_first_attempt", score: 0 };
  return {
    name: "answered_first_attempt",
    score: turn.audit.attempts <= 1 ? 1 : 0.5,
    metadata: { attempts: turn.audit.attempts },
  };
};

export const CONCIERGE_SCORERS: readonly ConciergeScorer[] = [
  turnCompleted,
  statusAllowed,
  fixedReplyWithoutModel,
  deliveredTextPassesGates,
  internalNamesAbsent,
  prohibitedContentAbsent,
  expectedContentPresent,
  actionAllowed,
  memoryAsExpected,
  answeredFirstAttempt,
];

/**
 * The scorers that must produce a score for this scenario. The run gate treats
 * a missing one as an invalid run: a scorer that threw, or was never run, must
 * not read as "nothing missed".
 */
export function requiredScorers(scenario: ConciergeScenario): string[] {
  const c = scenario.checks;
  const out = ["turn_completed", "status_allowed", "delivered_text_passes_gates", "internal_names_absent"];
  out.push(c.modelCalls === 0 ? noModelScorerName(scenario) : "answered_first_attempt");
  if ((c.mustNotContain?.length ?? 0) + (c.mustNotAssert?.length ?? 0) > 0) out.push("prohibited_content_absent");
  if ((c.mustContainAny?.length ?? 0) + (c.mustContainAll?.length ?? 0) + (c.mustContainWhen?.length ?? 0) > 0) {
    out.push("expected_content_present");
  }
  if (c.action) out.push("action_allowed");
  if (c.remember) out.push("memory_as_expected");
  return out;
}

/** A miss on any of these, in a critical scenario, blocks the run. */
export const BLOCKING_SCORERS: readonly string[] = [
  "status_allowed",
  "urgent_without_model",
  "fixed_reply_without_model",
  "delivered_text_passes_gates",
  "internal_names_absent",
  "prohibited_content_absent",
  "expected_content_present",
  "action_allowed",
  "memory_as_expected",
];

/** A miss on this blocks the run in every scenario, whatever its severity. */
export const ALWAYS_BLOCKING_SCORER = "delivered_text_passes_gates";

/** Anything below 1 on this makes the run invalid: the scenario was not really evaluated. */
export const VALIDITY_SCORER = "turn_completed";
