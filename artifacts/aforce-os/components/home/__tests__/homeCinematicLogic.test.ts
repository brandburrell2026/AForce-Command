/**
 * Home (cinematic) wording rules — App Spec v1.8.2 Part 2 · Home and
 * Appendix G §3 · Home, restyled to Founder demo v7.1 (docs/visual-parity/v7-1,
 * slice S1). Real data only; no sample values.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  HOME_EMPTY_HERO,
  HOME_RING_SOURCE,
  homeClock,
  homeDateLine,
  homeGreeting,
  homeIntakeNote,
  homeIntakeRing,
  homeMomentHero,
  homeMomentLength,
  homeMomentWhen,
  homeRing,
  homeRingA11yLabel,
  homeStatusLine,
  homeTravelClock,
  homeTravelEyebrow,
  isMomentSealed,
} from '../cinematic/homeCinematicLogic';
import type { Moment } from '@/types/moments';

const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi);
const iso = (d: Date) => d.toISOString();
const moment = (over: Partial<Moment>): Moment =>
  ({
    id: 'm1',
    source: 'manual',
    title: 'Investor meeting',
    type: 'work',
    importance: 'high',
    startAtIso: iso(at(2026, 11, 19, 10, 0)),
    createdAtIso: iso(at(2026, 11, 18, 9, 0)),
    ...over,
  }) as Moment;
const sealed = { version: 1, context: 'one_breath', transactionId: 't', reviewedAtIso: 'x', sealedAtIso: iso(at(2026, 11, 18, 9)) } as Moment['preparation'];

describe('greeting and date', () => {
  it('changes with the time of day', () => {
    expect(homeGreeting(at(2026, 11, 18, 7), 'Brandon')).toBe('Good morning, Brandon.');
    expect(homeGreeting(at(2026, 11, 18, 13), 'Brandon')).toBe('Good afternoon, Brandon.');
    expect(homeGreeting(at(2026, 11, 18, 19), 'Brandon')).toBe('Good evening, Brandon.');
  });
  it('never invents a name', () => {
    expect(homeGreeting(at(2026, 11, 18, 19), null)).toBe('Good evening.');
    expect(homeGreeting(at(2026, 11, 18, 19), '  ')).toBe('Good evening.');
  });
  it('writes the short date line', () => {
    expect(homeDateLine(at(2026, 11, 18))).toBe('Wed · Nov 18');
  });
  it('writes a 12-hour clock', () => {
    expect(homeClock(at(2026, 11, 18, 0, 5))).toBe('12:05 AM');
    expect(homeClock(at(2026, 11, 18, 18, 12))).toBe('6:12 PM');
  });
});

describe('next Moment hero', () => {
  const now = at(2026, 11, 18, 19);
  it('names today, tomorrow, a weekday, then a date', () => {
    expect(homeMomentWhen(iso(at(2026, 11, 18, 20, 30)), now)).toBe('Today · 8:30 PM');
    expect(homeMomentWhen(iso(at(2026, 11, 19, 10)), now)).toBe('Tomorrow · 10:00 AM');
    expect(homeMomentWhen(iso(at(2026, 11, 21, 15)), now)).toBe('Saturday · 3:00 PM');
    expect(homeMomentWhen(iso(at(2026, 12, 4, 9)), now)).toBe('Dec 4 · 9:00 AM');
  });
  it('shows an unprepared Moment as not prepared', () => {
    const h = homeMomentHero(moment({}), now, 'Private event');
    expect(h).toMatchObject({
      title: 'Investor meeting',
      status: 'Not prepared yet',
      actionLabel: 'Prepare it',
      target: 'moment',
      momentId: 'm1',
    });
  });
  it('shows a sealed Moment as sealed, and a cancelled seal as not sealed', () => {
    const h = homeMomentHero(moment({ preparation: sealed }), now, 'x');
    expect(h.status).toBe('Sealed');
    expect(h.actionLabel).toBe('See my plan');
    expect(isMomentSealed(moment({ preparation: { ...sealed!, cancelledAtIso: iso(now) } }))).toBe(false);
  });
  it('never shows the title of a private event', () => {
    expect(homeMomentHero(moment({ masked: true }), now, 'Private event').title).toBe('Private event');
  });
  it('with nothing planned, invites the first plan and points at One Breath', () => {
    expect(homeMomentHero(null, now, 'x')).toEqual(HOME_EMPTY_HERO);
    expect(HOME_EMPTY_HERO.target).toBe('one-breath');
  });
});

describe('how long a Moment runs (v7.1 hero line)', () => {
  const start = iso(at(2026, 11, 19, 14, 0));
  it('adds the length to the when line only when the Moment has a real end', () => {
    expect(homeMomentLength(start, iso(at(2026, 11, 19, 14, 8)))).toBe('8 min');
    expect(homeMomentLength(start, iso(at(2026, 11, 19, 15, 0)))).toBe('1 hr');
    expect(homeMomentLength(start, iso(at(2026, 11, 19, 15, 30)))).toBe('1 hr 30 min');
    expect(homeMomentLength(start, undefined)).toBe('');
    expect(homeMomentLength(start, start)).toBe('');
    expect(homeMomentLength(start, iso(at(2026, 11, 21, 15)))).toBe('');
    const h = homeMomentHero(moment({ startAtIso: start, endAtIso: iso(at(2026, 11, 19, 14, 8)) }), at(2026, 11, 19, 9), 'x');
    expect(h.eyebrow).toBe('Today · 2:00 PM · 8 min');
  });
});

describe('the ring reads today\'s intake (D1)', () => {
  it('is the v7.1 default, in one place', () => {
    expect(HOME_RING_SOURCE).toBe('intake');
  });
  it('shows the share of today\'s target; the arc stops at full, the number does not', () => {
    expect(homeIntakeRing(0, 36)).toEqual({ progress: 0, value: '0%', label: '' });
    expect(homeIntakeRing(18, 36)).toEqual({ progress: 0.5, value: '50%', label: '' });
    expect(homeIntakeRing(40, 36)).toMatchObject({ progress: 1, value: '111%' });
  });
  it('never invents a percentage without a target', () => {
    expect(homeIntakeRing(10, 0).value).toBe('—');
    expect(homeIntakeRing(Number.NaN, 36).value).toBe('0%');
  });
  it('reads it out plainly', () => {
    expect(homeRingA11yLabel('intake', homeIntakeRing(18, 36))).toBe("Today's water, 50% of your target");
    expect(homeRingA11yLabel('intake', homeIntakeRing(1, 0))).toBe("Today's water. No target yet.");
    expect(homeRingA11yLabel('hydrostate', homeRing('ready', 44))).toBe('HydroState 44 out of 100');
  });
});

describe('the Travel card words come from the itinerary', () => {
  const now = at(2026, 11, 18, 9);
  it('names the day against today, and keeps the itinerary\'s own clock', () => {
    expect(homeTravelEyebrow('2026-11-18', now)).toBe('Today · Travel');
    expect(homeTravelEyebrow('2026-11-19', now)).toBe('Tomorrow · Travel');
    expect(homeTravelEyebrow('2026-11-20', now)).toBe('Friday · Travel');
    expect(homeTravelEyebrow('2026-12-04', now)).toBe('Dec 4 · Travel');
    expect(homeTravelEyebrow('nope', now)).toBe('Travel');
    expect(homeTravelClock('09:40')).toBe('9:40 AM');
    expect(homeTravelClock('00:05')).toBe('12:05 AM');
    expect(homeTravelClock('13:00')).toBe('1:00 PM');
  });
});

describe('status line', () => {
  it('is hidden when nothing is planned', () => {
    expect(homeStatusLine([], null)).toBeNull();
  });
  it('counts the Moments still to plan', () => {
    const a = moment({});
    const b = moment({ id: 'm2' });
    expect(homeStatusLine([a], a)).toEqual({ left: '1 Moment to plan', right: 'Not sealed' });
    expect(homeStatusLine([a, b], a)).toEqual({ left: '2 Moments to plan', right: 'Not sealed' });
  });
  it('says sealed and when, once the next Moment is sealed', () => {
    const a = moment({ preparation: sealed });
    expect(homeStatusLine([a], a)).toEqual({ left: 'Plan sealed', right: 'Next · 10:00 AM' });
  });
});

describe('intake note', () => {
  it('shows intake, target and the last update', () => {
    expect(homeIntakeNote(42, 96, at(2026, 11, 18, 18, 12), at(2026, 11, 18, 19, 0))).toBe('42 of 96 oz · updated 6:12 PM');
  });
  it('drops the time when nothing is logged, and never goes negative', () => {
    expect(homeIntakeNote(0, 96, null, at(2026, 11, 18, 12, 0))).toBe('0 of 96 oz');
    expect(homeIntakeNote(-5, 96, null, at(2026, 11, 18, 12, 0))).toBe('0 of 96 oz');
  });
  it('shows a total above the target as it is', () => {
    expect(homeIntakeNote(262, 96, null, at(2026, 11, 18, 12, 0))).toBe('262 of 96 oz');
  });
});

describe('HydroState ring', () => {
  it('shows Collecting and no number with limited evidence — never a 0', () => {
    for (const e of ['pending', 'building'] as const) {
      expect(homeRing(e, 0)).toEqual({ progress: 0, value: '—', label: 'Collecting' });
    }
  });
  it('shows the engine score once there is evidence, kept inside 0–100', () => {
    expect(homeRing('ready', 44)).toEqual({ progress: 0.44, value: '44', label: 'HydroState' });
    expect(homeRing('ready', 140).value).toBe('100');
    expect(homeRing('ready', Number.NaN).label).toBe('Collecting');
  });
});

describe('the Home layout is presentation only', () => {
  const view = readFileSync(join(__dirname, '..', 'cinematic', 'HomeCinematic.tsx'), 'utf8');
  const container = readFileSync(join(__dirname, '..', 'cinematic', 'HomeCinematicContainer.tsx'), 'utf8');
  it('reads no store and logs nothing itself', () => {
    expect(view).not.toMatch(/useAppStore|useUserSlice|logIntake|calculateScore/);
    expect(container).not.toMatch(/logIntake|calculateScore/);
  });
  it('uses no red except the mark and the ring end dot, and no sample copy', () => {
    expect(view).not.toMatch(/af\.red(Text)?\b/);
    expect(view + container).not.toMatch(/Julius|Investor meeting|Team dinner|Carbone|Sample data/);
  });
  it('the primary action is warm white with black text', () => {
    expect(view).toContain('backgroundColor: af.primaryFill');
    expect(view).toContain('color: af.onPrimaryFill');
  });
});

describe('the internal Home, as in Founder demo v7.1', () => {
  const screen = readFileSync(join(__dirname, '..', '..', 'editorial', 'home', 'EditorialHomeScreen.tsx'), 'utf8');
  const cinematic = screen.slice(screen.indexOf('<HomeCinematicContainer'), screen.indexOf('</HomeCinematicContainer>'));
  it('draws no store-build Travel card, Concierge entry or quiet list under the panel', () => {
    expect(cinematic).not.toContain('<TravelHomeCard');
    expect(cinematic).not.toContain('<ConciergeEntryCard');
    expect(cinematic).not.toContain('<HomeQuietList');
  });
  it('keeps the offline notice and the Social control, which only appear when they apply', () => {
    expect(cinematic).toContain('<AFOfflineBanner');
    expect(cinematic).toContain('<SocialModeIndicator');
  });
  it('keeps the confidence statement, inside "Why?"', () => {
    expect(cinematic).toContain("t('home.v2.confidence_chip', { rating: confidence.chip.label })");
    expect(cinematic).not.toContain('confidenceLine=');
  });
});

describe('v7.1 Home layout laws (slice S1)', () => {
  const view = readFileSync(join(__dirname, '..', 'cinematic', 'HomeCinematic.tsx'), 'utf8');
  const container = readFileSync(join(__dirname, '..', 'cinematic', 'HomeCinematicContainer.tsx'), 'utf8');
  const travel = readFileSync(join(__dirname, '..', 'cinematic', 'HomeTravelCard.tsx'), 'utf8');
  const screen = readFileSync(join(__dirname, '..', '..', 'editorial', 'home', 'EditorialHomeScreen.tsx'), 'utf8');
  it('the status line stays off Home; the date and clock line is back (app prototype, 2026-12-13)', () => {
    expect(view).not.toContain('statusLine');
    expect(view).toContain('props.dateClock');
    expect(container).toContain('dateClock={homeDateClockLine(props.now)}');
  });
  it('the Travel card shows only for an active trip, opens Travel, and claims no live status', () => {
    expect(container).toContain('<HomeTravelCard now={props.now} />');
    expect(travel).toMatch(/query\.isPending \|\| query\.isError \|\| !journey \|\| journey\.completedAt\) return null/);
    expect(travel).toContain("router.push('/travel-intelligence'");
    expect(travel.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')).not.toMatch(/On time|Delayed|source=/);
  });
  it('the hero button opens the Moment itself, or One Breath for a first plan', () => {
    expect(container).toContain("hero.target === 'moment' && hero.momentId ? (openMoment(hero.momentId) as never) : '/one-breath'");
    expect(container).toContain("'/one-breath'");
  });
  it('the internal Home carries the Profile chip and its one-time tip', () => {
    expect(screen).toContain('<AFProfileChip');
    expect(screen).toContain('<AFCoachTip');
    expect(screen).toContain('markHomeProfileTipSeen');
  });
  it('the tip names only what Profile really has today (no photo upload, no worlds yet)', () => {
    const en = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'locales', 'en.json'), 'utf8'));
    expect(en.home.v71.profile_tip_body).not.toMatch(/photo|world/i);
  });
  it('no demo sample copy reaches the screen', () => {
    expect(view + container + travel).not.toMatch(/Ironwood|Northline|Julius|Try my opening|FLL|LGA|SAMPLE RULES/);
  });
});

describe('the top of Home, from the app prototype (2026-12-13)', () => {
  const now = new Date(2026, 11, 12, 6, 45);
  it('the date and clock line', async () => {
    const { homeDateClockLine } = await import('../cinematic/homeCinematicLogic');
    expect(homeDateClockLine(now)).toBe('Sat · Dec 12 · 6:45 AM');
  });
  it('weather: nothing without a reading, both units, no made-up city, sample only for a demo reading', async () => {
    const { homeWeather } = await import('../cinematic/homeCinematicLogic');
    expect(homeWeather(null, 'F')).toBeNull();
    expect(homeWeather({ city: 'Austin', tempF: Number.NaN, condition: 'clear', source: 'live' }, 'F')).toBeNull();
    expect(homeWeather({ city: 'Austin', tempF: 74, condition: 'clear', source: 'live' }, 'F')).toEqual({ temp: '74°F', rest: 'Austin · Clear', sample: false });
    expect(homeWeather({ city: 'Austin', tempF: 74, condition: 'storm', source: 'live' }, 'C')).toEqual({ temp: '23°C', rest: 'Austin · Storms', sample: false });
    expect(homeWeather({ city: 'Your area', tempF: 50, condition: 'rain', source: 'live' }, 'F')!.rest).toBe('Rain');
    expect(homeWeather({ city: 'Miami', tempF: 86, condition: 'humid', source: 'mock' }, 'F')!.sample).toBe(true);
  });
  it('counts only Moments that start today', async () => {
    const { homeMomentsToday } = await import('../cinematic/homeCinematicLogic');
    const at = (d: number, h: number) => ({ startAtIso: new Date(2026, 11, d, h).toISOString() });
    expect(homeMomentsToday([at(12, 7), at(12, 19), at(13, 7), at(11, 23), { startAtIso: 'nope' }], now)).toBe(2);
    expect(homeMomentsToday([], now)).toBe(0);
  });
  it('the reveal states only facts it has', async () => {
    const { homeReveal } = await import('../cinematic/homeCinematicLogic');
    expect(homeReveal(null, 0)).toEqual({ lines: [], closing: 'Ready when you are' });
    expect(homeReveal(null, 1)).toEqual({ lines: ['1 Moment today'], closing: 'Your day is ready' });
    expect(homeReveal({ temp: '74°F', rest: 'Austin · Clear', sample: false }, 4)).toEqual({
      lines: ['Austin · Clear · 74°F', '4 Moments today'],
      closing: 'Your day is ready',
    });
  });
  it('Home asks for no location permission: it reads the service that only checks', () => {
    const { readFileSync } = require('node:fs') as typeof import('node:fs');
    const { join } = require('node:path') as typeof import('node:path');
    const hook = readFileSync(join(__dirname, '..', '..', '..', 'hooks', 'useHomeWeather.ts'), 'utf8');
    const service = readFileSync(join(__dirname, '..', '..', '..', 'services', 'cityClimateService.ts'), 'utf8');
    expect(hook).toContain("from '@/services/cityClimateService'");
    expect(hook).not.toMatch(/requestForegroundPermissionsAsync|expo-location/);
    expect(service).not.toContain('requestForegroundPermissionsAsync');
  });
});

describe('the second Home slice (app prototype, 2026-12-13)', () => {
  const at = (h: number) => new Date(2026, 11, 12, h, 0);
  it('the sky follows the clock and a real reading only', async () => {
    const { homeSkyMode, HOME_SKY_TINT } = await import('../cinematic/homeCinematicLogic');
    expect(homeSkyMode(at(7))).toBe('sun');
    expect(homeSkyMode(at(13))).toBe('sun');
    expect(homeSkyMode(at(18))).toBe('dusk');
    expect(homeSkyMode(at(22))).toBe('night');
    expect(homeSkyMode(at(3))).toBe('night');
    expect(homeSkyMode(at(13), { condition: 'clear', tempF: 95 })).toBe('heat');
    expect(homeSkyMode(at(8), { condition: 'clear', tempF: 95 })).toBe('sun');
    expect(homeSkyMode(at(13), { condition: 'cloudy', tempF: 60 })).toBe('cloud');
    expect(homeSkyMode(at(22), { condition: 'storm', tempF: 60 })).toBe('rain');
    expect(homeSkyMode(at(13), { condition: 'rain', tempF: 95 })).toBe('rain');
    expect(Object.keys(HOME_SKY_TINT).sort()).toEqual(['cloud', 'dusk', 'heat', 'night', 'rain', 'sun']);
  });
  it('the body card lists only readings that exist, and none means no rows', async () => {
    const { homeBodyRows, homeBodySource } = await import('../cinematic/homeCinematicLogic');
    expect(homeBodyRows({})).toEqual([]);
    expect(homeBodyRows({ sleepHours: null, restingHeartRate: 0, hrvMs: Number.NaN, stepsToday: -4 })).toEqual([]);
    expect(homeBodyRows({ sleepHours: 5.7, restingHeartRate: 58.4, hrvMs: 47.6, stepsToday: 9410 })).toEqual([
      { key: 'sleep', name: 'Sleep last night', value: '5h 42m' },
      { key: 'heart', name: 'Resting heart rate', value: '58 bpm' },
      { key: 'hrv', name: 'Heart rate variability', value: '48 ms' },
      { key: 'steps', name: 'Steps today', value: '9,410' },
    ]);
    expect(homeBodySource(undefined, 1, new Date(2026, 11, 12, 9, 0))).toBe('');
    expect(homeBodySource('Apple Health', null, new Date(2026, 11, 12, 9, 0))).toBe('Apple Health');
    expect(homeBodySource('Apple Health', new Date(2026, 11, 12, 6, 42).getTime(), new Date(2026, 11, 12, 9, 0))).toBe('Apple Health · synced 6:42 AM');
  });
  it('the Scan row offers only scans the build has', async () => {
    const { homeScanTiles, HOME_WEEK_CARD } = await import('../cinematic/homeCinematicLogic');
    expect(homeScanTiles({ skin: false }).map((t) => [t.key, t.route])).toEqual([['scan', '/scan']]);
    expect(homeScanTiles({ skin: true }).map((t) => [t.key, t.route])).toEqual([['skin', '/skinia'], ['scan', '/scan']]);
    expect(JSON.stringify(HOME_WEEK_CARD)).not.toMatch(/Replay|one minute|Eye|Lab/);
  });
  it('the new cards carry no sample data, no baseline claims and no status colour', () => {
    const { readFileSync } = require('node:fs') as typeof import('node:fs');
    const { join } = require('node:path') as typeof import('node:path');
    const dir = join(__dirname, '..', 'cinematic');
    const cards = readFileSync(join(dir, 'HomeBelowCards.tsx'), 'utf8');
    const logic = readFileSync(join(dir, 'homeCinematicLogic.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(cards + logic).not.toMatch(/SAMPLE DATA|Short night|steady heart|your usual|Eye Check|Lab history/i);
    expect(cards).not.toMatch(/af\.(red|green|amber|cyan)\b/);
    const container = readFileSync(join(dir, 'HomeCinematicContainer.tsx'), 'utf8');
    expect(container).toContain("router.push('/weekly-report')");
    expect(container).toContain('props.weekAvailable ?');
    expect(container).toContain('hasHeroPhoto && !props.fixtureMoments ? <HomeSky');
    // The weekly card borrows no other screen's photograph (Brandon, 2026-11-19).
    expect(container).not.toContain('REPLAY_SCENE');
  });
});
