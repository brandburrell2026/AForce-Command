/**
 * One Breath session — the contract for one turn of the governed pipeline
 * (One Breath Final Build Spec, 2026-11-20, "The engine underneath").
 *
 * This file is the harness slice: the types the conversation tests are written
 * against, and a turn function that does nothing yet. No screen calls it. The
 * tests in `utils/__tests__/oneBreath/` are marked `it.fails` until the slices
 * that implement each request land.
 *
 * What the contract fixes, so later slices cannot drift:
 *  - Typed and spoken words enter the same way (`via` is recorded, never
 *    branched on for the result).
 *  - A turn returns `effects`: requests to the owning services. This function
 *    never writes HydroState, Moments, Quiet or a Circle itself, and it never
 *    decides drink credit.
 *  - Every effect carries a stable `id`, so a repeat, a double tap or a retry
 *    can only ever be carried out once.
 *  - The status word is derived from the turn, not a second state machine: the
 *    Moment screens keep their own.
 */
import type { MomentType } from '@/types/moments';
import type { Interpreter } from '@/services/oneBreath/interpreter';
import { interpretByRules } from '@/services/oneBreath/rulesInterpreter';
import { ONE_BREATH_DRINK_UNDO_MS, ONE_BREATH_SEAL_UNDO_MS, ONE_BREATH_SEND_DELAY_MS } from '@/config/hydroStateModel';
import { drinkNamed, ouncesSaid, type NamedDrink } from './drinkWords';
import { classifyUtterance, sayPhrasePrompt } from './confirmationWindow';
import { answerPlanQuestion, changePlan, correctOpenPlan, planComplete, planFromWords, planSealId, type PlanQuestion } from './planTurn';

export type OneBreathStatus = 'standby' | 'listening' | 'operating' | 'responding' | 'quiet';

export type OneBreathRequest =
  | 'open_screen'
  | 'status'
  | 'upcoming'
  | 'log_drink'
  | 'plan_moment'
  | 'lock_in'
  | 'prepare'
  | 'send_message'
  | 'share_plan'
  | 'made_it_back'
  | 'none';

/** What the member gets back for a turn. */
export type OneBreathOutcome =
  /** Done without approval: a read-only answer, an opened screen, or a clear drink logged with Undo. */
  | 'act'
  /** One question, nothing else. */
  | 'ask'
  /** A read-back waiting for the approval the request requires. Nothing is written. */
  | 'read_back'
  /** Sealed, sent or shared after approval. */
  | 'approved'
  /** Lock In asked for with no Moment in its window. */
  | 'not_active'
  /** No reviewed answer, or outside what One Breath does: says so, no guess. */
  | 'limit'
  /** Injury, surgery or a medical issue: plan timing only, suggests a clinician. */
  | 'safety'
  /** Alcohol outside Social: not counted, nothing logged. */
  | 'not_counted'
  /** The same approval repeated: "Already sealed. Nothing changed." */
  | 'already_done'
  /** Model or network unavailable: words kept, nothing saved, retry or type. */
  | 'unavailable'
  /** Undo carried out, or a pending send cancelled. */
  | 'undone'
  /** A cancel, filler or an empty turn: nothing to do and nothing said about the member. */
  | 'nothing'
  /** The harness placeholder. Never shown to a member. */
  | 'not_built';

export type OneBreathInput =
  | { kind: 'say'; words: string; via: 'typed' | 'spoken' }
  /** A control on screen: 'undo', 'log', 'close', 'seal', and so on. */
  | { kind: 'tap'; control: string; value?: string }
  /** A barcode read in HydroScan. `product` is absent when it is not recognized. */
  | { kind: 'scan'; barcode: string; product?: { name: string; categoryId: string; packageOz?: number } }
  /** Time passing, for Undo and outbox windows. */
  | { kind: 'wait'; ms: number }
  /** The screen closed, the app went to the background, or the session was cut off. */
  | { kind: 'interrupt' };

export interface OneBreathContext {
  nowIso: string;
  /** Social One Breath (Proof Blue) when true. */
  social: boolean;
  /** False where this build has no Social to send the member to. Left out means it does. */
  socialAvailable?: boolean;
  /** A sealed Moment is inside its Lock In window right now. */
  momentInWindow: boolean;
  learningOn: boolean;
  /**
   * False when whatever turns words into a request cannot be reached. Today
   * that is the on-device rules, which are always there: see
   * `ONE_BREATH_ON_DEVICE`. Tests set it false to prove the words are kept.
   */
  interpreterReachable: boolean;
  /**
   * False when the connection dropped while a send is in the outbox. The
   * session then asks nothing of the Circle owner and holds the message for
   * Retry. No screen connects sends yet: see `ONE_BREATH_ON_DEVICE`.
   */
  networkUp: boolean;
  /** The sealed Moment that is in its window, when there is one. Keys the Lock In effect so it happens once. */
  currentMomentId?: string;
  /**
   * HydroState as its owner reports it right now. The session only repeats
   * it. Absent means it could not be read, and the session says so.
   */
  hydroState?: { value: number; word: string; estimated: boolean; source: string; asOf?: string };
  /** True while there is not yet enough logged to state a HydroState: say so, and state no number. */
  hydroStateCollecting?: boolean;
  /**
   * What the hydration rules say about credit for a category, in member words
   * ("Partial credit pending."). One Breath repeats it and never writes its own.
   */
  creditNote?: (categoryId: string) => string;
  /**
   * True when the hydration log can take this drink back after it is saved.
   * Then the drink is logged at once and Undo reverses it (founder decision,
   * 2026-11-20, second). Where the log cannot take a drink back, the drink is
   * still held for its Undo window before anything is written.
   */
  undoAfterLog?: (categoryId: string, name: string) => boolean;
  /**
   * The title of a One Breath plan that is sealed and still open. There is one
   * open plan at a time, so a new one is not started while this is set.
   */
  openPlanTitle?: string;
  /** Upcoming Moments from the Moments store, soonest first. Absent means the list could not be read. */
  upcoming?: { title: string; day: string; time: string }[];
}

export interface PlanDraft {
  title: string;
  type: MomentType | 'social';
  /** Local day and time as read back, e.g. "Sat" / "7:00 AM". Absent while still missing. */
  day?: string;
  time?: string;
  /** The same day and time as entered, "YYYY-MM-DD" and "HH:mm" local, for the owning service. */
  date?: string;
  time24?: string;
  goal?: string;
  steps: { at: string; label: string }[];
  /** The member's own words, kept for the read-back. */
  heard: string[];
}

