/**
 * Workspaces hub (Founder demo v7.1, slice S4, docs/visual-parity/v7-1).
 *
 * The app has no licence system yet. A workspace is "available" exactly when
 * the flag its own screen already checks is on:
 *   Clutch    clutch_access_enabled          → /clutch
 *   Guardian  guardian_intelligence_enabled  → /guardian
 *   Cruise    cruise_mode_enabled            → /cruise
 * All three are off on a public build, so a public member sees no Workspaces
 * row and no page (Brandon, 2026-11-29: "Nothing").
 *
 * Each card's line is the line on the screen it opens (Brandon, 2026-11-29),
 * never the demo's, which describes features the app does not have.
 * The consoles behind these routes are frozen; this file only points at them.
 */
import type { FeatureFlags } from '@/types';

export type WorkspaceKey = 'clutch' | 'guardian' | 'cruise';

export interface Workspace {
  key: WorkspaceKey;
  title: string;
  line: string;
  route: '/clutch' | '/guardian' | '/cruise';
  action: string;
}

const ALL: ReadonlyArray<Workspace & { flag: keyof FeatureFlags }> = [
  {
    key: 'clutch',
    flag: 'clutch_access_enabled',
    title: 'Clutch',
    line: 'Real-time hydration status for every player on your roster.',
    route: '/clutch',
    action: 'Open Clutch',
  },
  {
    key: 'guardian',
    flag: 'guardian_intelligence_enabled',
    title: 'Guardian',
    line: 'AForce watches exposure, heat and hydration context in the background.',
    route: '/guardian',
    action: 'Open Guardian',
  },
  {
    key: 'cruise',
    flag: 'cruise_mode_enabled',
    title: 'Cruise Mode',
    line: 'Passive exposure monitoring for pool, beach, resort and cruise days.',
    route: '/cruise',
    action: 'Open Cruise Mode',
  },
];

/** The workspaces this build actually opens, in the demo's order. */
export function availableWorkspaces(flags: Partial<Record<keyof FeatureFlags, unknown>>): Workspace[] {
  return ALL.filter((w) => flags[w.flag] === true).map(({ flag: _flag, ...w }) => w);
}

export const anyWorkspaceAvailable = (flags: Partial<Record<keyof FeatureFlags, unknown>>) =>
  availableWorkspaces(flags).length > 0;

export const WORKSPACES_EYEBROW = 'AForce OS · Licensed workspaces';
export const WORKSPACES_TITLE = 'Workspaces.';
/** The demo's line without "entered only with a license": no licence check exists yet. */
export const WORKSPACES_LINE = 'For teams, venues and ships. Separate from the personal app.';
