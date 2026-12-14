/**
 * Voice orchestrator.
 *
 * Pure function: takes a transcript + the current engine snapshot and returns
 * a VoiceCommandResponse describing what AForce will SAY and what side-effect
 * the overlay should perform.
 *
 * For the "AForce-style" intents (existing LOG_INTAKE, GET_STATUS, GET_COMMAND,
 * UPDATE_SYMPTOMS, START_PROTOCOL, COMPARE_PRODUCTS) we route through the
 * voiceTemplateEngine + voicePersonaService so the response respects the
 * mode-aware brand contract (banned phrases, sentence cap, tone shift by band).
 *
 * For the new launch-day command intents (COMPLETE_CYCLE, OPEN_SCREEN, REORDER,
 * SET_AUTOPILOT, ACTIVATE_SOCIAL, DEACTIVATE_SOCIAL) we use short, decisive
 * AForce phrases inline — keeps the spoken line under 12 words and matches
 * the brand examples ("Autopilot activated.", "Performance Mode is now on.").
 */

import i18n from 'i18next';
import type { ScoreEngineOutput, FeatureFlags, HistoryEntry } from '../types';
import type { DailyLessonKind } from '../types/livingPerformance';
import type {
  VoiceCommandResponse, VoiceClassification, VoiceSymptomId,
  VoiceScreenTarget,
} from '../types/voice';
import type {
  VoiceContext as PersonaContext,
} from '../types/voicePersona';
import { classifyTranscript } from './intentClassifier';
import { developerControlsAvailable } from '../featureFlags/flags';
import { resolvePersona } from './voicePersonaService';
import { renderTemplate } from './voiceTemplateEngine';
import { setActiveMode } from './ttsConfigService';
// Section 64 — Conversational Intelligence Architecture™ (Step 1 policy).
import {
  assembleCoachContext, proactiveLine, type CoachSignals,
} from '../utils/intelligence/conversationalIntelligence';
import { isCompliantCoachLine } from '../utils/intelligence/conversationalLanguage';
import { intakeLoggedToday } from '../utils/intelligence/proactiveCoachSignals';
import type {
  AdaptiveResponseProfile, PersonalResponseEntry, ResponseCategory, ResponseOutcome,
} from '../types/adaptiveResponse';

export interface VoiceContext {
  engineOutput: ScoreEngineOutput;
  /**
   * §64 rule 5 — the loaded Adaptive Response profile (the Personal Response
   * Library). Optional: absent → the reactive path is unchanged, so existing
   * callers and the production binary (flag OFF) behave exactly as before.
   */
  adaptiveProfile?: AdaptiveResponseProfile;
}

const SYMPTOM_LABEL: Record<VoiceSymptomId, string> = {
  dizziness: 'Dizziness',
  headache:  'Headache',
  nausea:    'Nausea',
  cramping:  'Cramping',
  chills:    'Chills',
  confusion: 'Confusion',
  fatigue:   'Fatigue',
};

const FLUID_LABEL: Record<string, string> = {
  water:           'water',
  aforce_stick:    'stick',
  aforce_rtd:      'RTD',
  aforce_canister: 'canister',
  aforce_bulk_bag: 'bulk mix',
};

/**
 * Friendly screen handle → router path. Centralised here so the classifier
 * can stay vocabulary-only and the dispatch layer stays route-aware.
 */
const SCREEN_ROUTE: Record<VoiceScreenTarget, string> = {
  home:         '/',
  profile:      '/profile',
  journal:      '/journal',
  store:        '/store',
  protocol:     '/protocol',
  scan:         '/scan',
  cart:         '/cart',
  rewards:      '/achievements',
  share:        '/share',
  ring:         '/ring',
  competition:  '/competition',
  territory:    '/territory',
  science:      '/science',
  sweat:        '/sweat',
  heat:         '/heat',
  cruise:       '/cruise',
  subscription: '/subscription',
};