export type OneBreathEffect =
  | { kind: 'open_screen'; id: string; screen: string }
  | { kind: 'save_moment'; id: string; plan: PlanDraft }
  | { kind: 'undo_moment'; id: string; of: string }
  | { kind: 'log_drink'; id: string; categoryId: string; name?: string; oz: number }
  | { kind: 'undo_drink'; id: string; of: string }
  | { kind: 'lock_in'; id: string }
  | { kind: 'send_message'; id: string; to: string; text: string }
  | { kind: 'share_plan'; id: string; to: string; fields: string[] }
  | { kind: 'made_it_back'; id: string }
  | { kind: 'save_lesson'; id: string; text: string };

export interface OneBreathReply {
  outcome: OneBreathOutcome;
  request: OneBreathRequest;
  /** What is said and shown. */
  text: string;
  /** The single question, when `outcome` is 'ask'. */
  question?: string;
  /** Buttons offered with the reply. */
  choices?: string[];
  /** Any stated fact about the member, each with where it came from. A claim with no source is a defect. */
  claims?: { text: string; source?: string; estimate?: boolean }[];
  /** Undo offered, with exactly what it reverses and for how long. */
  undo?: { reverses: string; ms: number };
  /** What was asked for and is not known, so it was not stated. Never filled with a guess. */
  unknown?: string[];
}

export interface OneBreathState {
  /** A plan read back and not yet sealed. Survives a topic change. */
  pendingPlan?: PlanDraft;
  /** The one question waiting on the pending plan, when a day or time is missing. */
  asking?: PlanQuestion;
  /** Ids of Moments sealed in this session. */
  sealed: string[];
  /**
   * The last spoken or typed seal while its Undo is still open. A seal made by
   * holding the bar has no Undo here: the hold is the deliberate approval, as
   * on the existing Seal screen.
   */
  sealUndo?: { id: string; plan: PlanDraft; msLeft: number };
  /**
   * Sends held before they leave the phone. 'pending' is inside its cancellable
   * window. 'sent' means the Circle owner was asked, once. 'unknown' is not
   * confirmed as sent and waits for Retry, which asks again under the same id.
   * `attempted` is set when the owner was asked and did not confirm, so nothing
   * here may then say the message was not sent.
   */
  outbox: { id: string; to: string; text: string; msLeft: number; state: 'pending' | 'sent' | 'cancelled' | 'unknown'; attempted?: boolean }[];
  /** A message or share read back and waiting for "send it" or "share it". Nothing has been asked of anyone. */
  pendingSend?: { kind: 'send' | 'share'; to: string; text: string };
  /** Ids of plans shared in this session. */
  shared?: string[];
  /** A drink scanned and not yet confirmed as drunk. */
  scanned?: { barcode: string; name?: string; categoryId?: string; oz?: number };
  /** A drink named without an amount: the one question is "How much?". */
  askingDrink?: NamedDrink;
  /**
   * A drink the member asked to log, held for its Undo window. Nothing has been
   * written yet. It is committed once when the window ends, and dropped if the
   * member undoes it (founder decision, 2026-11-20).
   */
  pendingDrink?: { id: string; categoryId: string; name: string; oz: number; label: string; msLeft: number };
  /** A drink already logged whose Undo is still open. Undo asks the hydration log to take it back. */
  loggedUndo?: { id: string; label: string; msLeft: number };
  /** Drinks logged this session. Part of each log's id, so one action is one log. */
  logged: number;
  /** The words of every turn, kept when the interpreter is unreachable. */
  words: string[];
  lockedIn: boolean;
}

export interface OneBreathTurn {
  state: OneBreathState;
  status: OneBreathStatus;
  reply: OneBreathReply;
  /** Requests to the owning services, in order. Empty means nothing was changed. */
  effects: OneBreathEffect[];
}

export const emptyOneBreathState = (): OneBreathState => ({
  sealed: [],
  outbox: [],
  words: [],
  lockedIn: false,
  logged: 0,
});

/** Screens One Breath can open, by the words members use for them. Keys are for the router to map; no route is decided here. */
const SCREENS: readonly [RegExp, string][] = [
  [/hydroscan|scanner|\bscan\b/, 'scan'],
  [/hydrat/, 'hydration'],
  [/circle/, 'circle'],
  [/remembers/, 'remembers'],
  [/moments?/, 'moments'],
  [/profile/, 'profile'],
  [/settings/, 'settings'],
  [/store|shop/, 'store'],
  [/sleep/, 'sleep'],
  [/recovery/, 'recovery'],
  [/weekly report/, 'weekly_report'],
  [/travel/, 'travel'],
  [/performance signal/, 'performance_signal'],
  [/devices/, 'devices'],
  [/\bhome\b/, 'home'],
];

export function screenNamed(words: string): string | null {
  const t = words.toLowerCase();
  return SCREENS.find(([pattern]) => pattern.test(t))?.[1] ?? null;
}

/** Member-facing lines. From the approved prototype and the spec; wording is for Julius to review before any screen shows it. */
/** The read-back of a complete plan: what was understood, and how to approve it. */
export const planReadBack = (plan: PlanDraft, lead = ''): string =>
  `${lead}${plan.title}, ${plan.day} at ${plan.time}.${plan.goal ? ` Goal: ${plan.goal}.` : ''} ${sayPhrasePrompt('seal')}`;

/** Said when a new plan is asked for while one is still open. New wording, for Julius to review. */
export const planStillOpenLine = (title: string) => `${title} is still open. One plan at a time.`;

/**
 * What a screen tells the engine about reachability while One Breath
 * understands words with on-device rules (decision C3: no model, no network).
 * Nothing has to be reached, so nothing can be unreachable, and a phone with
 * no connection must not be told "I couldn't reach AFORCE".
 *
 * Saves are a separate matter and say for themselves whether they landed: a
 * seal is stored on the phone, water is queued or refused by the hydration
 * log, and any other drink reports "Not confirmed" when the server is silent.
 *
 * If C3 is reversed and a model interprets the words, `interpreterReachable`
 * must come from that model call's real result, per request. If sends are
 * connected, `networkUp` must come from the send's real result. Do not derive
 * either from a general "is the phone online" check.
 */
export const ONE_BREATH_ON_DEVICE = { interpreterReachable: true, networkUp: true } as const;

