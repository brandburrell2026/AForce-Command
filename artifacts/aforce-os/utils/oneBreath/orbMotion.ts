/**
 * The One Breath orb: what it shows in each state, as numbers (pure).
 *
 * Geometry and timing are the approved prototype's, on its 660-unit canvas
 * (docs/design/apex/SIGNATURE_EXPERIENCES.md, "The orb" and "States"). The
 * drawing itself is `components/oneBreath/orbPaint.ts`; this file only decides
 * sizes, levels and colours, so every rule here can be tested without a screen.
 *
 * Truthfulness rules built into the look:
 * - Listening moves with the real microphone level and nothing else. With no
 *   level, the orb is still.
 * - Operating is shown only while the caller says real work is in progress.
 * - With Reduce Motion nothing moves: the state is read from the status word.
 *
 * Every function is a worklet so the drawing can run on the UI thread.
 */

export type OrbState = 'standby' | 'listening' | 'operating' | 'awaiting_seal' | 'sealed' | 'quiet';

/** The prototype's canvas, in its own units. Displayed at any size by scaling. */
export const ORB_CANVAS = 660;
export const ORB_TICKS = 120;
export const ORB_TICK_INNER = 250;
export const ORB_TICK_OUTER = 266;
/** Every tenth tick is major: it starts this much nearer the centre. */
export const ORB_TICK_MAJOR_INSET = 8;
/** A lit tick reaches this much further out at full strength. */
export const ORB_TICK_LIFT = 10;
export const ORB_RADIUS = 170;
/** The seal ring and the working arc sit between the body and the bezel. */
export const ORB_SEAL_RING_OFFSET = 30;
export const ORB_WORKING_ARC_OFFSET = 34;
export const ORB_WORKING_ARC_LENGTH = 0.9;
/** Above this a voice-lit tick turns the orb's colour. */
export const ORB_TICK_HOT = 0.6;
/** How long the seal ring takes to close, once. */
export const ORB_SEAL_RING_MS = 600;

export interface OrbInputs {
  listening: boolean;
  /** A real save is in progress. */
  operating: boolean;
  awaitingSeal: boolean;
  sealed: boolean;
  quiet: boolean;
}

/** One state at a time. What the member is doing right now wins over what the Moment is doing. */
export function orbStateFrom(i: OrbInputs): OrbState {
  if (i.listening) return 'listening';
  if (i.operating) return 'operating';
  if (i.awaitingSeal) return 'awaiting_seal';
  if (i.quiet) return 'quiet';
  if (i.sealed) return 'sealed';
  return 'standby';
}

/** The word shown beside the orb in each state. The word comes from the state, so the two cannot disagree. */
export const ORB_STATUS_WORD: Readonly<Record<OrbState, string>> = {
  standby: 'Standby',
  listening: 'Listening',
  operating: 'Operating',
  awaiting_seal: 'Awaiting seal',
  sealed: 'Sealed',
  quiet: 'Quiet',
};

/** The state a status word names, or undefined for a word the orb does not know. */
export function orbStateFromStatus(word: string): OrbState | undefined {
  return (Object.keys(ORB_STATUS_WORD) as OrbState[]).find((state) => ORB_STATUS_WORD[state] === word);
}

/**
 * Whether the seal ring should close now. It closes once, when a plan that was
 * waiting to be sealed becomes sealed. Coming back to Sealed after listening or
 * a save, or opening the screen on a plan sealed earlier, shows the ring
 * already closed: nothing was sealed just then.
 *
 * `armed` is true from the moment a plan is waiting to be sealed until the
 * ring has closed for it.
 */
export function orbSealStep(armed: boolean, state: OrbState): { armed: boolean; ring: 'close' | 'closed' | 'none' } {
  if (state === 'awaiting_seal') return { armed: true, ring: 'none' };
  if (state === 'sealed') return { armed: false, ring: armed ? 'close' : 'closed' };
  if (state === 'quiet') return { armed: false, ring: 'none' };
  return { armed, ring: 'none' };
}

