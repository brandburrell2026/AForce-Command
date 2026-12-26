// @vitest-environment happy-dom
/**
 * Profile in the Founder demo v7.1 layout (slice S3, docs/visual-parity/v7-1):
 * the privacy card's honest rows, the one switch look (D4), and the rows the
 * page must not draw because nothing is behind them (D3).
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('@/components/Icon', () => ({ Icon: ({ name }: { name: string }) => <span data-icon={name} /> }));

import { ProfilePrivacyCard, PRIVACY_HEALTH_LINE } from '../ProfilePrivacyCard';
import { PROFILE_PAGE_ORDER } from '../profilePageOrder';
import { af, afSwitch } from '@/theme';

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const by = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('Privacy and your data', () => {
  it('says health and hydration are shared only with a yes, never with Circles, and opens Circles', () => {
    const onOpenCircle = vi.fn();
    act(() => root.render(<ProfilePrivacyCard onOpenCircle={onOpenCircle} />));
    const text = by('profile-privacy-card')!.textContent ?? '';
    expect(text).toContain(PRIVACY_HEALTH_LINE);
    expect(text).not.toMatch(/always private/i);
    expect(text.match(/YOU CHOOSE/g)).toHaveLength(2);
    act(() => by('profile-privacy-circles')!.click());
    expect(onOpenCircle).toHaveBeenCalledTimes(1);
  });
  it('shows "What AFORCE remembers" only when Profile can open it', () => {
    act(() => root.render(<ProfilePrivacyCard onOpenCircle={() => {}} />));
    expect(by('profile-privacy-remembers')).toBeNull();
    const onOpenRemembers = vi.fn();
    act(() => root.render(<ProfilePrivacyCard onOpenCircle={() => {}} onOpenRemembers={onOpenRemembers} remembersSummary="2 lessons" />));
    act(() => by('profile-privacy-remembers')!.click());
    expect(onOpenRemembers).toHaveBeenCalledTimes(1);
  });
});

describe('One switch look (D4: Soursop Green, switches only)', () => {
  it('is on in Soursop Green with a bone thumb', () => {
    expect(af.switchOn).toBe('#1FA35A');
    expect(afSwitch.trackColor.true).toBe(af.switchOn);
    expect(afSwitch.thumbColor).toBe(af.textPrimary);
  });
  it('every Profile switch, the shared list row, consent and Gentle hydration use it', () => {
    const files = [
      'components/ui/AFListRow.tsx',
      'components/profile/profileKit.tsx',
      'components/profile/panes/AccountPane.tsx',
      'components/profile/panes/DeveloperPane.tsx',
      'components/settings/AnalyticsConsentRow.tsx',
      'components/hydration/GentleHydrationModeCard.tsx',
    ];
    for (const f of files) {
      const src = readFileSync(join(__dirname, '..', '..', '..', f), 'utf8');
      expect(src, f).toContain('{...afSwitch}');
      expect(src, f).not.toMatch(/trackColor=/);
    }
  });
  it('statusColor.ts is not involved', () => {
    const tokens = readFileSync(join(__dirname, '..', '..', '..', 'theme', 'afTokens.ts'), 'utf8');
    const block = tokens.slice(tokens.indexOf('switchOn'), tokens.indexOf('switchOn') + 40);
    expect(block).not.toMatch(/statusColor|Colors\.states/);
  });
});

describe('Rows with nothing behind them are not drawn (D3)', () => {
  it('the page order holds no demo-only rows', () => {
    for (const name of PROFILE_PAGE_ORDER) {
      expect(name).not.toMatch(/reset|captions|autopilot|heat|quiet|tomorrow|reducedMotion|worlds|photoPreference|conditions/i);
    }
  });
  // Download my data is built (SS-04 stage 5): it has a server behind it,
  // and the row draws only when that server says the export is on (D4).
  it('Download my data sits after settings and sign-out, and only the real row offers it', () => {
    const at = PROFILE_PAGE_ORDER.indexOf('downloadDataRow');
    expect(PROFILE_PAGE_ORDER[at - 1]).toBe('settingsBlock');
    expect(PROFILE_PAGE_ORDER.filter((n) => /download|export/i.test(n))).toEqual(['downloadDataRow']);
    const row = readFileSync(join(__dirname, '..', 'DownloadMyDataRow.tsx'), 'utf8');
    expect(row).toContain('if (!userId || !available) return null;');
    // Hidden until the server answers yes: the row never starts out shown.
    expect(row).toContain('const [available, setAvailable] = useState(false);');
  });
  // Delete account is built (SS-04 stage 4): it has a server behind it, and
  // the row draws only when that server says deletion is available (D4).
  it('Delete account sits after settings, sign-out and the data download, and only the real row offers it', () => {
    const at = PROFILE_PAGE_ORDER.indexOf('deleteAccountRow');
    expect(PROFILE_PAGE_ORDER.slice(at - 2, at)).toEqual(['settingsBlock', 'downloadDataRow']);
    expect(PROFILE_PAGE_ORDER.filter((n) => /delete/i.test(n))).toEqual(['deleteAccountRow']);
    const row = readFileSync(join(__dirname, '..', 'DeleteAccountRow.tsx'), 'utf8');
    expect(row).toContain('if (!userId || !preview?.available) return null;');
  });
  it('no Profile file offers those rows', () => {
    const dir = join(__dirname, '..');
    const files = ['ProfileScreenV2.tsx', 'ProfilePrivacyCard.tsx', 'ProfileHeader.tsx', 'profilePageOrder.ts'];
    for (const f of files) {
      const code = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code, f).not.toMatch(/Reset this demo|Download my data|Add photo|Your worlds|Reduced motion|Tell me when Command/);
    }
    expect(readdirSync(dir)).toContain('ProfilePrivacyCard.tsx');
  });
});

// Rules carried over from the tests of the old Account/Devices/Performance
// lists, removed with those lists in the v7.1 cleanup (2026-11-29).
describe('carried over from the old Profile lists', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/.*$/gm, '');
  it('"What AFORCE remembers" is offered only where Replay exists, and its page is closed otherwise', () => {
    const shell = read('ProfileScreenV2.tsx');
    expect(shell).toContain('const remembersOn = preparationPreviewEnabled();');
    expect(shell).toMatch(/onOpenRemembers=\{remembersOn \? \(\) => router\.push\('\/remembers' as never\) : undefined\}/);
    const route = readFileSync(join(__dirname, '..', '..', '..', 'app', 'remembers.tsx'), 'utf8');
    expect(route).toContain('if (!preparationPreviewEnabled()) return <Redirect href="/" />;');
    expect(route).toContain('if (!isSignedIn) return <Redirect href="/(auth)/sign-in" />;');
  });
  it('device cards still read their status through the one resolver', () => {
    const pane = read('panes/DevicesPane.tsx');
    expect(pane).toContain('export function deviceStatusResolver(ctx: ProfilePaneCtx)');
    expect(pane.match(/const statusFor = deviceStatusResolver\(ctx\);/g)).toHaveLength(1);
    expect(pane.match(/deriveProviderRowStatus\(\{/g)).toHaveLength(1);
  });
  it('the old list screens and tab strip are gone, not just unused', () => {
    const dir = readdirSync(join(__dirname, '..'));
    for (const f of ['AccountHome.tsx', 'PerformanceHome.tsx', 'DevicesHome.tsx']) expect(dir).not.toContain(f);
    expect(read('profileKit.tsx')).not.toMatch(/ProfileTabBar|PROFILE_TABS|tabPill/);
  });
});