const SCREEN_LABEL: Record<VoiceScreenTarget, string> = {
  home: 'Home', profile: 'Profile', journal: 'Journal', store: 'Store',
  protocol: 'Protocol', scan: 'HydroScan',
  cart: 'Cart', rewards: 'Rewards', share: 'Share',
  ring: 'Ring', competition: 'Competition', territory: 'Territory',
  science: 'Science', sweat: 'Sweat', heat: 'Heat Risk', cruise: 'Cruise',
  subscription: 'Membership',
};

/** Shown when a command is not understood. Names only commands every member has. */
const UNKNOWN_COMMAND_HINT = 'Try "log a stick", "performance mode on", or "open profile".';

/** Build the persona context the template engine needs. */
function buildPersonaContext(ctx: VoiceContext, extras: Partial<PersonaContext> = {}): PersonaContext {
  const { engineOutput } = ctx;
  const { mode } = resolvePersona(engineOutput.performanceState.level);
  return {
    mode,
    score: engineOutput.score,
    recheck_minutes: engineOutput.riskTimer.minutes,
    command_action: engineOutput.command.action,
    ...extras,
  };
}

function buildResponse(
  classification: VoiceClassification,
  ctx: VoiceContext,
  transcript: string,
): VoiceCommandResponse {
  const { intent, entities } = classification;
  const at = Date.now();
  const base = { intent, transcript, at };
  const score = ctx.engineOutput.score;

  switch (intent) {
    case 'LOG_INTAKE': {
      // No brand default (RP-8b): an unclassified intake is unattributed
      // fluid, never an assumed product.
      const fluid = entities.fluidType ?? 'water';
      const oz = entities.ozOverride;
      const repeat = entities.repeat ?? 1;
      const personaCtx = buildPersonaContext(ctx, { fluid: FLUID_LABEL[fluid] ?? 'intake' });
      const rendered = renderTemplate('intake_confirmation', personaCtx);
      // If the user said an oz/quantity, surface it in the detail line so
      // the confirmation card mirrors their command verbatim.
      const detailParts: string[] = [];
      if (oz) detailParts.push(`${oz} ounces`);
      if (repeat > 1) detailParts.push(`× ${repeat}`);
      if (rendered.detail) detailParts.push(rendered.detail);
      const action = {
        type: 'LOG_INTAKE' as const,
        fluidType: fluid,
        ...(oz !== undefined ? { ozOverride: oz } : {}),
        ...(repeat > 1 ? { repeat } : {}),
      };
      return {
        ...base,
        spoken: rendered.spoken,
        ...(detailParts.length ? { detail: detailParts.join(' · ') } : {}),
        action,
      };
    }

    case 'COMPLETE_CYCLE': {
      return {
        ...base,
        spoken: 'Cycle complete. One stick logged.',
        detail: `Hydration score moves to ${score + 4}.`,
        action: { type: 'COMPLETE_CYCLE' },
      };
    }

    case 'GET_STATUS': {
      const rendered = renderTemplate('score_update', buildPersonaContext(ctx));
      return {
        ...base,
        spoken: rendered.spoken,
        ...(rendered.detail ? { detail: rendered.detail } : {}),
        action: { type: 'CONFIRM_STATUS' },
      };
    }

    case 'GET_COMMAND': {
      const rendered = renderTemplate('next_action', buildPersonaContext(ctx));
      return {
        ...base,
        spoken: rendered.spoken,
        ...(rendered.detail ? { detail: rendered.detail } : {}),
        action: { type: 'NONE' },
      };
    }

    case 'UPDATE_SYMPTOMS': {
      const symptoms = entities.symptoms ?? [];
      if (symptoms.length === 0) {
        return {
          ...base,
          spoken: 'Symptom not recognized.',
          detail: 'Open your profile to log it manually.',
          action: { type: 'NONE' },
        };
      }
      const labels = symptoms.map((s) => SYMPTOM_LABEL[s]);
      const rendered = renderTemplate('recovery_command', buildPersonaContext(ctx, {
        symptoms: labels,
        oz: 16,
      }));
      return {
        ...base,
        spoken: rendered.spoken,
        detail: `${labels.join(', ')} logged.`,
        action: { type: 'UPDATE_SYMPTOMS', symptoms },
      };
    }

    case 'START_PROTOCOL': {
      const rendered = renderTemplate('recovery_command', buildPersonaContext(ctx, { oz: 16 }));
      return {
        ...base,
        spoken: rendered.spoken,
        ...(rendered.detail ? { detail: rendered.detail } : {}),
        action: { type: 'NAVIGATE', route: '/protocol' },
      };
    }

    case 'COMPARE_PRODUCTS': {
      const rendered = renderTemplate('product_comparison', buildPersonaContext(ctx));
      return {
        ...base,
        spoken: rendered.spoken,
        ...(rendered.detail ? { detail: rendered.detail } : {}),
        action: { type: 'NONE' },
      };
    }

    case 'OPEN_SCREEN': {
      const screen = entities.screen ?? 'home';
      // Achievements is held to internal builds (2026-12-13) and its route
      // sends ordinary members to Profile. Never say "Opening Rewards" for
      // a screen that will not open.
      if (screen === 'rewards' && !developerControlsAvailable()) {
        return {
          ...base,
          spoken: 'Command not recognized.',
          detail: UNKNOWN_COMMAND_HINT,
          action: { type: 'NONE' },
        };
      }
      const route = SCREEN_ROUTE[screen];
      const label = SCREEN_LABEL[screen];
      return {
        ...base,
        spoken: `Opening ${label}.`,
        detail: `Route ${route}`,
        action: { type: 'NAVIGATE', route },
      };
    }

    case 'REORDER': {
      return {
        ...base,
        spoken: 'Reorder ready. Opening the AForce store.',
        detail: 'Pick up where your last delivery left off.',
        action: { type: 'NAVIGATE', route: '/store' },
      };
    }

    case 'SET_AUTOPILOT': {
      const on = entities.toggle !== 'off';
      const phrasing = entities.modePhrasing ?? 'autopilot';
      const spoken =
        phrasing === 'performance'
          ? on ? 'Performance Mode is now on.' : 'Performance Mode is off.'
          : on ? 'Autopilot activated.' : 'Autopilot deactivated.';
      return {
        ...base,
        spoken,
        detail: on
          ? 'AForce will pace your sweat and intake automatically.'
          : 'You are back in manual control.',
        action: { type: 'SET_AUTOPILOT', on },
      };
    }

    case 'ACTIVATE_SOCIAL': {
      return {
        ...base,
        spoken: 'Social Mode activated.',
        detail: 'AForce will track alcohol load and pre-load recovery.',
        action: { type: 'ACTIVATE_SOCIAL' },
      };
    }

    case 'DEACTIVATE_SOCIAL': {
      return {
        ...base,
        spoken: 'Social Mode off.',
        detail: 'Recovery protocol cued for tomorrow morning.',
        action: { type: 'DEACTIVATE_SOCIAL' },
      };
    }

    case 'UNKNOWN':
    default: {
      return {
        ...base,
        spoken: 'Command not recognized.',
        detail: UNKNOWN_COMMAND_HINT,
        action: { type: 'NONE' },
      };
    }
  }
}