function clamp01(v: number): number {
  'worklet';
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * The level the orb is heading for, 0 to 1. `mic` is the real microphone level
 * (0 to 1) and is used only while listening.
 */
export function orbTargetLevel(state: OrbState, t: number, mic: number): number {
  'worklet';
  if (state === 'listening') return clamp01(mic);
  if (state === 'operating') return 0.15;
  if (state === 'awaiting_seal') return 0.12 + 0.08 * Math.sin(t * 3);
  return 0;
}

/** Ease the shown level toward its target. `dt` is seconds since the last frame. */
export function orbEaseLevel(shown: number, target: number, dt: number): number {
  'worklet';
  // The prototype moves 22% of the way each frame at 60 frames a second.
  const k = 1 - Math.pow(1 - 0.22, Math.max(0, dt) * 60);
  return shown + (target - shown) * k;
}

/** The slow breath, as a fraction of the radius. */
export function orbBreath(state: OrbState, t: number): number {
  'worklet';
  if (state === 'standby' || state === 'sealed') return Math.sin(t * 1.1) * 0.018;
  if (state === 'quiet') return Math.sin(t * 0.6) * 0.01;
  return 0;
}

/** The body's radius: breath, plus up to 7% with the level; 94% in Quiet. */
export function orbBodyRadius(state: OrbState, t: number, level: number): number {
  'worklet';
  return ORB_RADIUS * (1 + orbBreath(state, t) + level * 0.07) * (state === 'quiet' ? 0.94 : 1);
}

/** The living edge: three harmonics (3, 5 and 7), so it is never a perfect circle. */
export function orbEdgeRadius(body: number, angle: number, t: number, level: number): number {
  'worklet';
  const n = Math.sin(angle * 3 + t * 1.3) * 0.5 + Math.sin(angle * 5 - t * 1.9) * 0.3 + Math.sin(angle * 7 + t * 2.6) * 0.2;
  return body * (1 + n * (0.012 + level * 0.06));
}

export function orbOpacity(state: OrbState): number {
  'worklet';
  return state === 'quiet' ? 0.55 : 1;
}

/** The angle of tick `i`, starting at the top. */
export function orbTickAngle(i: number): number {
  'worklet';
  return (i / ORB_TICKS) * Math.PI * 2 - Math.PI / 2;
}

/**
 * How lit tick `i` is, 0 to 1. Listening: a moving 3/5 wave scaled by the
 * level. Operating: one bright arc sweeping at 1.6 turns a second. Still in
 * every other state.
 */
export function orbTickLevel(state: OrbState, i: number, t: number, level: number): number {
  'worklet';
  const a = orbTickAngle(i);
  if (state === 'listening') {
    const f = 0.5 + 0.5 * Math.sin(a * 3 + t * 4) * Math.sin(a * 5 - t * 3);
    return clamp01(level * 1.6 * f + level * 0.4);
  }
  if (state === 'operating') {
    const head = ((t * 1.6) % 1) * Math.PI * 2 - Math.PI / 2;
    const d = Math.abs(((a - head + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    return Math.max(0, 1 - d / 0.7);
  }
  return 0;
}

export type OrbTickTone = 'rest' | 'lit' | 'hot';

/** Rest: bone at 14% (38% for a major tick). Lit: bone, brighter. Hot: the orb's colour, only with the voice. */
export function orbTickTone(state: OrbState, on: number): OrbTickTone {
  'worklet';
  if (on > ORB_TICK_HOT && state !== 'operating') return 'hot';
  return on > 0.05 ? 'lit' : 'rest';
}

export function orbTickAlpha(tone: OrbTickTone, on: number, major: boolean): number {
  'worklet';
  if (tone === 'hot') return 0.6 + 0.4 * on;
  if (tone === 'lit') return 0.25 + 0.75 * on;
  return major ? 0.38 : 0.14;
}

/** What one frame draws. With Reduce Motion: no time, no level, and the seal ring already closed. */
export interface OrbFrame {
  state: OrbState;
  /** Seconds. */
  t: number;
  /** 0 to 1, already eased. */
  level: number;
  /** 0 to 1: how far the seal ring has closed. */
  seal: number;
  /** Reduce Motion: nothing sweeps, ripples or breathes. */
  still: boolean;
}

export function orbFrame(state: OrbState, t: number, level: number, seal: number, reduceMotion: boolean): OrbFrame {
  'worklet';
  if (reduceMotion) return { state, t: 0, level: 0, seal: state === 'sealed' ? 1 : 0, still: true };
  return { state, t, level: clamp01(level), seal: state === 'sealed' ? clamp01(seal) : 0, still: false };
}

/**
 * The microphone level as 0 to 1. The speech recogniser reports about -2
 * (silence) to 10 (loud); anything at or below 0 is treated as silence.
 */
export function micLevelFromVolume(value: number): number {
  'worklet';
  if (!Number.isFinite(value)) return 0;
  return clamp01(value / 10);
}
