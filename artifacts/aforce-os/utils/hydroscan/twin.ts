/**
 * The HydroScan twin — the numbers behind the turning cloud of points drawn
 * over the drink while the camera reads it (pure).
 *
 * The twin traces the box the reader found around the drink. It is a plain
 * upright cylinder: the reader does not know the container's shape, so none
 * is claimed. It shows no liquid and no level, because the camera does not
 * measure either (founder direction 2026-11-23: Level is always a dash).
 */
export const TWIN = {
  /** Seconds for the scan plane to rise from the bottom to the top. */
  build: 0.7,
  /** Seconds the lock pulse lasts. */
  flash: 0.7,
  meridians: 28,
  /** Every fourth meridian is drawn as a line. */
  wireEvery: 4,
  minRows: 18,
  maxRows: 32,
  /** Radians a second. */
  spin: 0.55,
} as const;

/** How many rings of points for a box this tall, in points. */
export function twinRows(height: number): number {
  'worklet';
  const n = Math.floor(height / 8);
  return n < TWIN.minRows ? TWIN.minRows : n > TWIN.maxRows ? TWIN.maxRows : n;
}

/** The cylinder's width at height `t` (0 top, 1 bottom), as a share of the box: slightly drawn in at each end. */
export function twinProfile(t: number): number {
  'worklet';
  return t < 0.03 ? 0.84 : t > 0.97 ? 0.9 : 1;
}

/** How much of the twin is built (0–1) at `t` seconds; whole at once under Reduce Motion. */
export function twinBuildAt(t: number, reduced: boolean): number {
  'worklet';
  if (reduced) return 1;
  const p = t / TWIN.build;
  return p < 0 ? 0 : p > 1 ? 1 : p;
}

/** The lock pulse (1 at the moment of lock, fading to 0); none before lock or under Reduce Motion. */
export function twinFlashAt(t: number, lockedAt: number, reduced: boolean): number {
  'worklet';
  if (reduced || lockedAt < 0 || t < lockedAt) return 0;
  const p = 1 - (t - lockedAt) / TWIN.flash;
  return p < 0 ? 0 : p;
}
