/**
 * Profile's three sections, as in the approved prototype: Performance,
 * Devices and Account (Brandon, 2026-12-13; this replaces the one long page
 * of 2026-11-29).
 *
 * Display only. Every block is still built once and placed once by
 * PROFILE_PAGE_ORDER; a section shows the blocks that belong to it, in that
 * same order. There is no Developer section: the developer blocks sit at the
 * end of Account and are built only where developer controls are available.
 */
import { PROFILE_PAGE_ORDER } from './profilePageOrder';

export type ProfileSection = 'performance' | 'devices' | 'account';
type ProfileBlock = (typeof PROFILE_PAGE_ORDER)[number];

export const PROFILE_SECTIONS: ReadonlyArray<{ key: ProfileSection; label: string }> = [
  { key: 'performance', label: 'Performance' },
  { key: 'devices', label: 'Devices' },
  { key: 'account', label: 'Account' },
];

const PERFORMANCE_BLOCKS: ReadonlySet<ProfileBlock> = new Set([
  'hydrationHeader',
  'gentleEntry',
  'performanceProfileBlock',
  'protocolToolsCard',
  'identityBlock',
]);

const DEVICES_BLOCKS: ReadonlySet<ProfileBlock> = new Set([
  'devicesHeader',
  'connectedDataBlock',
  'hardwareCard',
  'devicesFooter',
]);

/** The section a block shows in. Anything not named above is Account. */
export function profileSectionOf(block: ProfileBlock): ProfileSection {
  if (PERFORMANCE_BLOCKS.has(block)) return 'performance';
  if (DEVICES_BLOCKS.has(block)) return 'devices';
  return 'account';
}

/** The blocks one section shows, in page order. */
export function profileBlocksIn(section: ProfileSection): ProfileBlock[] {
  return PROFILE_PAGE_ORDER.filter((name) => profileSectionOf(name) === section);
}

/**
 * How AFORCE treats device data: three rules under the device list. Each one
 * was checked against the code on 2026-12-13 and says only what the app does
 * today. Two lines from the prototype were not used because they are not true
 * yet: "AFORCE uses one [source] and shows which" (record-level source choice
 * is off; the score takes the freshest value per measure) and "device data
 * can shape a plan line" (no Moment plan reads device data).
 */
export const DEVICE_DATA_RULES_TITLE = 'HOW AFORCE TREATS DEVICE DATA';
export const DEVICE_DATA_RULES: readonly string[] = [
  'A workout or a reminder is never counted as water you drank. Only water you log or confirm counts.',
  'If two sources report your sleep or a workout, the amounts are never added together.',
  'Device data can change your HydroState. It never changes your lessons, your Circle sharing or your daily target.',
];
