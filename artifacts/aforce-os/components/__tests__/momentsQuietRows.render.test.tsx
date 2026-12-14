// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { Moment, MomentRecommendation } from '@/types/moments';
const h = vi.hoisted(() => ({ moments: [] as any[], internal: true, action: true }));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
// The screen reads sign-in state to decide whether Travel is listed; Clerk's
// native module does not load here.
vi.mock('@clerk/expo', () => ({ useAuth: () => ({ isSignedIn: true }) }));
// The Moments hero can sit on a photograph; its gradient is a native surface.
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, params?: any) => params?.action ?? key }) }));
vi.mock('@/components/travel/TravelHomeCard', () => ({ TravelMomentsEntry: () => null }));
vi.mock('@/components/profile/ProfileEntryButton', () => ({ ProfileEntryButton: () => null }));
vi.mock('@/components/ui', () => ({ AFMasthead: () => null, AFScreen: ({ children }: any) => <div>{children}</div> }));
vi.mock('@/components/editorial/index', () => ({ EdSurface: ({ children }: any) => <div>{children}</div>, EdRule: () => null, EdStatement: ({ children }: any) => <div>{children}</div>, useEdSettle: () => ({}) }));
vi.mock('@/components/editorial/moments/EdReturn', () => ({ EdReturn: () => null }));
vi.mock('@/components/moments/MomentsSkeleton', () => ({ MomentsOverviewSkeleton: () => null }));
vi.mock('@/components/moments/WhyThisSheet', () => ({ WhyThisSheet: () => null }));
vi.mock('@/hooks/useTabBarClearance', () => ({ useTabBarClearance: () => 90 }));
vi.mock('@/hooks/useMomentsFirstExperience', () => ({ useMomentsFirstExperience: () => h.internal }));
vi.mock('@/store/useAppStore', () => ({ useFeatureFlags: () => ({ moments_calendar_enabled: false }) }));
vi.mock('@/components/moments/useMomentsData', () => ({ useMomentsData: () => ({ hydrated: true, surfaced: h.moments, listed: h.moments, nowIso: '2026-11-02T12:00:00Z', recFor: () => ({ prepWindowStartIso: '2026-11-03T11:30:00Z', prepWindowEndIso: '2026-11-03T12:00:00Z', primaryAction: h.action ? { labelKey: 'command', labelParams: { action: 'Canonical preparation action' } } : undefined }) }) }));
import { EditorialMomentsScreen } from '../editorial/moments/EditorialMomentsScreen';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root; let host: HTMLDivElement;
function render() { act(() => root.render(<EditorialMomentsScreen tabRoot />)); }
function row(id: string) { return host.querySelector(`[data-testid="editorial-moment-row-${id}"]`)!; }
beforeEach(() => { h.internal = true; h.action = true; h.moments = [7, 8, 9, 14].map((hour, index) => ({ id: String(index), title: ['Gym workout', 'Meeting with Julius', 'One Breath test', 'Meeting with Kendra'][index], startAtIso: `2026-11-03T${String(hour + 5).padStart(2, '0')}:00:00Z`, type: 'personal' })); host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
// The internal Moments tab is laid out as the Founder demo v7.1 since S5
// (2026-11-29): no hero and no Plan button (the Breath orb plans), then Coming up
// and Done as quiet cards. The engine's instruction is not repeated on the list (it lives on the
// Moment's own screen); the public layout is unchanged.
function proto(id: string) { return host.querySelector(`[data-testid="moments-row-${id}"]`)!; }
describe('internal Moments tab (prototype layout)', () => {
  it('shows every upcoming Moment once as a quiet row, with no instruction on the list', () => {
    render();
    expect(host.textContent).not.toContain('Canonical preparation action');
    for (const [id, title] of [['0', 'Gym workout'], ['1', 'Meeting with Julius'], ['2', 'One Breath test'], ['3', 'Meeting with Kendra']] as const) {
      expect(proto(id).textContent).toContain(title);
      // Not sealed: a when line and a chevron, no sealed dot.
      expect(proto(id).getAttribute('aria-label')).not.toContain('Sealed');
      expect(host.querySelector(`[data-testid="moments-row-${id}-sealed"]`)).toBeNull();
    }
    expect(host.textContent).toContain('COMING UP');
    expect(host.querySelector('[data-testid="moments-plan"]')).toBeNull();
  });
  it('leads Coming up with the next Moment (there is no hero)', () => {
    render();
    expect(host.querySelector('[data-testid="moments-hero"]')).toBeNull();
    const rows = Array.from(host.querySelectorAll('[data-testid^="moments-row-"]')).filter((el) => !/-sealed$/.test(el.getAttribute('data-testid')!));
    expect(rows[0].textContent).toContain('Gym workout');
  });
  it('moves a returned Moment to Done and keeps it quiet', () => {
    h.moments[0].preparation = { sealedAtIso: '2026-11-02T10:00:00Z', returnedAtIso: '2026-11-02T11:00:00Z' };
    render();
    expect(host.textContent).toContain('DONE');
    expect(proto('0').getAttribute('aria-label')).toContain('Replay ready');
    expect(proto('0').getAttribute('aria-label')).not.toContain('Sealed');
  });
  it('shows the first-Moment hero and an empty note when nothing is planned', () => {
    h.moments = []; render();
    expect(host.textContent).toContain('Your first Moment');
    expect(host.querySelector('[data-testid="moments-empty"]')).toBeTruthy();
  });
  it('preserves the public layout when the internal gate is off', () => {
    h.internal = false; render();
    expect((host.textContent!.match(/Canonical preparation action/gi) ?? [])).toHaveLength(5);
    expect(row('0')).toBeTruthy();
  });
});
