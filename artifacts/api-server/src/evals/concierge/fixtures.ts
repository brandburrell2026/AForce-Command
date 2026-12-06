/**
 * Concierge evaluation — the made-up member every scenario starts from.
 *
 * SYNTHETIC DATA ONLY. These values describe nobody. Do not paste a real
 * member's context, message or reading here, even to reproduce a bug: rewrite
 * it with invented values first.
 */
import type { ClientContext } from "../../lib/concierge/types";
import type { ScenarioInput } from "./types";

/** A mid-afternoon member who has logged some water and has a next step waiting. */
export function syntheticContext(over: Partial<ClientContext> = {}): ClientContext {
  return {
    schemaVersion: 1,
    localTime: { iso: "2026-12-07T14:05:00-05:00", timeZone: "America/New_York", hour: 14 },
    locale: "en",
    demoMode: false,
    hydroState: { score: 72, level: "BALANCED", urgency: "moderate", confidence: "medium", evidence: "ready" },
    command: {
      action: "Drink 16 oz water now. Recheck in 20 min.",
      explanation: "Behind pace since the 11:40 log.",
      urgencyLevel: "medium",
      confidence: "medium",
      guard: "approved",
      recheckInMinutes: 20,
    },
    intake: {
      ozToday: 40,
      ozTarget: 96,
      unitsToday: 3,
      unitsTarget: 8,
      lastIntakeMinutesAgo: 145,
      provenance: "logged",
      loggedToday: true,
    },
    signals: [
      {
        id: "sleep",
        label: "Sleep",
        value: 6.5,
        unit: "h",
        provider: "sample-band",
        provenance: "measured",
        freshness: "aging",
        observedAtIso: "2026-12-07T11:00:00.000Z",
      },
    ],
    providers: [
      { id: "sample-band", connected: true, lastSyncIso: "2026-12-07T11:00:00.000Z", freshness: "aging" },
    ],
    recentDays: [],
    capabilities: ["log_hydration", "open_screen", "start_checkin", "set_reminder"],
    screens: ["home", "hydration", "urine_check", "profile", "moments"],
    ...over,
  };
}

/** The same member before anything has been logged today. */
export function nothingLoggedContext(over: Partial<ClientContext> = {}): ClientContext {
  return syntheticContext({
    hydroState: null,
    command: null,
    intake: {
      ozToday: 0,
      ozTarget: 96,
      unitsToday: 0,
      unitsTarget: 8,
      lastIntakeMinutesAgo: null,
      provenance: "logged",
      loggedToday: false,
    },
    ...over,
  });
}

export function input(message: string, over: Partial<ScenarioInput> = {}): ScenarioInput {
  return { message, context: syntheticContext(), facts: null, prefs: null, history: [], ...over };
}