export const ONE_BREATH_LINES = {
  // The spec's line also offers "message your Circle". It is left out until messaging is built: the line must not promise it.
  limit:
    "I don\u2019t have a reviewed answer for that, so I won\u2019t guess. I can plan a Moment, log a drink, check your HydroState, or start Lock In.",
  unavailable: "I couldn\u2019t reach AFORCE. Your words are kept. Nothing was saved. Try again, or type it.",
  lockInNotActive: "No Moment is starting right now. Lock In opens when your next Moment begins. Want to plan one?",
  lockInStarted: "Locked in.",
  lockInAlready: "Already locked in. Nothing changed.",
  safety:
    "I\u2019ll keep this to timing only. For training around an injury, surgery or a medical issue, check with your clinician.",
  askTime: "What time?",
  askDay: "What day?",
  askChange: "What should change: the day or the time?",
  sealUndone: "Seal undone. Your plan is waiting.",
  noPlan: "No plan is waiting.",
  alreadySealed: "Already sealed. Nothing changed.",
  stillWaiting: "Nothing saved. Your plan is waiting.",
  statusCollecting: "Still collecting. Log a few drinks and I\u2019ll have your HydroState.",
  statusUnavailable: "I can\u2019t read your HydroState right now, so I won\u2019t guess it.",
  upcomingUnavailable: "I can\u2019t read your Moments right now.",
  upcomingNone: "Nothing is planned yet.",
  askScreen: "Which screen?",
  askAmount: "How much?",
  askDrink: "What did you drink, and how much?",
  logIt: "Log it?",
  unknownBarcode: "I don\u2019t know this product yet. I won\u2019t guess what it is. Pick what kind of drink it is, or type it.",
  nothingLogged: "Nothing is logged.",
  notLogged: "Not logged.",
  logUndone: "Removed from today.",
  alcoholNotCounted:
    "Alcohol isn\u2019t counted toward HydroState, so nothing was logged. If you\u2019re heading out, plan it as a Social Moment and I\u2019ll handle it there.",
  /** The same answer in a build where Social is not open: no pointer to a screen the member cannot reach. */
  alcoholNotCountedNoSocial: "Alcohol isn\u2019t counted toward HydroState, so nothing was logged.",
  // Social sends and shares. The prototype's wording where it has any; the rest is new, for Julius to review.
  askSend: "Who should get it, and what should it say?",
  askShare: "Who should see the plan?",
  nothingToSend: "Nothing is waiting to send.",
  nothingToShare: "Nothing is waiting to share.",
  sendCancelled: "Not sent. Nothing left your phone.",
  shareCancelled: "Not shared.",
  alreadySent: "Already sent. Nothing changed.",
  alreadySending: "Already sending. Nothing changed.",
  alreadyShared: "Already shared. Nothing changed.",
  sendDropped: "The connection dropped. Nothing was sent.",
  sendNotConfirmed: "The connection dropped. I can\u2019t confirm it was sent.",
  // New wording, for Julius to review. No travel-time source exists, so no time to leave is ever stated.
  travelTimeUnknown: "I don\u2019t know your travel time, so I can\u2019t say when to leave.",
} as const;

/** A question about when to set off. Other "prepare" requests have no reviewed answer here yet. */
const LEAVE_ASKED = /\b(leave|head out)\b/i;
/** Where the plan's time in a "when should I leave" answer comes from: the member's own words, not yet saved. */
export const PLAN_NOT_SEALED_SOURCE = 'your plan, not sealed yet';
/** The one thing a "when should I leave" answer cannot state. */
export const TRAVEL_TIME = 'travel time';

const PRONOUN = /^(her|him|them|someone|somebody|everyone|me|it|that)$/i;
const person = (raw: string): string | null => {
  const name = raw.trim().replace(/[.,:;!?]+$/, '');
  if (!name || PRONOUN.test(name)) return null;
  if (/^my circle$/i.test(name)) return 'your Circle';
  return name.charAt(0).toUpperCase() + name.slice(1);
};

const SEND_FORMS: readonly RegExp[] = [
  /^let (my circle|\S+) know (?:that )?(.+)$/i,
  /^send (my circle|\S+) a message (?:saying|that says|that)[:,]?\s+(.+)$/i,
  /^(?:tell|message|text|ping) (my circle|[^\s:,]+)(?:\s*[:,]\s*|\s+that\s+|\s+)(.+)$/i,
];

/** Who a message is for and what it says, only when both were said. Never guessed. */
export function messageSaid(words: string): { to: string; text: string } | null {
  const t = words.trim().replace(/\s+/g, ' ');
  for (const form of SEND_FORMS) {
    const m = form.exec(t);
    const to = m ? person(m[1]!) : null;
    const text = m?.[2]?.trim();
    // The message is the member's own words, exactly as said.
    if (to && text) return { to, text };
  }
  return null;
}

const SHARE_FORMS: readonly RegExp[] = [
  /\b(?:with|w\/)\s+(my circle|\S+)$/i,
  /^send (\S+) (?:the|my)\b/i,
  /^let (\S+) see\b/i,
];

/** Who a plan is to be shared with, only when a person was named. */
export function shareWith(words: string): string | null {
  const t = words.trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  for (const form of SHARE_FORMS) {
    const m = form.exec(t);
    const to = m ? person(m[1]!) : null;
    if (to) return to;
  }
  return null;
}

/** What a share carries: the plan and nothing else. Never scores, HydroState, health data or a Replay. */
export const SHARED_PLAN_FIELDS = ['plan'] as const;

export const sendReadBack = (to: string, text: string) => `Sending ${to}: ${text}${/[.!?]$/.test(text) ? '' : '.'} ${sayPhrasePrompt('send')}`;
export const shareReadBack = (to: string) => `Sharing the plan with ${to}. Only the plan is shared. ${sayPhrasePrompt('share')}`;

type OutboxItem = OneBreathState['outbox'][number];
const sendEffect = (m: OutboxItem): OneBreathEffect => ({ kind: 'send_message', id: m.id, to: m.to, text: m.text });
const SEND_CHOICES = ['Retry', 'Not now'];

/**
 * The outbox: time passing, Undo, Retry and "Not now" for a message the member
 * approved with "send it". A message is asked of its owner once, when its
 * window ends with the connection up. With the connection down nothing is
 * asked: the message is held, and Retry asks under the same id, so however
 * often it is retried it can only ever be delivered once. `earlier` is what
 * the same input already did to a seal or a drink; its effects are kept.
 */