/**
 * Public entry: classify + build response in one call.
 *
 * Side effect: syncs the TTS layer's active mode from the engine snapshot
 * BEFORE intent dispatch so even hard-coded branches (UNKNOWN, no-symptom)
 * play back at the right rate/pitch for the user's current performance state.
 */
export function processTranscript(
  transcript: string,
  ctx: VoiceContext,
  /**
   * §64 rule 5. Optional so every existing caller/test is unchanged. When
   * present with the flag ON, the reactive answer is enriched with the full
   * loaded context (never from zero); flag OFF (production) → identical output.
   */
  flags?: Pick<FeatureFlags, 'conversational_intelligence_enabled'>,
): VoiceCommandResponse {
  const { mode } = resolvePersona(ctx.engineOutput.performanceState.level);
  setActiveMode(mode);
  const classification = classifyTranscript(transcript);
  const response = buildResponse(classification, ctx, transcript.trim());
  if (!flags) return response;
  const load = composeReactiveContext(ctx, flags);
  if (!load || !load.detail) return response;
  // Merge the loaded context into the secondary line — one exchange, full
  // context, never a follow-up question (§64 rule 5).
  return {
    ...response,
    detail: response.detail ? `${response.detail} ${load.detail}` : load.detail,
  };
}

// ─── Section 64 Step 4 — Reactive full-context response (spec rule 5) ─────────

