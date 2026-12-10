/**
 * One Breath planning and Social preparation are two gates.
 *
 * Founder decision 2026-12-10: the external beta shows the One Breath
 * conversation and its plan screens; Social stays internal until its
 * real-device acceptance gates pass.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { preparationPreviewEnabled, socialPreparationEnabled } from '../preparationAccess';

const app = resolve(__dirname, '../..');
const read = (path: string) => readFileSync(resolve(app, path), 'utf8');

type Env = { internal?: string; cap?: string; social?: string };
function build(env: Env) {
  vi.stubEnv('EXPO_PUBLIC_INTERNAL_TESTFLIGHT', env.internal as string);
  vi.stubEnv('EXPO_PUBLIC_CAP_PREPARATION_PREVIEW', env.cap as string);
  vi.stubEnv('EXPO_PUBLIC_SOCIAL_V04', env.social as string);
}

afterEach(() => vi.unstubAllEnvs());

describe('which builds open what', () => {
  it.each([
    // name, env, One Breath planning, Social
    ['production: nothing set', {}, false, false],
    ['external beta: the capability alone', { cap: 'true' }, true, false],
    ['internal without Social v0.4', { internal: 'true' }, false, false],
    ['internal with Social v0.4', { internal: 'true', social: 'true' }, true, true],
    ['a build that sets both itself', { cap: 'true', social: 'true' }, true, true],
    ['Social v0.4 alone opens nothing', { social: 'true' }, false, false],
    ['internal, capability switched off', { internal: 'true', cap: 'false', social: 'true' }, false, false],
    ['capability switched off', { cap: 'false' }, false, false],
    ['a value other than true is not a yes', { cap: '1' }, false, false],
  ] as Array<[string, Env, boolean, boolean]>)('%s', (_name, env, planning, social) => {
    build(env);
    expect(preparationPreviewEnabled()).toBe(planning);
    expect(socialPreparationEnabled()).toBe(social);
  });

  it('Social is never open where One Breath planning is closed', () => {
    for (const internal of [undefined, 'true'])
      for (const cap of [undefined, 'true', 'false'])
        for (const social of [undefined, 'true']) {
          build({ internal, cap, social });
          if (socialPreparationEnabled()) expect(preparationPreviewEnabled()).toBe(true);
          vi.unstubAllEnvs();
        }
  });
});

describe('the Social entry points use the Social gate', () => {
  it.each([
    'app/social-preparation.tsx',
    'components/nightOut/NightOutProtocolEntry.tsx',
    'components/oneBreath/SocialProtocolEntry.tsx',
  ])('%s', (file) => {
    const source = read(file);
    expect(source).toMatch(/socialPreparationEnabled\(\)/);
    expect(source).not.toMatch(/preparationPreviewEnabled/);
  });

  it('nothing else opens the Social preparation screen', () => {
    // `context="social"` is the only way MomentPreparationScreen becomes Social.
    expect(read('app/one-breath.tsx')).not.toMatch(/context="social"/);
    expect(read('app/social-preparation.tsx')).toMatch(/context="social"/);
  });

  it('the One Breath conversation is never Social and refuses a Social plan', () => {
    const screen = read('components/oneBreath/OneBreathConversationScreen.tsx');
    expect(screen).toMatch(/social: false/);
    expect(screen).toMatch(/social=\{false\}/);
    expect(screen).not.toMatch(/social: true|social=\{true\}/);
    expect(read('services/oneBreath/effects.ts')).toMatch(/Social plans are made from Social\./);
  });
});