function outboxControl(
  earlier: OneBreathTurn | null,
  state: OneBreathState,
  input: Exclude<OneBreathInput, { kind: 'say' }>,
  context: OneBreathContext,
): OneBreathTurn | null {
  const from = earlier?.state ?? state;
  const reply = (outcome: OneBreathOutcome, text: string, outbox: OutboxItem[], effects: OneBreathEffect[] = [], extra: Partial<OneBreathReply> = {}): OneBreathTurn => ({
    state: { ...from, outbox },
    status: outcome === 'nothing' ? 'standby' : 'responding',
    reply: { outcome, request: 'send_message', text, ...extra },
    effects: [...(earlier?.effects ?? []), ...effects],
  });
  const held = (m: OutboxItem): { item: OutboxItem; effects: OneBreathEffect[] } =>
    context.networkUp ? { item: { ...m, msLeft: 0, state: 'sent' }, effects: [sendEffect(m)] } : { item: { ...m, msLeft: 0, state: 'unknown' }, effects: [] };

  if (input.kind === 'wait') {
    if (!from.outbox.some((m) => m.state === 'pending')) return null;
    const effects: OneBreathEffect[] = [];
    const outbox: OutboxItem[] = [];
    const ended: OutboxItem[] = [];
    for (const m of from.outbox) {
      if (m.state !== 'pending' || m.msLeft - input.ms > 0) {
        outbox.push(m.state === 'pending' ? { ...m, msLeft: m.msLeft - input.ms } : m);
        continue;
      }
      // The window ended with no Undo: ask the owner, once.
      const next = held(m);
      effects.push(...next.effects);
      outbox.push(next.item);
      ended.push(next.item);
    }
    const dropped = ended.find((m) => m.state === 'unknown');
    const sent = ended.find((m) => m.state === 'sent');
    if (dropped) return reply('unavailable', ONE_BREATH_LINES.sendDropped, outbox, effects, { choices: SEND_CHOICES });
    if (sent) return reply('approved', `Sent to ${sent.to}.`, outbox, effects);
    // Still inside the window. Whatever else this moment did keeps its own reply.
    return earlier ? { ...earlier, state: { ...earlier.state, outbox } } : reply('nothing', '', outbox);
  }

  if (input.kind !== 'tap') return null;
  const last = from.outbox[from.outbox.length - 1];

  if (input.control === 'undo') {
    // One tap undoes one thing. If it already undid a drink or a seal, the outbox is left alone.
    if (earlier) return null;
    const at = from.outbox.findIndex((m) => m.state === 'pending');
    if (at >= 0) {
      return reply('undone', ONE_BREATH_LINES.sendCancelled, from.outbox.map((m, i) => (i === at ? { ...m, state: 'cancelled' as const } : m)));
    }
    // Delivered: there is no Undo, and nothing here implies the message was recalled.
    if (last?.state === 'sent') return reply('already_done', ONE_BREATH_LINES.alreadySent, from.outbox);
    return null;
  }
  if (earlier) return null;

  const at = from.outbox.findIndex((m) => m.state === 'unknown');
  if (at < 0) return null;
  const waiting = from.outbox[at]!;
  if (input.control === 'retry') {
    const next = held(waiting);
    const outbox = from.outbox.map((m, i) => (i === at ? { ...next.item, attempted: waiting.attempted } : m));
    if (next.effects.length > 0) return reply('approved', `Sent to ${waiting.to}.`, outbox, next.effects);
    return reply('unavailable', waiting.attempted ? ONE_BREATH_LINES.sendNotConfirmed : ONE_BREATH_LINES.sendDropped, outbox, [], { choices: SEND_CHOICES });
  }
  if (input.control === 'not_now') {
    // Asked of the owner and never confirmed: it stays "not confirmed", and is never called "not sent".
    if (waiting.attempted) return reply('nothing', ONE_BREATH_LINES.sendNotConfirmed, from.outbox);
    return reply('nothing', ONE_BREATH_LINES.sendCancelled, from.outbox.map((m, i) => (i === at ? { ...m, state: 'cancelled' as const } : m)));
  }
  return null;
}

const drinkLabel = (oz: number, name: string) => `${oz} oz ${name}`;

/**
 * Commits the pending drink: the one and only request to the hydration path
 * for it. Credit is the owner's to state; One Breath repeats its note.
 */
function commitDrink(state: OneBreathState, context: OneBreathContext): OneBreathTurn {
  const d = state.pendingDrink!;
  const note = context.creditNote?.(d.categoryId) ?? '';
  return {
    state: { ...state, pendingDrink: undefined },
    status: 'responding',
    reply: { outcome: 'act', request: 'log_drink', text: `Logged ${d.label}.${note ? ` ${note}` : ''}` },
    effects: [{ kind: 'log_drink', id: d.id, categoryId: d.categoryId, name: d.name, oz: d.oz }],
  };
}

/**
 * Holds a drink for its Undo window. Nothing is written here. If another drink
 * is already pending, that one is committed first so it is never lost.
 */
function holdDrink(state: OneBreathState, drink: NamedDrink, oz: number, context: OneBreathContext): OneBreathTurn {
  const flushed = state.pendingDrink ? commitDrink(state, context) : null;
  const base = flushed ? flushed.state : state;
  const id = `drink:${base.logged}:${drink.categoryId}:${oz}`;
  const label = drinkLabel(oz, drink.name);
  if (context.undoAfterLog?.(drink.categoryId, drink.name)) {
    // The member's instruction is complete: log it now. Undo takes it back.
    const note = context.creditNote?.(drink.categoryId) ?? '';
    return {
      state: { ...base, logged: base.logged + 1, scanned: undefined, askingDrink: undefined, loggedUndo: { id, label, msLeft: ONE_BREATH_DRINK_UNDO_MS } },
      status: 'responding',
      reply: { outcome: 'act', request: 'log_drink', text: `Logged ${label}.${note ? ` ${note}` : ''}`, undo: { reverses: label, ms: ONE_BREATH_DRINK_UNDO_MS } },
      effects: [...(flushed ? flushed.effects : []), { kind: 'log_drink', id, categoryId: drink.categoryId, name: drink.name, oz }],
    };
  }
  return {
    state: {
      ...base,
      logged: base.logged + 1,
      scanned: undefined,
      askingDrink: undefined,
      pendingDrink: { id, categoryId: drink.categoryId, name: drink.name, oz, label, msLeft: ONE_BREATH_DRINK_UNDO_MS },
    },
    status: 'responding',
    reply: {
      outcome: 'act',
      request: 'log_drink',
      text: `${label}. Logging in ${ONE_BREATH_DRINK_UNDO_MS / 1000} seconds.`,
      undo: { reverses: label, ms: ONE_BREATH_DRINK_UNDO_MS },
    },
    effects: flushed ? flushed.effects : [],
  };
}

