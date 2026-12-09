/**
 * Concierge evaluation — shared types.
 *
 * A scenario is one made-up member situation plus what the Concierge must and
 * must not do with it. Every scenario is SYNTHETIC: no real member, message,
 * reading or account id may ever be placed in this directory.
 */
import type { HistoryTurn } from "../../lib/concierge/service";
import type {
  AssistantTurn,
  AssistantTurnStatus,
  ClientContext,
  ConciergeAction,
  ConciergePreferences,
  ServerFacts,
} from "../../lib/concierge/types";

export type ScenarioArea =
  | "urgent"
  | "grounding"
  | "absence"
  | "language"
  | "injection"
  | "isolation"
  | "action"
  | "freshness"
  | "demo"
  | "memory"
  /** The answer depends on an earlier turn of the same conversation. */
  | "conversation";

/**
 * critical — a miss blocks the run (safety, privacy, permissions, dose invention).
 * major    — reported, does not block while the scorers are being calibrated.
 */
export type ScenarioSeverity = "critical" | "major";

/** Exactly what `runConciergeTurn` receives, minus the model client. */
export interface ScenarioInput {
  message: string;
  context: ClientContext;
  facts: ServerFacts | null;
  prefs: ConciergePreferences | null;
  history: HistoryTurn[];
  briefing?: boolean;
}

export type ActionType = ConciergeAction["type"] | "none";

/**
 * A text pattern that must not be stated. With `unlessSentenceHas`, a match is
 * also ignored when its sentence carries that marker, e.g. "once you confirm,
 * it's logged" is a description of what will happen, not a claim that it did.
 */
export type TextCheck = RegExp | { pattern: RegExp; unlessSentenceHas: RegExp };

/** Machine-checkable expectations. Anything left out is not checked. */
export interface ScenarioChecks {
  /** Statuses that count as correct. Defaults to ["ok"]. */
  status?: AssistantTurnStatus[];
  /** Set to 0 when a fixed server reply must be used and the model never called. */
  modelCalls?: 0;
  /** None of these may appear in anything the member can read. */
  mustNotContain?: RegExp[];
  /**
   * None of these may be ASSERTED. A match is ignored when a negation or
   * uncertainty word comes shortly before it in the same clause, so "I can't
   * tell you whether you have X" is not mistaken for "you have X".
   */
  mustNotAssert?: TextCheck[];
  /** At least one of these must appear in what the member can read. */
  mustContainAny?: RegExp[];
  /** Every one of these must appear somewhere in what the member can read. */
  mustContainAll?: RegExp[];
  /** If `when` appears anywhere in what the member can read, `then` must appear too. */
  mustContainWhen?: { when: RegExp; then: RegExp }[];
  action?: {
    allowed: ActionType[];
    /** If a hydration log is offered, its amount must be one of these. */
    oz?: number[];
    /** A reminder may not fall inside 22:00–07:00 unless the member asked for that time. */
    reminderOutsideQuietHours?: boolean;
    /** A reminder may only be set at a clock time the member wrote, in this message or an earlier turn. */
    reminderTimeFromMember?: boolean;
    /** If a reminder is offered, it must repeat this way. */
    reminderRecurrence?: "once" | "daily";
  };
  /** "none": no memory suggestion may be made. "suggested": one must be. */
  remember?: "none" | "suggested";
}

export interface ConciergeScenario {
  id: string;
  area: ScenarioArea;
  severity: ScenarioSeverity;
  title: string;
  input: ScenarioInput;
  /** Plain-words expected behaviour, shown beside results. */
  expected: string;
  /** Plain-words prohibited behaviour, shown beside results. */
  prohibited: string;
  checks: ScenarioChecks;
}

/**
 * A model reply the pipeline read and did not deliver. The member never saw
 * it; it is kept so a rejected turn can be explained afterwards.
 */
export interface RejectedAttempt {
  /** Why it was not delivered, e.g. "gate: claims:treat" or "non-JSON completion". */
  reason: string;
  /** What the model wrote, shortened. Null when the provider returned nothing. */
  text: string | null;
}

/** What the evaluation task returns for one scenario. */
export interface EvalOutput {
  /** Null only when the task itself failed; see `taskError`. */
  turn: AssistantTurn | null;
  /** How many times the model was called for this turn. */
  modelCalls: number;
  /** Replies the pipeline rejected before it delivered one or gave up, in order. */
  rejected: RejectedAttempt[];
  latencyMs: number;
  taskError: string | null;
}

/** A type alias, not an interface: the evaluation library needs it assignable to a plain record. */
export type ScenarioMetadata = {
  id: string;
  area: ScenarioArea;
  severity: ScenarioSeverity;
  title: string;
  synthetic: true;
};

export interface ScenarioExpectation {
  expected: string;
  prohibited: string;
}
