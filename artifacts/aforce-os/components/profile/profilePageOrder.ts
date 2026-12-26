/**
 * The order of every Profile block, by name (Founder demo v7.1, slice S3,
 * docs/visual-parity/v7-1).
 *
 * Since 2026-12-13 the page shows one of three sections at a time
 * (Performance, Devices, Account; see profileTabs.ts). Each section draws its
 * blocks in the order below, so this list is still the one place that order
 * is decided.
 *
 * The demo's sections, in its order, with the app's real blocks in them
 * (decisions, Brandon 2026-11-29: D3 hide rows with nothing behind them;
 * fold every existing control into the nearest section):
 *   Membership        subscriptionBlock, inviteCard
 *   Coach voice       notificationsBlock (voice coach, voice, intensity, scope, notifications)
 *   Hydration         gentleEntry (only with its flag)
 *   Performance       performanceProfileBlock, protocolToolsCard, identityBlock (body details)
 *   Privacy           privacyCard (v7.1 rows), privacyBlock (analytics consent, memory)
 *   Devices           connectedDataBlock, hardwareCard
 *   Workspaces        phaseEntryRow: one row to /workspaces (only when a workspace is available, S4)
 *   Internal testing  skinIAEntry (cohort-gated)
 *   Account           settingsBlock (language, coach mode, units, sign out),
 *                     downloadDataRow (only when the server offers the export),
 *                     deleteAccountRow (only when the server offers deletion), legalBlock
 *   Developer         developer0–2 (internal builds only)
 * Not drawn, nothing real behind them: Add photo, Your worlds, Photo
 * preference, Conditions, Captions, AutoPilot, Heat context, Planning
 * switches, skin history, Reduced motion.
 */
export const PROFILE_PAGE_ORDER = [
  'subscriptionBlock',
  'inviteCard',
  'notificationsBlock',
  'hydrationHeader',
  'gentleEntry',
  'performanceProfileBlock',
  'protocolToolsCard',
  'identityBlock',
  'privacyCard',
  'privacyBlock',
  'devicesHeader',
  'connectedDataBlock',
  'hardwareCard',
  'devicesFooter',
  'workspacesHeader',
  'phaseEntryRow',
  'skinIAEntry',
  'settingsBlock',
  'downloadDataRow',
  'deleteAccountRow',
  'legalBlock',
  'developer0',
  'developer1',
  'developer2',
] as const;