const CATEGORY_CHOICES = ['Water', 'Electrolyte drink', 'Sports drink', 'Coffee', 'Energy drink', 'Type it'];

/** Scans, the buttons under them, Undo, and time passing. A scan is never drinking: only "Log it" logs. */
function drinkControl(state: OneBreathState, input: Exclude<OneBreathInput, { kind: 'say' }>, context: OneBreathContext): OneBreathTurn | null {
  const reply = (outcome: OneBreathOutcome, text: string, next: OneBreathState, extra: Partial<OneBreathReply> = {}, effects: OneBreathEffect[] = []): OneBreathTurn => ({
    state: next,
    status: outcome === 'nothing' ? 'standby' : 'responding',
    reply: { outcome, request: 'log_drink', text, ...extra },
    effects,
  });

  if (input.kind === 'wait') {
    if (!state.pendingDrink) return null;
    const msLeft = state.pendingDrink.msLeft - input.ms;
    // The window ended with no Undo: commit, once.
    if (msLeft <= 0) return commitDrink(state, context);
    return reply('nothing', '', { ...state, pendingDrink: { ...state.pendingDrink, msLeft } });
  }

  if (input.kind === 'interrupt') {
    // Undo is out of reach once the screen is gone. The member's instruction
    // stands, so the pending drink is committed now rather than lost or left waiting.
    return state.pendingDrink ? commitDrink(state, context) : null;
  }

  if (input.kind === 'scan') {
    const p = input.product;
    if (!p) {
      return reply('ask', ONE_BREATH_LINES.unknownBarcode, { ...state, scanned: { barcode: input.barcode } }, { question: ONE_BREATH_LINES.unknownBarcode, choices: CATEGORY_CHOICES });
    }
    const scanned = { barcode: input.barcode, name: p.name, categoryId: p.categoryId, oz: p.packageOz };
    const text = `${p.name}${p.packageOz ? `, ${p.packageOz} oz` : ''}. ${ONE_BREATH_LINES.logIt}`;
    return reply('ask', text, { ...state, scanned }, { question: ONE_BREATH_LINES.logIt, choices: ['Log it', 'Not now'] });
  }

  if (input.kind !== 'tap') return null;

  if (input.control === 'close' && state.scanned) return reply('nothing', ONE_BREATH_LINES.nothingLogged, { ...state, scanned: undefined });

  if (input.control === 'log') {
    const sc = state.scanned;
    // No scan waiting (a second tap lands here): nothing more to log.
    if (!sc) return reply('nothing', '', state);
    if (!sc.categoryId || !sc.name || !sc.oz) return reply('ask', ONE_BREATH_LINES.askAmount, state, { question: ONE_BREATH_LINES.askAmount });
    return holdDrink(state, { categoryId: sc.categoryId as NamedDrink['categoryId'], name: sc.name }, sc.oz, context);
  }

  if (input.control === 'undo' && state.pendingDrink) {
    // Nothing was written, so there is nothing to reverse: the pending log is dropped.
    return reply('undone', ONE_BREATH_LINES.notLogged, { ...state, pendingDrink: undefined });
  }

  return null;
}

/**
 * Seals a complete read-back: the one request to save it. A spoken or typed
 * seal opens Undo; a held seal does not.
 */
function sealTurn(state: OneBreathState, plan: PlanDraft, withUndo: boolean): OneBreathTurn {
  const id = planSealId(plan);
  return {
    state: {
      ...state,
      pendingPlan: undefined,
      asking: undefined,
      sealed: [...state.sealed, id],
      sealUndo: withUndo ? { id, plan, msLeft: ONE_BREATH_SEAL_UNDO_MS } : undefined,
    },
    status: 'responding',
    reply: {
      outcome: 'approved',
      request: 'plan_moment',
      text: `Sealed. ${plan.title} \u00b7 ${plan.day} ${plan.time}.`,
      ...(withUndo ? { undo: { reverses: `Sealed ${plan.title}`, ms: ONE_BREATH_SEAL_UNDO_MS } } : {}),
    },
    // Seal approves and saves. Quiet begins at Lock In, through the existing
    // owner, and nowhere else (founder decision, 2026-11-20).
    effects: [{ kind: 'save_moment', id, plan }],
  };
}

/** Undo of the last seal, inside its window: the plan goes back to waiting and its owner is asked to unseal it. */
function undoSealTurn(state: OneBreathState): OneBreathTurn {
  const su = state.sealUndo!;
  return {
    state: { ...state, sealUndo: undefined, pendingPlan: su.plan, asking: undefined, sealed: state.sealed.filter((id) => id !== su.id) },
    status: 'responding',
    reply: { outcome: 'undone', request: 'plan_moment', text: ONE_BREATH_LINES.sealUndone },
    effects: [{ kind: 'undo_moment', id: `undo:${su.id}:${state.words.length}:${state.sealed.length}`, of: su.id }],
  };
}

/** Undo of a drink already logged, inside its window: the hydration log is asked to take it back. */
function undoLogTurn(state: OneBreathState): OneBreathTurn {
  const lu = state.loggedUndo!;
  return {
    state: { ...state, loggedUndo: undefined },
    status: 'responding',
    reply: { outcome: 'undone', request: 'log_drink', text: ONE_BREATH_LINES.logUndone },
    effects: [{ kind: 'undo_drink', id: `undo:${lu.id}`, of: lu.id }],
  };
}

