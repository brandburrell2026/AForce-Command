/** Moments tab wording — real Moments only. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMomentDone, isMomentLive, momentsModel, momentWhenShort, MOMENTS_EMPTY_HERO } from '../cinematic/momentsCinematicLogic';
import type { Moment } from '@/types/moments';

const at = (d: number, h = 0, mi = 0) => new Date(2026, 10, d, h, mi);
const iso = (d: Date) => d.toISOString();
const now = at(18, 19);
const sealed = { version: 1, context: 'one_breath', transactionId: 't', reviewedAtIso: 'x', sealedAtIso: iso(at(18, 9)) } as NonNullable<Moment['preparation']>;
const m = (id: string, start: Date, over: Partial<Moment> = {}): Moment =>
  ({ id, source: 'manual', title: `Moment ${id}`, type: 'work', importance: 'high', startAtIso: iso(start), createdAtIso: iso(at(17)), ...over }) as Moment;

describe('when line', () => {
  it('uses Today, Tomorrow, a short weekday, then a date', () => {
    expect(momentWhenShort(iso(at(18, 20, 30)), now)).toBe('Today · 8:30 PM');
    expect(momentWhenShort(iso(at(19, 10)), now)).toBe('Tomorrow · 10:00 AM');
    expect(momentWhenShort(iso(at(21, 15)), now)).toBe('Sat · 3:00 PM');
    expect(momentWhenShort(iso(at(16, 7)), now)).toBe('Mon · 7:00 AM');
    expect(momentWhenShort(iso(new Date(2026, 11, 4, 9)), now)).toBe('Dec 4 · 9:00 AM');
  });
});

describe('moments model', () => {
  const upcomingPlan = m('a', at(19, 10));
  const upcomingSealed = m('b', at(21, 15), { preparation: sealed });
  const live = m('c', at(18, 18), { preparation: sealed });
  const replayReady = m('d', at(17, 19), { preparation: { ...sealed, returnedAtIso: iso(at(17, 23)) } });
  const replayDone = m('e', at(16, 7), { preparation: { ...sealed, returnedAtIso: iso(at(16, 9)), replay: 'yes' } });
  const cancelled = m('f', at(15, 7), { preparation: { ...sealed, cancelledAtIso: iso(at(15, 6)) } });

  it('with nothing planned there is no hero and both lists are empty', () => {
    expect(momentsModel([], now, 'Private')).toEqual({ hero: null, upcoming: [], done: [] });
    expect(MOMENTS_EMPTY_HERO.title).toBe('Your first Moment');
  });

  it('the hero is the next Moment, or the live one when there is one', () => {
    expect(momentsModel([upcomingSealed, upcomingPlan], now, 'P').hero).toEqual({
      eyebrow: 'Next · Tomorrow · 10:00 AM', title: 'Moment a', sub: 'Not prepared yet',
    });
    expect(momentsModel([upcomingPlan, live], now, 'P').hero).toMatchObject({ eyebrow: 'Now · Today · 6:00 PM', sub: 'Sealed' });
    expect(isMomentLive(live, now)).toBe(true);
  });

  it('upcoming rows say when, and "· Sealed" once sealed (v7.1 S5)', () => {
    const { upcoming } = momentsModel([upcomingSealed, upcomingPlan], now, 'P');
    expect(upcoming).toEqual([
      { id: 'a', title: 'Moment a', sub: 'Tomorrow · 10:00 AM', pill: 'Plan', sealed: false },
      { id: 'b', title: 'Moment b', sub: 'Sat · 3:00 PM · Sealed', pill: 'Sealed', sealed: true },
    ]);
  });

  it('done rows are newest first and say where the Replay stands', () => {
    const { done } = momentsModel([replayDone, cancelled, replayReady], now, 'P');
    expect(done.map((r) => [r.id, r.sub.split(' · ').pop(), r.pill])).toEqual([
      ['d', 'Replay ready', null],
      ['e', 'Replay done', 'Done'],
      ['f', 'Cancelled', null],
    ]);
    expect(isMomentDone(replayReady)).toBe(true);
  });

  it('a skipped Replay says so and is not marked done', () => {
    const skipped = { ...replayReady, preparation: { ...replayReady.preparation!, replay: 'skipped' as const } };
    const { done } = momentsModel([skipped], now, 'P');
    expect(done[0]!.sub.split(' · ').pop()).toBe('Replay skipped');
    expect(done[0]!.pill).toBeNull();
  });

  it('a live Moment is not listed as upcoming or done', () => {
    const model = momentsModel([live], now, 'P');
    expect(model.upcoming).toEqual([]);
    expect(model.done).toEqual([]);
  });

  it('never shows the title of a private event', () => {
    const model = momentsModel([m('z', at(19, 10), { masked: true })], now, 'Private event');
    expect(model.hero!.title).toBe('Private event');
    expect(model.upcoming[0]!.title).toBe('Private event');
  });
});

describe('the Moments layout is presentation only', () => {
  const view = readFileSync(join(__dirname, '..', 'cinematic', 'MomentsCinematic.tsx'), 'utf8');
  it('reads no store, uses red only for the sealed dot, and no sample copy', () => {
    expect(view).not.toMatch(/useMomentsStore|useMomentsData|commitReviewedMoment/);
    // v7.1 S5: sealed is the Lock-In state; its dot is the one red mark.
    expect(view.match(/af\.red(Text)?\b/g)).toHaveLength(1);
    expect(view).toContain("sealedDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: af.red");
    // No worlds strip, no hero, no Plan button outside the empty card (Brandon, 2026-11-29).
    expect(view).not.toMatch(/AFWorldsStrip|WorldPhotoImage|testID="moments-hero"/);
    expect(view.match(/testID="moments-plan"/g)).toHaveLength(1);
    expect(view).not.toMatch(/Pickleball|Investor meeting|CityPickle|Sample data/);
  });
  it('the primary action is warm white with black text', () => {
    expect(view).toContain('backgroundColor: af.primaryFill');
    expect(view).toContain('color: af.onPrimaryFill');
  });
});
