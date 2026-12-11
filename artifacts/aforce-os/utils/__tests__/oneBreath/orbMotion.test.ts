/**
 * The One Breath orb's rules (docs/design/apex/SIGNATURE_EXPERIENCES.md,
 * "The orb" and "States: what the machine shows").
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ORB_CANVAS,
  ORB_RADIUS,
  ORB_STATUS_WORD,
  ORB_TICKS,
  ORB_TICK_INNER,
  ORB_TICK_OUTER,
  micLevelFromVolume,
  orbBodyRadius,
  orbBreath,
  orbEaseLevel,
  orbEdgeRadius,
  orbFrame,
  orbOpacity,
  orbSealStep,
  orbStateFrom,
  orbStateFromStatus,
  orbTargetLevel,
  orbTickAlpha,
  orbTickAngle,
  orbTickLevel,
  orbTickTone,
  type OrbState,
} from '@/utils/oneBreath/orbMotion';
import { ORB_PALETTE_ONE_BREATH, ORB_PALETTE_SOCIAL, channels } from '@/components/oneBreath/orbPalette';
import { af, afOrb } from '@/theme/afTokens';

const app = resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(resolve(app, p), 'utf8');
const none = { listening: false, operating: false, awaitingSeal: false, sealed: false, quiet: false };
const STATES: OrbState[] = ['standby', 'listening', 'operating', 'awaiting_seal', 'sealed', 'quiet'];
const times = Array.from({ length: 200 }, (_, i) => i * 0.137);

describe('which state the orb shows', () => {
  it('is Standby when nothing is happening', () => expect(orbStateFrom(none)).toBe('standby'));

  it('what the member is doing now wins over what the Moment is doing', () => {
    expect(orbStateFrom({ ...none, listening: true, operating: true, quiet: true, sealed: true })).toBe('listening');
    expect(orbStateFrom({ ...none, operating: true, awaitingSeal: true, quiet: true })).toBe('operating');
    expect(orbStateFrom({ ...none, awaitingSeal: true, quiet: true })).toBe('awaiting_seal');
    expect(orbStateFrom({ ...none, quiet: true, sealed: true })).toBe('quiet');
    expect(orbStateFrom({ ...none, sealed: true })).toBe('sealed');
  });
});

describe('the status word and the orb agree', () => {
  it('every state has its own word, and the word names that state', () => {
    for (const state of STATES) expect(orbStateFromStatus(ORB_STATUS_WORD[state])).toBe(state);
    expect(new Set(Object.values(ORB_STATUS_WORD)).size).toBe(STATES.length);
    expect(orbStateFromStatus('Something else')).toBeUndefined();
  });

  it('the conversation takes the word from the orb state and the orb from the word', () => {
    const screen = read('components/oneBreath/OneBreathConversationScreen.tsx');
    expect(screen).toContain('const status = ORB_STATUS_WORD[orbStateFrom({');
    expect(read('components/oneBreath/OneBreathConversation.tsx')).toContain('orbStateFromStatus(p.status) ??');
  });
});

describe('the seal ring closes once', () => {
  const run = (states: OrbState[]) => {
    let armed = false;
    return states.map((state) => {
      const step = orbSealStep(armed, state);
      armed = step.armed;
      return step.ring;
    });
  };

  it('closes when a waiting plan is sealed, through the save', () => {
    expect(run(['standby', 'awaiting_seal', 'operating', 'sealed'])).toEqual(['none', 'none', 'none', 'close']);
    expect(run(['awaiting_seal', 'listening', 'operating', 'sealed'])).toEqual(['none', 'none', 'none', 'close']);
  });

  it('does not close again after listening or a save', () => {
    expect(run(['awaiting_seal', 'sealed', 'listening', 'sealed', 'operating', 'sealed'])).toEqual(['none', 'close', 'none', 'closed', 'none', 'closed']);
  });

  it('is already closed when the screen opens on a plan sealed earlier', () => {
    expect(run(['sealed'])).toEqual(['closed']);
    expect(run(['standby', 'sealed'])).toEqual(['none', 'closed']);
  });

  it('closes again for the next plan, and not after Quiet', () => {
    expect(run(['awaiting_seal', 'sealed', 'awaiting_seal', 'sealed'])).toEqual(['none', 'close', 'none', 'close']);
    expect(run(['awaiting_seal', 'quiet', 'sealed'])).toEqual(['none', 'none', 'closed']);
  });
});

describe('nothing is created while the orb moves', () => {
  it('the painter makes its paints, gradients and blurs once, and the orb reuses them', () => {
    const paint = read('components/oneBreath/orbPaint.ts');
    const draw = paint.slice(paint.indexOf('export function paintOrb'));
    expect(draw).not.toMatch(/Skia\.(Paint|Path|Shader|MaskFilter|XYWHRect)\b/);
    expect(draw).not.toContain('Float32Array');
    const orb = read('components/oneBreath/Orb.tsx');
    expect(orb).toContain('React.useMemo(() => makeOrbKit(Skia, palette), [palette])');
    expect(orb).toContain('paintOrb(Skia, canvas, frame, palette, kit)');
  });
});

describe('the prototype geometry', () => {
  it('is a 660 canvas with a 170 body inside 120 ticks on 250 to 266', () => {
    expect([ORB_CANVAS, ORB_RADIUS, ORB_TICKS, ORB_TICK_INNER, ORB_TICK_OUTER]).toEqual([660, 170, 120, 250, 266]);
  });

  it('ticks start at the top and go once round', () => {
    expect(orbTickAngle(0)).toBeCloseTo(-Math.PI / 2);
    expect(orbTickAngle(30)).toBeCloseTo(0);
    expect(orbTickAngle(ORB_TICKS) - orbTickAngle(0)).toBeCloseTo(Math.PI * 2);
  });

  it('the edge is never a perfect circle, and stays within 1.2% at rest', () => {
    const radii = Array.from({ length: 96 }, (_, i) => orbEdgeRadius(ORB_RADIUS, (i / 96) * Math.PI * 2, 1.7, 0));
    expect(new Set(radii.map((r) => r.toFixed(3))).size).toBeGreaterThan(10);
    for (const r of radii) expect(Math.abs(r / ORB_RADIUS - 1)).toBeLessThanOrEqual(0.012 + 1e-9);
  });
});

describe('truthfulness: the orb never invents activity', () => {
  it('listening follows the real microphone level and nothing else', () => {
    for (const t of times) {
      expect(orbTargetLevel('listening', t, 0)).toBe(0);
      expect(orbTargetLevel('listening', t, 0.42)).toBe(0.42);
    }
    expect(orbTargetLevel('listening', 1, 7)).toBe(1);
    expect(orbTargetLevel('listening', 1, -3)).toBe(0);
  });

  it('a silent microphone lights no tick', () => {
    for (const t of times) for (let i = 0; i < ORB_TICKS; i++) expect(orbTickLevel('listening', i, t, 0)).toBe(0);
  });

  it('the microphone level is ignored outside listening', () => {
    for (const s of STATES.filter((x) => x !== 'listening')) {
      expect(orbTargetLevel(s, 1.1, 1)).toBe(orbTargetLevel(s, 1.1, 0));
    }
  });

  it('ticks move only while listening or operating', () => {
    for (const s of ['standby', 'awaiting_seal', 'sealed', 'quiet'] as const) {
      for (const t of times) for (let i = 0; i < ORB_TICKS; i += 7) expect(orbTickLevel(s, i, t, 0.9)).toBe(0);
    }
  });

  it('the recogniser volume maps to 0..1, with silence and junk as 0', () => {
    expect(micLevelFromVolume(-2)).toBe(0);
    expect(micLevelFromVolume(0)).toBe(0);
    expect(micLevelFromVolume(5)).toBe(0.5);
    expect(micLevelFromVolume(10)).toBe(1);
    expect(micLevelFromVolume(40)).toBe(1);
    expect(micLevelFromVolume(Number.NaN)).toBe(0);
  });
});

describe('each state', () => {
  it('Standby and Sealed breathe within 1.8%; Quiet within 1%; the rest do not breathe', () => {
    for (const t of times) {
      expect(Math.abs(orbBreath('standby', t))).toBeLessThanOrEqual(0.018);
      expect(Math.abs(orbBreath('sealed', t))).toBeLessThanOrEqual(0.018);
      expect(Math.abs(orbBreath('quiet', t))).toBeLessThanOrEqual(0.01);
      for (const s of ['listening', 'operating', 'awaiting_seal'] as const) expect(orbBreath(s, t)).toBe(0);
    }
    expect(Math.max(...times.map((t) => orbBreath('standby', t)))).toBeGreaterThan(0.015);
  });

  it('listening swells the body by up to 7%', () => {
    expect(orbBodyRadius('listening', 0, 1)).toBeCloseTo(ORB_RADIUS * 1.07);
    expect(orbBodyRadius('listening', 0, 0)).toBeCloseTo(ORB_RADIUS);
  });

  it('Quiet is 94% size and 55% opacity; every other state is full', () => {
    expect(orbBodyRadius('quiet', 0, 0)).toBeCloseTo(ORB_RADIUS * 0.94);
    expect(orbOpacity('quiet')).toBe(0.55);
    for (const s of STATES.filter((x) => x !== 'quiet')) expect(orbOpacity(s)).toBe(1);
  });

  it('operating is one arc: most ticks dark, a few bright, and it travels', () => {
    const at = (t: number) => Array.from({ length: ORB_TICKS }, (_, i) => orbTickLevel('operating', i, t, 0.15));
    const a = at(0.1);
    expect(a.filter((v) => v > 0).length).toBeGreaterThan(10);
    expect(a.filter((v) => v === 0).length).toBeGreaterThan(80);
    expect(Math.max(...a)).toBeGreaterThan(0.9);
    expect(at(0.1).indexOf(Math.max(...at(0.1)))).not.toBe(at(0.3).indexOf(Math.max(...at(0.3))));
  });

  it('awaiting seal shimmers slowly between 4% and 20%', () => {
    const levels = times.map((t) => orbTargetLevel('awaiting_seal', t, 0));
    expect(Math.min(...levels)).toBeGreaterThanOrEqual(0.04 - 1e-9);
    expect(Math.max(...levels)).toBeLessThanOrEqual(0.2 + 1e-9);
  });

  it('the level eases toward its target and never overshoots', () => {
    let v = 0;
    for (let i = 0; i < 120; i++) {
      const next = orbEaseLevel(v, 1, 1 / 60);
      expect(next).toBeGreaterThan(v);
      expect(next).toBeLessThanOrEqual(1);
      v = next;
    }
    expect(v).toBeGreaterThan(0.99);
    expect(orbEaseLevel(0, 1, 1 / 60)).toBeCloseTo(0.22);
    expect(orbEaseLevel(0.3, 1, 0)).toBe(0.3);
  });
});

describe('tick colour', () => {
  it('ticks take the orb colour only with the voice, above 60%', () => {
    expect(orbTickTone('listening', 0.61)).toBe('hot');
    expect(orbTickTone('listening', 0.6)).toBe('lit');
    expect(orbTickTone('operating', 1)).toBe('lit');
    expect(orbTickTone('standby', 0)).toBe('rest');
  });

  it('at rest a major tick is 38% bone and a minor tick 14%', () => {
    expect(orbTickAlpha('rest', 0, true)).toBe(0.38);
    expect(orbTickAlpha('rest', 0, false)).toBe(0.14);
    expect(orbTickAlpha('lit', 1, false)).toBe(1);
  });
});

describe('Reduce Motion', () => {
  it('nothing moves in any state, and a sealed ring is simply closed', () => {
    for (const s of STATES) {
      const f = orbFrame(s, 12.3, 0.8, 0.4, true);
      expect(f).toMatchObject({ t: 0, level: 0, still: true, seal: s === 'sealed' ? 1 : 0 });
    }
  });

  it('with motion, the ring is drawn only when sealed', () => {
    expect(orbFrame('sealed', 1, 0, 0.5, false).seal).toBe(0.5);
    expect(orbFrame('standby', 1, 0, 0.5, false).seal).toBe(0);
  });
});

describe('colour comes from the tokens', () => {
  it('One Breath is the red ramp and Social the blue', () => {
    expect(ORB_PALETTE_ONE_BREATH.ramp.map((c) => [...c])).toEqual(afOrb.oneBreathDeep.map((h) => [...channels(h)]));
    expect([...ORB_PALETTE_ONE_BREATH.light]).toEqual([...channels(af.red)]);
    expect(ORB_PALETTE_SOCIAL.ramp.map((c) => [...c])).toEqual(afOrb.social.map((h) => [...channels(h)]));
    expect([...ORB_PALETTE_SOCIAL.light]).toEqual([...channels(af.blue)]);
  });

  it('the drawing and palette files write no hex colour of their own', () => {
    for (const f of ['components/oneBreath/orbPaint.ts', 'components/oneBreath/orbPalette.ts', 'components/oneBreath/Orb.tsx']) {
      expect(read(f)).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    }
  });
});

describe('one renderer', () => {
  it('only orbPaint draws the orb, and Orb.tsx is its only caller', () => {
    expect(read('components/oneBreath/Orb.tsx')).toMatch(/paintOrb\(Skia, canvas, frame, palette, kit\)/);
    expect(read('components/oneBreath/orbPaint.ts')).not.toMatch(/from 'react'|react-native'/);
  });

  it('a still frame draws no sweep: ticks and the working arc are both gated', () => {
    const src = read('components/oneBreath/orbPaint.ts');
    expect(src).toMatch(/still \? 0 : orbTickLevel/);
    expect(src).toMatch(/state === 'operating' && !still/);
  });

  it('the orb is hidden from screen readers; the status word carries the state', () => {
    const src = read('components/oneBreath/Orb.tsx');
    expect(src).toMatch(/accessible=\{false\}/);
    expect(src).toMatch(/useReducedMotion\(\)/);
    // Reduce Motion is followed while the screen is open, and the clock stops and starts with it.
    expect(src).toContain("addEventListener?.('reduceMotionChanged'");
    expect(src).toContain('clock.setActive(!reduceMotion)');
  });
});

describe('the orb in the conversation', () => {
  const view = read('components/oneBreath/OneBreathConversation.tsx');
  const screen = read('components/oneBreath/OneBreathConversationScreen.tsx');

  it('the conversation draws the one orb, from what is really happening', () => {
    expect(view).toMatch(/<Orb state=\{orbState\}/);
    expect(view).not.toMatch(/PreparationOrb/);
    expect(view).toMatch(/listening: p\.voiceListening/);
    expect(view).toMatch(/orbStateFromStatus\(p\.status\) \?\?/);
    expect(view).toMatch(/awaitingSeal: p\.awaitingSeal/);
  });

  it('the status dot is never red', () => {
    expect(view).not.toMatch(/statusDot[^\n]*T\.red/);
    expect(view).toMatch(/statusDot: \{[^}]*backgroundColor: T\.bone, opacity: 0\.45 \}/);
  });

  it('the level the orb hears is the microphone level the voice hook reports', () => {
    expect(screen).toMatch(/const micLevel = useSharedValue\(0\);/);
    expect(screen).toMatch(/\}, micLevel\);/);
    expect(screen).toMatch(/micLevel=\{micLevel\}/);
  });

  it('Sealed is said only for a plan the Moments store holds as sealed', () => {
    expect(screen).toMatch(/sealed: phase === "sealed",/);
    expect(screen).toMatch(/sealed=\{phase === "sealed"\}/);
  });
});