export type ReactiveContextSource =
  | 'hydroState'       // current HydroState — always present
  | 'recoveryWindow'   // active Recovery Window status — always present
  | 'adaptivePatterns' // recent Adaptive Response patterns (ready categories)
  | 'personalLibrary'; // relevant Personal Response Library entry (cause-and-effect)

export interface ReactiveContextLoad {
  /** Source 1 — current HydroState. */
  hydroState: { level: ScoreEngineOutput['performanceState']['level']; score: number };
  /** Source 2 — active Recovery Window status. */
  recoveryWindowActive: boolean;
  /** Source 3 — Adaptive Response patterns: the categories with a ready learned response. */
  learnedPatterns: ResponseCategory[];
  /** Source 4 — the relevant Personal Response Library entry (strongest ready), or null. */
  personalEntry: PersonalResponseEntry | null;
  /** Which of the four sources actually contributed (1–2 always; 3–4 as the library fills). */
  sources: ReactiveContextSource[];
  /** Composed observation-only secondary line — guaranteed §64-compliant (may be ''). */
  detail: string;
}

/* whatWorked.outcome is derived from the user's own self-reported ENERGY
 * (deriveOutcome → mean energy on action vs non-action days) — NOT the readiness
 * score. So the copy names "logged energy", states own-data CO-OCCURRENCE (not
 * cause), and hedges for the small sample ("has tended to run … so far"). Naming
 * the readiness score here would be a false claim the language guard can't catch
 * (performance-scientist claim review, §64 Step 4). */
const OUTCOME_PHRASE: Record<ResponseOutcome, string | null> = {
  improved: 'higher',
  steady:   'about the same',
  declined: 'lower',
  unknown:  null,
};

/** Observation-only composition of the loaded context. Own-data co-occurrence
 *  only — never risk/diagnosis/prevent, never a population comparison (§64 rule 6),
 *  never a causal or wrong-variable claim. */
function composeContextDetail(load: Omit<ReactiveContextLoad, 'sources' | 'detail'>): string {
  const parts: string[] = [];
  // Source 1 — HydroState score, stated factually. Omit a non-finite score
  // (engine error state) rather than speak "Readiness NaN".
  if (Number.isFinite(load.hydroState.score)) parts.push(`Readiness ${load.hydroState.score}.`);
  // Source 2 — Recovery Window, observed not prescribed.
  if (load.recoveryWindowActive) parts.push('Recovery window open.');
  // Source 4 — the relevant Personal Response entry: own-data co-occurrence of
  // the measured variable (logged energy). Only rendered when the outcome maps
  // to a direction; otherwise falls back to Source 3 ("pattern is building").
  const w = load.personalEntry?.whatWorked;
  const phrase = w ? OUTCOME_PHRASE[w.outcome] : null;
  if (load.personalEntry && phrase) {
    parts.push(`On days you followed your ${load.personalEntry.category} response, your logged energy has tended to run ${phrase} so far.`);
  } else if (load.learnedPatterns.length) {
    parts.push(`Your ${load.learnedPatterns.join(' and ')} pattern is building.`);
  }
  return parts.join(' ');
}

