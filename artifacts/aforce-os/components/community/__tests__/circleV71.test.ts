/**
 * Circles in the Founder demo v7.1 layout (slice S6, docs/visual-parity/v7-1):
 * shared-with-you cards say only what a share carries, and the sharing line
 * is the true one.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sharedMomentCards } from '../circleV71Logic';

const SCREEN = readFileSync(join(__dirname, '..', 'CircleScreenV4.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

const now = new Date(2026, 10, 29, 15, 0);
const share = (id: string, sourceUserId: string, startsAt: Date, title = 'Team dinner') => ({
  id,
  sourceUserId,
  recipientUserId: 'me',
  momentId: `m-${id}`,
  title,
  startsAt: startsAt.toISOString(),
  sharedAt: new Date(2026, 10, 29, 9, 0).toISOString(),
});
const members = [{ userId: 'u1', name: 'Jordan' }, { userId: 'u2', name: 'Ana' }];

describe('shared-with-you cards', () => {
  it('title, when, and who shared it, soonest first', () => {
    const cards = sharedMomentCards(
      [share('b', 'u2', new Date(2026, 11, 1, 9, 0), 'Run club'), share('a', 'u1', new Date(2026, 10, 29, 19, 30))],
      members,
      now,
    );
    expect(cards).toEqual([
      { id: 'a', title: 'Team dinner', sub: 'Today · 7:30 PM · from Jordan' },
      { id: 'b', title: 'Run club', sub: 'Tue · 9:00 AM · from Ana' },
    ]);
  });
  it('drops a share from someone no longer in your Circle, and anything before today', () => {
    const cards = sharedMomentCards(
      [share('x', 'gone', new Date(2026, 10, 29, 19, 0)), share('y', 'u1', new Date(2026, 10, 28, 19, 0)), { ...share('z', 'u1', now), startsAt: 'bad' }],
      members,
      now,
    );
    expect(cards).toEqual([]);
  });
  it('claims nothing a share does not carry: no venue, no counts', () => {
    const [card] = sharedMomentCards([share('a', 'u1', new Date(2026, 10, 29, 19, 30))], members, now);
    expect(card.sub).not.toMatch(/at the table|ready|venue/i);
  });
});

describe('the sharing line', () => {
  it('names exactly what a share carries and never "Made it back"', () => {
    expect(SCREEN).toContain('your name, and the title and time of each Moment you choose to share');
    expect(SCREEN).not.toMatch(/Made it back/);
    // The service sends only those fields.
    const service = readFileSync(join(__dirname, '..', '..', '..', 'services', 'circleMomentSharingService.ts'), 'utf8');
    const post = service.slice(service.indexOf("'POST', '/moment-shares'"), service.indexOf('}),', service.indexOf("'POST', '/moment-shares'")));
    expect(post).toMatch(/memberUserId,\s*momentId: moment\.id,\s*title: moment\.title,\s*startsAt: moment\.startAtIso,/);
  });
});

describe('wiring', () => {
  const panel = readFileSync(join(__dirname, '..', 'CircleMembersPanel.tsx'), 'utf8');
  const screen = readFileSync(join(__dirname, '..', 'CircleScreenV4.tsx'), 'utf8');
  it('the panel keeps the shares it already reads and draws the cards only in the demo layout', () => {
    expect(panel).toContain("setIncomingShares(Array.isArray(res?.shares) ? res.shares : []);");
    expect(panel).toMatch(/\{demo\s*\?\s*sharedMomentCards\(incomingShares, members, new Date\(\)\)\.map\(\(card\) => <CircleSharedCard/);
    const card = readFileSync(join(__dirname, '..', 'CircleSharedCard.tsx'), 'utf8');
    expect(card).toContain('color: af.blueText');
    expect(card).not.toMatch(/af\.red(Text)?\b/);
  });
  it('the shared cards lead: they come before your people in the panel', () => {
    expect(panel.indexOf('<CircleSharedCard')).toBeLessThan(panel.indexOf('YOUR CIRCLE · '));
  });
  it('the screen draws no photo header, status line or Start a Moment button', () => {
    const code = screen.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/WorldPhotoHero|WorldPhotoGap|homeStatusLine|Start a Moment|\/one-breath/);
  });
});
