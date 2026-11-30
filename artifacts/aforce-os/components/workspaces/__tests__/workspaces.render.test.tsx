// @vitest-environment happy-dom
/**
 * Workspaces hub (Founder demo v7.1, slice S4, docs/visual-parity/v7-1):
 * a workspace shows only where its own screen opens; a public build shows
 * nothing; each card says what the screen behind it says.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('@/components/Icon', () => ({ Icon: ({ name }: { name: string }) => <span data-icon={name} /> }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => <div data-testid="fade" /> }));

import { WorkspacesView } from '../WorkspacesView';
import { anyWorkspaceAvailable, availableWorkspaces } from '../workspacesLogic';
import { DEFAULT_FLAGS } from '@/featureFlags/flags';

const AOS = join(__dirname, '..', '..', '..');
const read = (p: string) => readFileSync(join(AOS, p), 'utf8');
const ALL_ON = { clutch_access_enabled: true, guardian_intelligence_enabled: true, cruise_mode_enabled: true };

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

describe('which workspaces show', () => {
  it('a public build shows none (the shipped defaults have every workspace flag off)', () => {
    expect(availableWorkspaces(DEFAULT_FLAGS)).toEqual([]);
    expect(anyWorkspaceAvailable(DEFAULT_FLAGS)).toBe(false);
  });
  it('each workspace shows exactly when its own flag is on, in the demo order', () => {
    expect(availableWorkspaces(ALL_ON).map((w) => w.key)).toEqual(['clutch', 'guardian', 'cruise']);
    expect(availableWorkspaces({ cruise_mode_enabled: true }).map((w) => w.route)).toEqual(['/cruise']);
    expect(availableWorkspaces({ clutch_access_enabled: 'yes' as unknown as boolean })).toEqual([]);
  });
  it('each card line is the line on the screen it opens, not the demo line', () => {
    const suite = read('components/skinIntelligence/SkinIntelligenceEditorialSuite.tsx');
    for (const w of availableWorkspaces(ALL_ON)) expect(suite, w.key).toContain(`body="${w.line}"`);
    const logic = read('components/workspaces/workspacesLogic.ts').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(logic).not.toMatch(/Rehearse the decision|current verification|AForce Voyage|entered only with a license/);
  });
});

describe('WorkspacesView', () => {
  it('draws one restricted card per workspace; a tap opens it once; Back goes back', () => {
    const onOpen = vi.fn();
    const onBack = vi.fn();
    act(() => root.render(<WorkspacesView workspaces={availableWorkspaces(ALL_ON)} onOpen={onOpen} onBack={onBack} />));
    expect(by('workspaces-screen')!.textContent).toContain('Workspaces.');
    for (const k of ['clutch', 'guardian', 'cruise']) expect(by(`workspace-${k}`)!.textContent).toContain('RESTRICTED');
    act(() => by('workspace-guardian')!.click());
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen.mock.calls[0][0].route).toBe('/guardian');
    act(() => by('workspaces-back')!.click());
    expect(onBack).toHaveBeenCalledTimes(1);
  });
  it('has no viewer switch, no sample note and no photographs (demo furniture)', () => {
    act(() => root.render(<WorkspacesView workspaces={availableWorkspaces(ALL_ON)} onOpen={() => {}} onBack={() => {}} />));
    const text = by('workspaces-screen')!.textContent ?? '';
    expect(text).not.toMatch(/Full access|Public member|Licensed user|Sample workspaces|fictional/);
    expect(host.querySelector('[data-testid$="-photo"]')).toBeNull();
  });
});

describe('wiring', () => {
  it('the route closes to Home when this build opens no workspace', () => {
    const route = read('app/workspaces.tsx');
    expect(route).toContain('if (workspaces.length === 0) return <Redirect href="/" />;');
    expect(read('app/_layout.tsx')).toContain('<Stack.Screen name="workspaces"');
  });
  it("Profile's one Workspaces row shows only when a workspace is available and opens the hub", () => {
    const pane = read('components/profile/panes/AccountPane.tsx');
    expect(pane).toContain('const phaseEntryRow = workspaces.length === 0 ? null : (');
    expect(pane).toContain("router.push('/workspaces' as never)");
    expect(pane).not.toMatch(/router\.push\('\/(clutch|guardian)'\)/);
  });
  it('the frozen consoles are only pointed at, never imported here', () => {
    for (const f of ['components/workspaces/WorkspacesView.tsx', 'components/workspaces/workspacesLogic.ts', 'app/workspaces.tsx']) {
      expect(read(f), f).not.toMatch(/Legacy(Clutch|Guardian)Screen|CruiseModeScreen|console/);
    }
  });
});