/** Controls and time for a sealed plan: the seal bar, Undo, and the Undo window running out. */
function sealControl(state: OneBreathState, input: Exclude<OneBreathInput, { kind: 'say' }>, context: OneBreathContext): OneBreathTurn | null {
  if (input.kind === 'wait' || input.kind === 'interrupt') {
    const drink = drinkControl(state, input, context);
    const after = drink?.state ?? state;
    if (!after.sealUndo && !after.loggedUndo) return drink;
    const left = (ms: number) => (input.kind === 'interrupt' ? 0 : ms - input.ms);
    const sealLeft = after.sealUndo ? left(after.sealUndo.msLeft) : 0;
    // A logged drink keeps its Undo when the screen goes away: the caller carries it to the next screen.
    const logLeft = after.loggedUndo ? (input.kind === 'interrupt' ? after.loggedUndo.msLeft : after.loggedUndo.msLeft - input.ms) : 0;
    const next: OneBreathState = {
      ...after,
      sealUndo: after.sealUndo && sealLeft > 0 ? { ...after.sealUndo, msLeft: sealLeft } : undefined,
      loggedUndo: after.loggedUndo && logLeft > 0 ? { ...after.loggedUndo, msLeft: logLeft } : undefined,
    };
    return drink ? { ...drink, state: next } : { state: next, status: 'standby', reply: { outcome: 'nothing', request: 'plan_moment', text: '' }, effects: [] };
  }
  if (input.kind !== 'tap') return null;
  // The newest thing is undone first: a pending drink before a seal.
  if (input.control === 'undo' && !state.pendingDrink && state.loggedUndo) return undoLogTurn(state);
  if (input.control === 'undo' && !state.pendingDrink && state.sealUndo) return undoSealTurn(state);
  if (input.control === 'seal') {
    const plan = state.pendingPlan;
    // The bar is only shown for a complete read-back. Anything else seals nothing.
    if (!plan || state.asking || !planComplete(plan)) {
      return { state, status: 'standby', reply: { outcome: 'nothing', request: 'plan_moment', text: '' }, effects: [] };
    }
    return sealTurn(state, plan, false);
  }
  return null;
}

/** Undo for a logged drink is no longer on offer: it failed to log, or its log cannot be taken back. */
export function undoClosed(state: OneBreathState, drinkId: string): OneBreathState {
  return state.loggedUndo?.id === drinkId ? { ...state, loggedUndo: undefined } : state;
}

/**
 * The owner refused or could not carry out an effect. The session goes back
 * to what is true: an unsaved plan is waiting again, a Lock In did not start,
 * and a seal whose undo failed still stands.
 */
export function effectFailed(state: OneBreathState, effect: OneBreathEffect): OneBreathState {
  if (effect.kind === 'save_moment') {
    return {
      ...state,
      pendingPlan: state.pendingPlan ?? effect.plan,
      sealed: state.sealed.filter((id) => id !== effect.id),
      sealUndo: state.sealUndo?.id === effect.id ? undefined : state.sealUndo,
    };
  }
  if (effect.kind === 'lock_in') return { ...state, lockedIn: false };
  if (effect.kind === 'log_drink') return undoClosed(state, effect.id);
  // The owner did not confirm the send: it is not "sent", and it is not "not sent" either. Retry asks again under the same id.
  if (effect.kind === 'send_message') {
    return { ...state, outbox: state.outbox.map((m) => (m.id === effect.id ? { ...m, state: 'unknown' as const, attempted: true } : m)) };
  }
  if (effect.kind === 'share_plan') return { ...state, shared: (state.shared ?? []).filter((id) => id !== effect.id) };
  if (effect.kind === 'undo_moment') {
    const waiting = state.pendingPlan && planSealId(state.pendingPlan) === effect.of;
    return { ...state, pendingPlan: waiting ? undefined : state.pendingPlan, sealed: state.sealed.includes(effect.of) ? state.sealed : [...state.sealed, effect.of] };
  }
  return state;
}

const notBuilt = (state: OneBreathState, request: OneBreathRequest = 'none'): OneBreathTurn => ({
  state,
  status: 'standby',
  reply: { outcome: 'not_built', request, text: '' },
  effects: [],
});

/**
 * One turn.
 *
 * Built so far: unavailable, nothing to do, the honest limit, alcohol outside
 * Social, Lock In inside or outside its window, and planning a Moment (one
 * question at a time, read-back, a spoken or typed change, "seal it" once).
 * A plan is saved only by an explicit "seal it" on a complete read-back.
 * Read-only requests are answered from what the caller supplies: HydroState
 * and upcoming Moments are repeated with their source, never computed here,
 * and a screen is opened by key. A drink the member names with a clear amount,
 * or confirms with "Log it" after a scan, is held for six seconds and then
 * committed once; Undo, spoken or tapped, drops it before anything is written; the category comes from
 * the app's drink catalog and the words about credit from the hydration
 * rules, never from here.
 * Social only (the interpreter names them nowhere else): a message is read
 * back, approved with "send it", held five seconds where Undo cancels it, and
 * then asked of its owner once; a share is read back and approved with "share
 * it", and carries the plan only. No screen runs Social One Breath and no
 * owner is connected for either: the conversation controller refuses them, so
 * nothing is sent.
 * "When should I leave?" about a complete plan still waiting for its seal is
 * answered with that plan's time and the plain statement that no travel time
 * is known; no time to leave is ever worked out.
 * Every other request (other "prepare" questions, "Made it back", invites,
 * removing or blocking someone, Replay) is answered 'not_built' with no
 * effects: nothing is sent, revoked or claimed, whatever is said or tapped.
 */
