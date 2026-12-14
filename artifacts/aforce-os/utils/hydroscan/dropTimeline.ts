/**
 * The Drop — the timing of HydroScan's logged animation, as plain numbers.
 *
 * Pure: no drawing, no clock. The drawing reads these so the picture and the
 * tests agree on when each thing happens. Times are seconds from the start.
 *
 *   0.00–0.30  the drink gathers as a cloud of points
 *   0.42–0.78  the cloud closes into one drop
 *   0.78–1.15  the drop falls into the core
 *   1.15       impact: ripple, splash, one haptic
 *   1.15–2.15  the level rises from the score before to the score after
 *
 * The level is the member's real HydroState, before and after this log. The
 * animation invents no number and plays only once a log has been saved.
 */
export const DROP = {
  gatherEnd: 0.3,
  closeStart: 0.42,
  closeEnd: 0.78,
  impact: 1.15,
  riseEnd: 2.15,
  /** How long the core takes to fill to the score before. */
  settle: 0.9,
  /** When the whole animation is over and the overlay may leave by itself. */
  end: 3.6,
} as const;

const clamp01 = (n: number): number => {
  'worklet';
  return n < 0 ? 0 : n > 1 ? 1 : n;
};
const outCubic = (t: number): number => {
  'worklet';
  return 1 - Math.pow(1 - t, 3);
};

/** A score (0–100, anything else clamped) as a fill level, 0–1. */
export function dropLevelOf(score: number): number {
  'worklet';
  return Number.isFinite(score) ? clamp01(score / 100) : 0;
}

/**
 * The liquid level (0–1) at time `t`. With `reduced`, it is the final level
 * at once: no fill, no rise.
 */
export function dropLevelAt(t: number, before: number, after: number, reduced: boolean): number {
  'worklet';
  const a = dropLevelOf(before);
  const b = dropLevelOf(after);
  if (reduced) return b;
  if (t < DROP.impact) return a * outCubic(clamp01(t / DROP.settle));
  return a + (b - a) * outCubic(clamp01((t - DROP.impact) / (DROP.riseEnd - DROP.impact)));
}

/** The number shown in the core at time `t`: the score before until impact, then counting to the score after. */
export function dropScoreAt(t: number, before: number, after: number, reduced: boolean): number {
  'worklet';
  if (reduced) return Math.round(after);
  if (t < DROP.impact) return Math.round(before);
  return Math.round(before + (after - before) * outCubic(clamp01((t - DROP.impact) / (DROP.riseEnd - DROP.impact))));
}

/** How far the cloud has closed into the drop (0 open, 1 one drop). */
export function dropCloseAt(t: number): number {
  'worklet';
  const p = clamp01((t - DROP.closeStart) / (DROP.closeEnd - DROP.closeStart));
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

/** How far the drop has fallen (0 at rest, 1 at the surface), accelerating. */
export function dropFallAt(t: number): number {
  'worklet';
  const p = clamp01((t - DROP.closeEnd) / (DROP.impact - DROP.closeEnd));
  return p * p;
}