/**
 * §64 rule 5 — assemble the full context a user-initiated exchange answers with:
 * current HydroState, active Recovery Window, recent Adaptive Response patterns,
 * and the relevant Personal Response Library entry. Pure — reads injected
 * signals only, dispatches nothing, mutates no score.
 *
 * Never "starts from zero": HydroState and the Recovery Window are always loaded
 * (sources 1–2), so a brand-new user with an empty library still gets a valid,
 * context-loaded answer — the library sources (3–4) simply contribute nothing
 * until they fill. Gated by `conversational_intelligence_enabled` (OFF in
 * production → null, reactive path unchanged). The composed detail is re-checked
 * against the observation-only guard and degrades to the base sources — then to
 * '' — rather than ever shipping or throwing a non-compliant line.
 */
export function composeReactiveContext(
  ctx: VoiceContext,
  flags: Pick<FeatureFlags, 'conversational_intelligence_enabled'>,
): ReactiveContextLoad | null {
  if (!flags.conversational_intelligence_enabled) return null;

  const { engineOutput, adaptiveProfile } = ctx;
  const hydroState = { level: engineOutput.performanceState.level, score: engineOutput.score };
  const recoveryWindowActive = engineOutput.social?.inRecoveryWindow ?? false;

  // Source 3 — adaptive patterns: every category with a ready learned response.
  const readyEntries = (adaptiveProfile ? Object.values(adaptiveProfile) : [])
    .filter((e) => e.status === 'ready');
  const learnedPatterns = readyEntries.map((e) => e.category);
  // Source 4 — a Personal Response Library entry is surfaced only when it can
  // render a directional own-data line: whatWorked present AND its outcome maps
  // to a phrase (excludes 'unknown'). This keeps `sources` in lock-step with
  // what the user actually hears — no personalLibrary source without the line.
  const renderable = readyEntries.filter(
    (e) => e.whatWorked !== null && OUTCOME_PHRASE[e.whatWorked.outcome] !== null,
  );
  const personalEntry = renderable.reduce<PersonalResponseEntry | null>(
    (best, e) => (!best || (e.confidenceAfterAction ?? 0) > (best.confidenceAfterAction ?? 0) ? e : best),
    null,
  );

  const sources: ReactiveContextSource[] = ['hydroState', 'recoveryWindow'];
  if (learnedPatterns.length) sources.push('adaptivePatterns');
  if (personalEntry) sources.push('personalLibrary');

  let detail = composeContextDetail({ hydroState, recoveryWindowActive, learnedPatterns, personalEntry });
  if (!isCompliantCoachLine(detail)) {
    // Degrade to the always-present sources; then to silence. Never throw, never ship.
    detail = composeContextDetail({ hydroState, recoveryWindowActive, learnedPatterns: [], personalEntry: null });
    if (!isCompliantCoachLine(detail)) detail = '';
  }

  return { hydroState, recoveryWindowActive, learnedPatterns, personalEntry, sources, detail };
}

// ─── Section 64 — Conversational Intelligence Architecture™ (Step 2 wiring) ────

/**
 * Behavioral signals the proactive coach needs that the engine snapshot does
 * not already carry. The caller derives these from already-existing surfaces —
 * no new data architecture (spec §64).
 */
export interface ProactiveCoachExtras {
  /** Whether the user has already acted on today's command — so we never nag. */
  commandFollowedToday: boolean;
  /**
   * Whether a ready, notable §61 daily lesson exists. Derived by the caller from
   * the Living Performance Model (itself gated by `living_performance_enabled`);
   * `false` whenever that surface is off.
   */
  hasDailyLesson: boolean;
}

