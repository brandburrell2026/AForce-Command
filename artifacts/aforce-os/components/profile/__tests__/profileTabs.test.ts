/**
 * Profile's three sections (Brandon, 2026-12-13): Performance, Devices and
 * Account. Display only: every block still appears exactly once, and the rows
 * the approved design leaves out are held to internal builds.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROFILE_PAGE_ORDER } from '../profilePageOrder';
import { DEVICE_DATA_RULES, PROFILE_SECTIONS, profileBlocksIn, profileSectionOf } from '../profileTabs';

const read = (p: string) =>
  readFileSync(join(__dirname, '..', p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/.*$/gm, '');

describe('the three Profile sections', () => {
  it('are Performance, Devices and Account, in that order, with no Developer section', () => {
    expect(PROFILE_SECTIONS.map((s) => s.label)).toEqual(['Performance', 'Devices', 'Account']);
  });

  it('place every block in exactly one section, keeping the page order', () => {
    const all = PROFILE_SECTIONS.flatMap((s) => profileBlocksIn(s.key));
    expect([...all].sort()).toEqual([...PROFILE_PAGE_ORDER].sort());
    for (const s of PROFILE_SECTIONS) {
      const at = profileBlocksIn(s.key).map((n) => PROFILE_PAGE_ORDER.indexOf(n));
      expect([...at].sort((a, b) => a - b)).toEqual(at);
    }
  });

  it('put the device list in Devices and the plan, privacy, settings, delete and legal rows in Account', () => {
    expect(profileBlocksIn('devices')).toEqual(['devicesHeader', 'connectedDataBlock', 'hardwareCard', 'devicesFooter']);
    expect(profileBlocksIn('performance')).toEqual([
      'hydrationHeader', 'gentleEntry', 'performanceProfileBlock', 'protocolToolsCard', 'identityBlock',
    ]);
    for (const b of ['subscriptionBlock', 'privacyCard', 'privacyBlock', 'settingsBlock', 'downloadDataRow', 'deleteAccountRow', 'legalBlock'] as const) {
      expect(profileSectionOf(b), b).toBe('account');
    }
  });

  it('keep developer blocks in Account, where they are built only for internal builds', () => {
    for (const b of ['developer0', 'developer1', 'developer2'] as const) expect(profileSectionOf(b)).toBe('account');
  });

  it('the screen opens on Performance and draws only the section in view', () => {
    const shell = read('ProfileScreenV2.tsx');
    expect(shell).toContain("useState<ProfileSection>('performance')");
    expect(shell).toContain('profileSectionOf(PROFILE_PAGE_ORDER[i]) === section');
    expect(shell).toContain('testID="profile-section-tabs"');
  });
});

describe('rows held to internal builds', () => {
  it('use the same rule as developer controls', () => {
    expect(read('ProfileScreenV2.tsx')).toContain('const internalSurfaces = developerControlsAvailable();');
  });

  it('the hardware rows are not placed for members', () => {
    expect(read('ProfileScreenV2.tsx')).toContain('blocks.hardwareCard = internalSurfaces ? hardwareCard : null;');
  });

  it('the achievements row is drawn only for internal builds', () => {
    const pane = read('panes/PerformancePane.tsx');
    const at = pane.indexOf('testID="profile-achievements-link"');
    expect(pane.lastIndexOf('{internalSurfaces ? (', at)).toBeGreaterThan(pane.lastIndexOf('testID="profile-sensors-link"', at));
  });

  it('the referral tier, tier progress and leaderboard are drawn only for internal builds; sharing a code stays', () => {
    const pane = read('panes/AccountPane.tsx');
    expect(pane).toContain('{internalSurfaces && inviteTier ? (');
    for (const id of ['profile-invite-progress', 'profile-invite-leaderboard']) {
      const at = pane.indexOf(`testID="${id}"`);
      const gate = pane.lastIndexOf('{internalSurfaces ? (', at);
      expect(gate, id).toBeGreaterThan(-1);
      expect(pane.slice(gate, at), id).not.toContain(') : null}');
    }
    const share = pane.indexOf('testID="profile-invite-share"');
    const before = pane.slice(pane.lastIndexOf('<Pressable', share) - 40, share);
    expect(before).not.toContain('internalSurfaces');
  });
});

describe('how AFORCE treats device data', () => {
  it('is drawn in the Devices section, above the zero-devices line', () => {
    const shell = read('ProfileScreenV2.tsx');
    const card = shell.indexOf('testID="profile-device-data-rules"');
    expect(card).toBeGreaterThan(shell.indexOf('blocks.devicesFooter = ('));
    expect(card).toBeLessThan(shell.indexOf('testID="profile-devices-zero"'));
  });

  it('makes no claim about scores, diagnosis or which source was chosen', () => {
    expect(DEVICE_DATA_RULES.length).toBeGreaterThan(0);
    for (const rule of DEVICE_DATA_RULES) expect(rule).not.toMatch(/score|diagnos|shows which/i);
  });
});
