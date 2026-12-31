/**
 * Stop-ship SS-26 / Master Directive M64: no build that outside testers or the
 * public can install sends an alcohol entry, whichever screen asked.
 *
 * The pickers already hide the category (`drinkAvailability.test.ts`). This
 * file proves the layer underneath: the two write functions in `realApi.ts`
 * refuse before any request is made. Offline: `fetch` is a counter that fails
 * the test if it is ever reached for a refused drink.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

vi.mock('../../data/products', () => ({ PRODUCTS: { water: { fluidType: 'water', ozPerServing: 12 } } }));
vi.mock('../../data/mockData', () => ({ defaultUserState: { intakeEvents: [] } }));
vi.mock('../../utils/scoringEngine', () => ({ calculateScore: vi.fn(() => ({ score: 50 })) }));
vi.mock('../authToken', () => ({
  getAuthHeaders: async () => ({}),
  getAuthToken: async () => null,
}));

import { postRecordedDrink, postSocialDrink } from '../realApi';
import { isDefinitiveRejection } from '../drinkLogIdempotency';
import { logDrink, OutcomeUnknownError, type OneBreathOwners } from '../oneBreath/effects';
import {
  AGE_RESTRICTED_DRINK_CATEGORIES,
  DrinkCategoryUnavailableError,
  ageRestrictedDrinksAvailable,
  assertDrinkCategoryLoggable,
  assertSocialDrinkLoggable,
} from '../../utils/hydration/drinkAvailability';
import { CATEGORY_ORDER } from '../../data/drinkCatalog';
import { run, scan, tap } from '../../utils/__tests__/oneBreath/drive';
import type { UserState } from '../../types';

const app = resolve(__dirname, '../..');
const read = (rel: string) => readFileSync(resolve(app, rel), 'utf8');

const STORE = { dev: false, internalTestflight: false };
const INTERNAL = { dev: false, internalTestflight: true };
const LOCAL_DEV = { dev: true, internalTestflight: false };

const BEER = { categoryId: 'alcohol', displayName: 'Alcohol · Regular Beer · 12 oz', ozAmount: 12, entrySource: 'scan' as const };
const COFFEE = { categoryId: 'coffee', displayName: 'Coffee · Drip · 12 oz', ozAmount: 12, entrySource: 'scan' as const };

describe('the write rule', () => {
  it('refuses the age-restricted category in a store build and allows every other category', () => {
    for (const id of CATEGORY_ORDER) {
      const call = () => assertDrinkCategoryLoggable(id, STORE);
      if (AGE_RESTRICTED_DRINK_CATEGORIES.includes(id)) expect(call).toThrow(DrinkCategoryUnavailableError);
      else expect(call).not.toThrow();
    }
  });

  it('local development and internal TestFlight keep it, as before', () => {
    for (const ctx of [INTERNAL, LOCAL_DEV]) {
      expect(() => assertDrinkCategoryLoggable('alcohol', ctx)).not.toThrow();
      expect(() => assertSocialDrinkLoggable(ctx)).not.toThrow();
    }
  });

  it('refuses every Social drink in a store build', () => {
    expect(() => assertSocialDrinkLoggable(STORE)).toThrow(DrinkCategoryUnavailableError);
  });

  it('a refusal is definitive (nothing was sent), and an unanswered request still is not', () => {
    expect(isDefinitiveRejection(new DrinkCategoryUnavailableError('This drink category'))).toBe(true);
    expect(isDefinitiveRejection(new Error('Network request failed'))).toBe(false);
    expect(isDefinitiveRejection(new Error('POST /drinks → 500'))).toBe(false);
    expect(isDefinitiveRejection(new Error('POST /drinks → 403'))).toBe(true);
  });
});

describe('realApi refuses before any request leaves the device', () => {
  let calls: string[];
  beforeEach(() => {
    calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url: unknown) => {
      calls.push(String(url));
      return new Response(JSON.stringify({ drink: { id: 1, ...COFFEE, recordedAt: '2026-12-28T00:00:00.000Z' } }), { status: 201 });
    }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('this test process is a store-like context: not dev, not internal', () => {
    expect(ageRestrictedDrinksAvailable()).toBe(false);
  });

  it('postRecordedDrink: alcohol is refused and fetch is never called', async () => {
    await expect(postRecordedDrink(BEER)).rejects.toBeInstanceOf(DrinkCategoryUnavailableError);
    expect(calls).toEqual([]);
  });

  it('postRecordedDrink: a refused drink can be asked for again and is refused again, still with no request', async () => {
    await expect(postRecordedDrink(BEER)).rejects.toThrow(/Nothing was saved/);
    await expect(postRecordedDrink(BEER)).rejects.toThrow(/Nothing was saved/);
    expect(calls).toEqual([]);
  });

  it('postRecordedDrink: other drinks are unaffected', async () => {
    const drink = await postRecordedDrink(COFFEE);
    expect(drink.id).toBe(1);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(/\/drinks$/);
  });

  it.each(['beer', 'wine', 'cocktail', 'liquor', 'hard_seltzer', 'custom'] as const)(
    'postSocialDrink(%s) is refused and fetch is never called',
    (type) => {
      expect(() => postSocialDrink({} as UserState, type)).toThrow(DrinkCategoryUnavailableError);
      expect(calls).toEqual([]);
    },
  );

  it('an internal TestFlight build still sends the request (unchanged behaviour)', async () => {
    vi.stubEnv('EXPO_PUBLIC_INTERNAL_TESTFLIGHT', 'true');
    await postRecordedDrink(BEER);
    expect(calls).toHaveLength(1);
  });
});

describe('One Breath cannot log alcohol through a scan', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('a scanned alcohol product confirmed with "Log it" reaches the drink owner, which refuses it without a request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const r = run([scan('0001', { name: 'Regular Beer', categoryId: 'alcohol', packageOz: 12 }), tap('log'), { kind: 'wait', ms: 60_000 }], {
      undoAfterLog: () => true,
    });
    const effects = r.of('log_drink');
    expect(effects).toHaveLength(1);
    expect(effects[0]!.categoryId).toBe('alcohol');

    const owners = { recordDrink: postRecordedDrink, logWater: async () => 'never' } as unknown as OneBreathOwners;
    const failure = await logDrink(owners, effects[0]!).catch((e: unknown) => e);
    // Definitive, so the screen says "Not logged … Nothing was saved", never "may not have saved".
    expect(failure).toBeInstanceOf(DrinkCategoryUnavailableError);
    expect(failure).not.toBeInstanceOf(OutcomeUnknownError);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('every drink write goes through the guarded functions', () => {
  function sources(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '__tests__' || name.startsWith('.')) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) sources(full, out);
      else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
    }
    return out;
  }
  const ROOTS = ['app', 'components', 'services', 'utils', 'hooks', 'store', 'screens', 'lib', 'demo'];
  const files = ROOTS.filter((r) => existsSync(resolve(app, r))).flatMap((r) => sources(resolve(app, r)));

  it('only realApi.ts names the two write paths', () => {
    expect(files.length).toBeGreaterThan(500);
    const hits = files
      // Comments may describe the routes; only code can call them.
      .filter((f) => /['"`]\/drinks['"`]|\/social\/drink/.test(readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')))
      .map((f) => f.slice(app.length + 1));
    expect(hits).toEqual(['services/realApi.ts']);
  });

  it('in realApi.ts the guard runs before the request in both functions', () => {
    const api = read('services/realApi.ts');
    const recorded = api.slice(api.indexOf('export async function postRecordedDrink'), api.indexOf('export async function removeRecordedDrink'));
    expect(recorded.indexOf('assertDrinkCategoryLoggable(input.categoryId)')).toBeGreaterThan(0);
    expect(recorded.indexOf('assertDrinkCategoryLoggable(input.categoryId)')).toBeLessThan(recorded.indexOf("postJson"));
    expect(recorded.indexOf('assertDrinkCategoryLoggable(input.categoryId)')).toBeLessThan(recorded.indexOf('drinkEventIds.idFor'));

    const social = api.slice(api.indexOf('export function postSocialDrink'), api.indexOf('export function postSocialHydrate'));
    expect(social.indexOf('assertSocialDrinkLoggable()')).toBeGreaterThan(0);
    expect(social.indexOf('assertSocialDrinkLoggable()')).toBeLessThan(social.indexOf('postAndRecompute'));
    expect(api.match(/\/social\/drink/g)).toHaveLength(1);
  });
});

describe('outside-tester build profiles cannot reach alcohol or the age prompt', () => {
  type Profile = { extends?: string; env?: Record<string, string>; ios?: { env?: Record<string, string> }; android?: { env?: Record<string, string> } };
  const eas = JSON.parse(read('eas.json')) as { build: Record<string, Profile> };
  const env = (name: string): Record<string, string> => {
    const p = eas.build[name]!;
    return { ...(p.extends ? env(p.extends) : {}), ...(p.env ?? {}), ...(p.ios?.env ?? {}), ...(p.android?.env ?? {}) };
  };

  it.each(['production', 'beta-external', 'beta-external-apk'])('%s resolves to a context where alcohol is unavailable', (name) => {
    const e = env(name);
    const ctx = { dev: false, internalTestflight: e.EXPO_PUBLIC_INTERNAL_TESTFLIGHT === 'true' };
    expect(ageRestrictedDrinksAvailable(ctx)).toBe(false);
    expect(() => assertDrinkCategoryLoggable('alcohol', ctx)).toThrow(DrinkCategoryUnavailableError);
    expect(() => assertSocialDrinkLoggable(ctx)).toThrow(DrinkCategoryUnavailableError);
    expect(e.EXPO_PUBLIC_DEMO_MODE).toBeUndefined();
  });

  // The Moment "private context" age line is a self-attestation, not an age
  // check (services/momentSafetyContext.ts). It only appears when a build sets
  // a regional policy. No build does; a profile that starts to must be a
  // deliberate, reviewed change with counsel's values, not a side effect.
  it('no build profile configures the Social regional age policy', () => {
    for (const name of Object.keys(eas.build)) {
      const keys = Object.keys(env(name)).filter((k) => /^EXPO_PUBLIC_SOCIAL_(POLICY_|MINIMUM_AGE|CONTEXT_RETENTION)/.test(k));
      expect({ name, keys }).toEqual({ name, keys: [] });
    }
  });
});
