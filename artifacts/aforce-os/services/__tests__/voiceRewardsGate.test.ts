/**
 * Achievements is held to internal builds (Brandon, 2026-12-13). The route
 * sends ordinary members to Profile, so voice must never say "Opening
 * Rewards" for them, and neither closed route may be reachable by link.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const gate = vi.hoisted(() => ({ internal: false }));
vi.mock('../../featureFlags/flags', async (orig) => ({
  ...(await orig<typeof import('../../featureFlags/flags')>()),
  developerControlsAvailable: () => gate.internal,
}));

import { processTranscript, type VoiceContext } from '../voiceService';
import type { ScoreEngineOutput } from '../../types';

const ctx: VoiceContext = {
  engineOutput: {
    score: 72,
    performanceState: { level: 'BALANCED', score: 72 },
    command: { action: 'Drink 16 oz water.', urgencyLevel: 'low' },
    riskTimer: { minutes: 20, seconds: 0, urgency: 'low' },
    social: null,
  } as unknown as ScoreEngineOutput,
};

const APP = join(__dirname, '..', '..', 'app');
const code = (f: string) =>
  readFileSync(join(APP, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

describe('voice "open rewards"', () => {
  beforeEach(() => { gate.internal = false; });

  it('does not announce or open Achievements for an ordinary member', () => {
    const r = processTranscript('open rewards', ctx);
    expect(r.action).toEqual({ type: 'NONE' });
    expect(r.spoken).toBe('Command not recognized.');
    expect(r.spoken).not.toMatch(/Opening/);
  });

  it('still opens Achievements in an internal build', () => {
    gate.internal = true;
    const r = processTranscript('open rewards', ctx);
    expect(r.action).toEqual({ type: 'NAVIGATE', route: '/achievements' });
  });

  it('other screens are unaffected', () => {
    expect(processTranscript('open profile', ctx).action).toEqual({ type: 'NAVIGATE', route: '/profile' });
  });

  it('the not-recognized hint names no internal-only command', () => {
    const r = processTranscript('zzqx flibber', ctx);
    expect(r.detail).not.toMatch(/rewards/i);
    expect(processTranscript('open profile', ctx).action.type).toBe('NAVIGATE');
  });
});

describe('the Achievements and Leaderboard routes are closed outside internal builds', () => {
  it.each(['achievements.tsx', 'leaderboard.tsx'])('%s returns to Profile before the screen mounts', (file) => {
    const src = code(file);
    const guard = src.indexOf('if (!developerControlsAvailable()) return <Redirect href="/(tabs)/profile" />;');
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(src.indexOf('ScreenV2 />'));
  });
});