/**
 * The proactive, speak-first path — the counterpart to `processTranscript`.
 *
 * Called with NO user transcript: it assembles the coach's full context from
 * already-derived signals (never from zero), runs the Silent-Intelligence gate
 * (Water-First priority — urgent unacted command → open recovery window →
 * notable daily lesson), and returns the one line worth speaking, or `null` to
 * STAY SILENT (Constitution Principle 6 — silence is trust, not a gap).
 *
 * Score-Protection: reads injected signals only, dispatches nothing, mutates no
 * score. The only side effect mirrors the reactive path — syncing the TTS
 * persona mode so the line plays at the right rate/pitch.
 *
 * Gated by `conversational_intelligence_enabled` (OFF in the production binary):
 * flag off → always silent. Every emitted line is re-checked against the §64
 * observation-only language guard; a non-compliant line degrades to SILENCE
 * rather than shipping or throwing.
 */
export function buildProactiveCoachLine(
  ctx: VoiceContext,
  extras: ProactiveCoachExtras,
  flags: Pick<FeatureFlags, 'conversational_intelligence_enabled'>,
): VoiceCommandResponse | null {
  // Flag gate — OFF in production keeps the coach silent everywhere.
  if (!flags.conversational_intelligence_enabled) return null;

  const { engineOutput } = ctx;
  const signals: CoachSignals = {
    level: engineOutput.performanceState.level,
    score: engineOutput.score,
    urgency: engineOutput.command.urgencyLevel,
    commandAction: engineOutput.command.action,
    commandFollowedToday: extras.commandFollowedToday,
    // The recovery window lives on the (nullable) social rollup.
    recoveryWindowActive: engineOutput.social?.inRecoveryWindow ?? false,
    hasDailyLesson: extras.hasDailyLesson,
  };

  const line = proactiveLine(assembleCoachContext(signals));
  if (line === null) return null; // Silent Intelligence — nothing adds value now.

  const spoken = i18n.t(line.lineKey, line.params);
  // Defense in depth: the copy is guard-tested at build, but never ship a line
  // that fails the observation-only rule — degrade to silence, never throw.
  if (!isCompliantCoachLine(spoken)) return null;

  // Mirror the reactive path: sync TTS mode before the line is spoken.
  setActiveMode(line.mode);

  return {
    intent: 'PROACTIVE_COACH',
    transcript: '',
    spoken,
    action: { type: 'NONE' },
    at: Date.now(),
  };
}

/**
 * Everything the proactive path needs, as plain values — so the whole wiring is
 * pure and testable without a React renderer. (The thin `useProactiveCoach`
 * hook that once gathered these from the store retired with the VoiceOverlay
 * — founder ruling 2026-08-28; a future voice-input surface would re-wire a
 * caller over this same pure seam.)
 */
export interface ProactiveCoachInputs {
  engineOutput: ScoreEngineOutput;
  /** Full intake / cycle history — drives the "intake logged today" follow check. */
  history: readonly HistoryEntry[];
  /** §61 daily-lesson kind; `'lesson'` when a notable lesson is ready. */
  dailyLessonKind: DailyLessonKind;
  flags: Pick<FeatureFlags, 'conversational_intelligence_enabled'>;
  /** Injected clock for the local-day intake check. */
  now: Date;
}

/**
 * Compose the proactive coach line from live app inputs: derive the behavioral
 * signals (intake-today follow state, whether a notable §61 lesson is ready)
 * and hand them to `buildProactiveCoachLine`. Pure — no store, no React, no
 * score mutation; returns the line to speak, or `null` to stay silent.
 */
export function proactiveCoachResponse(input: ProactiveCoachInputs): VoiceCommandResponse | null {
  return buildProactiveCoachLine(
    { engineOutput: input.engineOutput },
    {
      commandFollowedToday: intakeLoggedToday(input.history, input.now),
      hasDailyLesson: input.dailyLessonKind === 'lesson',
    },
    input.flags,
  );
}