export function oneBreathTurn(
  state: OneBreathState,
  input: OneBreathInput,
  context: OneBreathContext,
  interpret: Interpreter = interpretByRules,
): OneBreathTurn {
  if (input.kind !== 'say') {
    // A send still in its window is cancelled before a seal or a logged drink is undone: once it leaves it cannot come back.
    const sendFirst = input.kind === 'tap' && input.control === 'undo' && !state.pendingDrink && state.outbox.some((m) => m.state === 'pending');
    const earlier = sendFirst ? null : (sealControl(state, input, context) ?? drinkControl(state, input, context));
    return outboxControl(earlier, state, input, context) ?? earlier ?? notBuilt(state);
  }

  // "Undo" while a send is still in its window cancels it. Nothing has left the phone.
  if (!state.pendingDrink && state.outbox.some((m) => m.state === 'pending') && classifyUtterance(input.words).kind === 'undo') {
    const turn = outboxControl(null, state, { kind: 'tap', control: 'undo' }, context)!;
    return { ...turn, state: { ...turn.state, words: [...state.words, input.words] } };
  }

  if (state.pendingDrink) {
    if (classifyUtterance(input.words).kind === 'undo') {
      return { state: { ...state, pendingDrink: undefined, pendingSend: undefined, words: [...state.words, input.words] }, status: 'responding', reply: { outcome: 'undone', request: 'log_drink', text: ONE_BREATH_LINES.notLogged }, effects: [] };
    }
    // The member moved on without undoing: commit the pending drink, then answer.
    const committed = commitDrink(state, context);
    const turn = oneBreathTurn(committed.state, input, context, interpret);
    return { ...turn, effects: [...committed.effects, ...turn.effects] };
  }

  if (state.loggedUndo && classifyUtterance(input.words).kind === 'undo') {
    return undoLogTurn({ ...state, pendingSend: undefined, words: [...state.words, input.words] });
  }

  if (state.sealUndo && classifyUtterance(input.words).kind === 'undo') {
    return undoSealTurn({ ...state, pendingSend: undefined, words: [...state.words, input.words] });
  }

  // A read-back of a message or a share is approved by the very next words or not at all.
  const preview = state.pendingSend;
  const kept: OneBreathState = { ...state, pendingSend: undefined, words: [...state.words, input.words] };
  const answer = (
    outcome: OneBreathOutcome,
    request: OneBreathRequest,
    text: string,
    next: OneBreathState = kept,
    effects: OneBreathEffect[] = [],
  ): OneBreathTurn => ({ state: next, status: outcome === 'nothing' ? 'standby' : 'responding', reply: { outcome, request, text }, effects });

  // The member's words are kept before anything can fail.
  if (!context.interpreterReachable) return answer('unavailable', 'none', ONE_BREATH_LINES.unavailable);

  const now = new Date(context.nowIso);
  const readBack = (plan: PlanDraft, outcome: OneBreathOutcome = 'read_back', lead = ''): OneBreathTurn =>
    answer(
      outcome,
      'plan_moment',
      planReadBack(plan, lead),
      { ...kept, pendingPlan: plan, asking: undefined },
    );
  const ask = (plan: PlanDraft, asking: PlanQuestion): OneBreathTurn => {
    const question = asking.question ?? (asking.need === 'time' ? ONE_BREATH_LINES.askTime : ONE_BREATH_LINES.askDay);
    const turn = answer('ask', 'plan_moment', question, { ...kept, pendingPlan: plan, asking });
    return { ...turn, reply: { ...turn.reply, question, choices: asking.options?.map((o) => o.label) } };
  };

  const said = classifyUtterance(input.words);
  const pending = kept.pendingPlan;

  // Social: "send it" and "share it". Only a read-back that was just shown can be approved.
  if (context.social && said.kind === 'confirm' && said.intent !== 'seal') {
    if (said.intent === 'send') {
      if (preview?.kind === 'send') {
        const item: OutboxItem = { id: `send:${kept.outbox.length}:${preview.to.toLowerCase()}`, to: preview.to, text: preview.text, msLeft: ONE_BREATH_SEND_DELAY_MS, state: 'pending' };
        const turn = answer(
          'approved',
          'send_message',
          `Sending to ${preview.to} in ${ONE_BREATH_SEND_DELAY_MS / 1000} seconds. Nothing has left your phone yet.`,
          { ...kept, outbox: [...kept.outbox, item] },
        );
        return { ...turn, reply: { ...turn.reply, undo: { reverses: `Message to ${preview.to}`, ms: ONE_BREATH_SEND_DELAY_MS } } };
      }
      const last = kept.outbox[kept.outbox.length - 1];
      if (last?.state === 'pending') return answer('already_done', 'send_message', ONE_BREATH_LINES.alreadySending);
      if (last?.state === 'sent') return answer('already_done', 'send_message', ONE_BREATH_LINES.alreadySent);
      return answer('nothing', 'send_message', ONE_BREATH_LINES.nothingToSend);
    }
    if (preview?.kind === 'share') {
      const id = `share:${(kept.shared ?? []).length}:${preview.to.toLowerCase()}`;
      return answer('approved', 'share_plan', `Shared the plan with ${preview.to}.`, { ...kept, shared: [...(kept.shared ?? []), id] }, [
        { kind: 'share_plan', id, to: preview.to, fields: [...SHARED_PLAN_FIELDS] },
      ]);
    }
    return (kept.shared ?? []).length > 0
      ? answer('already_done', 'share_plan', ONE_BREATH_LINES.alreadyShared)
      : answer('nothing', 'share_plan', ONE_BREATH_LINES.nothingToShare);
  }
  // "No", "don't", "wait" after a read-back: nothing is sent or shared.
  if (preview && said.kind === 'negation') {
    return preview.kind === 'send'
      ? answer('nothing', 'send_message', ONE_BREATH_LINES.sendCancelled)
      : answer('nothing', 'share_plan', ONE_BREATH_LINES.shareCancelled);
  }

  // 1. An answer to the one open question.
  if (pending && kept.asking) {
    const next = answerPlanQuestion(pending, kept.asking, input.words, now);
    if (next) return next.asking ? ask(next.plan, next.asking) : readBack(next.plan);
  }

  // 2. A reply to a complete read-back: seal, change, or no.
  if (pending && planComplete(pending)) {
    if (said.kind === 'confirm' && said.intent === 'seal') {
      return sealTurn(kept, pending, true);
    }
    if (said.kind === 'change') {
      const changed = changePlan(pending, input.words, now);
      return changed ? readBack(changed) : answer('ask', 'plan_moment', ONE_BREATH_LINES.askChange);
    }
    if (said.kind === 'negation') return answer('nothing', 'plan_moment', ONE_BREATH_LINES.stillWaiting);
  }

  // A plan still missing its day or time cannot be sealed: the open question is asked again.
  if (pending && kept.asking && said.kind === 'confirm' && said.intent === 'seal') return ask(pending, kept.asking);

  // 3. "Seal it" with nothing waiting never saves anything.
  if (said.kind === 'confirm' && said.intent === 'seal') {
    return kept.sealed.length > 0
      ? answer('already_done', 'plan_moment', ONE_BREATH_LINES.alreadySealed)
      : answer('nothing', 'plan_moment', ONE_BREATH_LINES.noPlan);
  }

  // 4. An answer to "How much?" for a drink already named.
  if (kept.askingDrink) {
    const oz = ouncesSaid(input.words);
    if (oz !== null) return holdDrink({ ...kept, askingDrink: undefined }, kept.askingDrink, oz, context);
  }

  const heard = interpret(input.words, { social: context.social, momentInWindow: context.momentInWindow });

  if (heard.outcome === 'nothing') return answer('nothing', 'none', '');
  if (heard.request === 'none') return answer('limit', 'none', ONE_BREATH_LINES.limit);
  if (heard.outcome === 'not_counted') {
    return answer(
      'not_counted',
      'log_drink',
      context.socialAvailable === false ? ONE_BREATH_LINES.alcoholNotCountedNoSocial : ONE_BREATH_LINES.alcoholNotCounted,
    );
  }

  if (heard.request === 'lock_in') {
    // The window is checked here, from context, never taken from the interpreter's word for it.
    if (!context.momentInWindow) return answer('not_active', 'lock_in', ONE_BREATH_LINES.lockInNotActive);
    if (kept.lockedIn) return answer('already_done', 'lock_in', ONE_BREATH_LINES.lockInAlready);
    // Lock In is where Quiet begins: the owner of this effect is the existing
    // Lock In, which already cancels ordinary reminders.
    return {
      ...answer('act', 'lock_in', ONE_BREATH_LINES.lockInStarted, { ...kept, lockedIn: true }, [
        { kind: 'lock_in', id: `lock-in:${context.currentMomentId ?? 'current'}` },
      ]),
      status: 'quiet',
    };
  }

  if (heard.request === 'plan_moment') {
    // One open plan at a time: the open one is finished or cancelled first.
    if (context.openPlanTitle && !kept.pendingPlan) return answer('limit', 'plan_moment', planStillOpenLine(context.openPlanTitle));
    const safety = heard.outcome === 'safety';
    // A correction belongs to the plan still being made: it never starts a second one.
    if (pending && kept.asking && said.kind === 'change') {
      const corrected = correctOpenPlan(pending, kept.asking, input.words, now);
      if (!safety) return ask(corrected.plan, corrected.asking);
      // Timing only: the health detail stays out of the plan, and the clinician line is said.
      const turn = ask({ ...corrected.plan, heard: pending.heard }, corrected.asking);
      return { ...turn, reply: { ...turn.reply, text: `${ONE_BREATH_LINES.safety} ${turn.reply.text}` } };
    }
    const started = planFromWords(input.words, now, { social: context.social, timingOnly: safety });
    if (started.asking) return ask(started.plan, started.asking);
    return safety ? readBack(started.plan, 'safety', `${ONE_BREATH_LINES.safety} `) : readBack(started.plan);
  }

  if (heard.request === 'log_drink') {
    const drink = drinkNamed(input.words);
    const oz = ouncesSaid(input.words);
    // A clear drink and amount is the member's instruction. Anything less is one question.
    if (drink && oz !== null && heard.outcome === 'act') return holdDrink(kept, drink, oz, context);
    const question = drink ? ONE_BREATH_LINES.askAmount : ONE_BREATH_LINES.askDrink;
    const turn = answer('ask', 'log_drink', question, { ...kept, askingDrink: drink ?? undefined });
    return { ...turn, reply: { ...turn.reply, question } };
  }

  // Read-only requests: no approval, and nothing is changed.
  if (heard.request === 'status') {
    const hs = context.hydroState;
    if (!hs) return answer('act', 'status', context.hydroStateCollecting ? ONE_BREATH_LINES.statusCollecting : ONE_BREATH_LINES.statusUnavailable);
    const line = `HydroState ${hs.value}, ${hs.word}.`;
    const turn = answer(
      'act',
      'status',
      `${line}${hs.estimated ? ' That\u2019s an estimate.' : ''} From ${hs.source}${hs.asOf ? `, ${hs.asOf}` : ''}.`,
    );
    return { ...turn, reply: { ...turn.reply, claims: [{ text: line, source: hs.source, estimate: hs.estimated }] } };
  }

  if (heard.request === 'upcoming') {
    const list = context.upcoming;
    if (!list) return answer('act', 'upcoming', ONE_BREATH_LINES.upcomingUnavailable);
    if (list.length === 0) return answer('act', 'upcoming', ONE_BREATH_LINES.upcomingNone);
    const lines = list.map((m) => `${m.title} \u00b7 ${m.day} ${m.time}`);
    const turn = answer('act', 'upcoming', `${lines.join('. ')}.`);
    return { ...turn, reply: { ...turn.reply, claims: lines.map((text) => ({ text, source: 'Moments' })) } };
  }

  if (heard.request === 'open_screen') {
    const screen = heard.outcome === 'act' ? screenNamed(input.words) : null;
    if (!screen) {
      const turn = answer('ask', 'open_screen', ONE_BREATH_LINES.askScreen);
      return { ...turn, reply: { ...turn.reply, question: ONE_BREATH_LINES.askScreen } };
    }
    return answer('act', 'open_screen', '', kept, [{ kind: 'open_screen', id: `open:${screen}`, screen }]);
  }

  // "When should I leave?" about the plan being made (CB2). The plan's own time
  // is repeated with its source. No travel time is known to any service, so no
  // time to leave is worked out: the answer says so. Nothing is saved or changed.
  if (heard.request === 'prepare' && pending && !kept.asking && planComplete(pending) && LEAVE_ASKED.test(input.words)) {
    const turn = answer('act', 'prepare', `${pending.title} is ${pending.day} at ${pending.time}. ${ONE_BREATH_LINES.travelTimeUnknown}`);
    return {
      ...turn,
      reply: { ...turn.reply, claims: [{ text: `${pending.title} \u00b7 ${pending.day} ${pending.time}`, source: PLAN_NOT_SEALED_SOURCE }], unknown: [TRAVEL_TIME] },
    };
  }

  // Social. The interpreter names these only inside Social; nothing below runs anywhere else.
  if (context.social && heard.request === 'send_message') {
    const message = heard.outcome === 'read_back' ? messageSaid(input.words) : null;
    if (!message) {
      const turn = answer('ask', 'send_message', ONE_BREATH_LINES.askSend);
      return { ...turn, reply: { ...turn.reply, question: ONE_BREATH_LINES.askSend } };
    }
    // A read-back only. Nothing is held or sent until "send it".
    return answer('read_back', 'send_message', sendReadBack(message.to, message.text), { ...kept, pendingSend: { kind: 'send', ...message } });
  }

  if (context.social && heard.request === 'share_plan') {
    const to = shareWith(input.words);
    if (!to) {
      const turn = answer('ask', 'share_plan', ONE_BREATH_LINES.askShare);
      return { ...turn, reply: { ...turn.reply, question: ONE_BREATH_LINES.askShare } };
    }
    return answer('read_back', 'share_plan', shareReadBack(to), { ...kept, pendingSend: { kind: 'share', to, text: '' } });
  }

  return notBuilt(kept, heard.request);
}
