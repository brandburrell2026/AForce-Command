/**
 * Circles tab, laid out as the approved prototype: mark + "Circles" and the
 * member photo, "Your people. Your Moments.", the status line, "Start a
 * Moment" / "Invite someone", people, pending, one privacy card.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const screen = readFileSync(join(__dirname, '..', 'CircleScreenV4.tsx'), 'utf8');
const panel = readFileSync(join(__dirname, '..', 'CircleMembersPanel.tsx'), 'utf8');

const logic = readFileSync(join(__dirname, '..', 'circleV71Logic.ts'), 'utf8');

describe('Circles tab (prototype layout)', () => {
  // v7.1 S6 (Brandon, 2026-11-29): the demo's title and line; no photo header,
  // status line or "Start a Moment" (the Breath orb plans).
  it('uses the v7.1 title and line, and no photo header or status line', () => {
    expect(screen).toContain('{CIRCLES_TITLE}');
    expect(logic).toContain("export const CIRCLES_LINE = 'Prepare together. Make it back together.';");
    expect(screen).not.toMatch(/WorldPhotoHero|homeStatusLine|CIRCLE \/ YOUR PEOPLE/);
  });

  it('has one action, Invite someone, which opens the invite form', () => {
    expect(screen).not.toContain('accessibilityLabel="Start a Moment"');
    expect(screen).toContain('accessibilityLabel="Invite someone"');
    expect(screen).toContain('inviteOpen={inviteOpen}');
  });

  it('people come before the privacy card', () => {
    expect(screen.indexOf('<CircleMembersPanel')).toBeGreaterThan(-1);
    expect(screen.indexOf('<CircleMembersPanel')).toBeLessThan(screen.indexOf('circle-v4-privacy'));
    expect(screen).toContain('layout="demo"');
  });

  it('keeps the privacy promise word for word, and says exactly what a share carries', () => {
    expect(screen).toContain('PRIVATE BY DEFAULT');
    expect(screen).toContain('Nothing is shared by default.');
    expect(screen).toContain('Scores, HydroState, ranks, streaks, and health data never appear in a Circle.');
    expect(screen).toContain('the title and time of each Moment you choose to share');
    // A share never carries "Made it back" (Brandon, 2026-11-29: the true line).
    expect(logic.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/Made it back/);
  });

  it('uses no red on the screen; error text in the panel stays red', () => {
    expect(screen).not.toMatch(/af\.red(Text)?\b/);
    expect(panel).toMatch(/error: \{ color: af\.redText,/);
  });

  it('the demo layout keeps every control: remove with confirmation, revoke, invite, accept', () => {
    expect(panel).toContain("copy('confirm_remove')");
    expect(panel).toContain("accessibilityLabel={copy('revoke')}");
    expect(panel).toContain('client.invite(name)');
    expect(panel).toContain('client.accept(code, name)');
    // The membership disclosure is still shown in the demo layout.
    expect(panel).toMatch(/demo \? \(\s*<Text style=\{styles\.demoNote\}>/);
  });

  it('shows no leaderboard, score or availability claim', () => {
    // The pilot rule's name (`circleMembershipPilotAvailable`) is code, not copy.
    expect(screen.replace(/circleMembershipPilotAvailable/g, '')).not.toMatch(/leaderboard|Available/);
  });

  it('does not draw the gallery that is not built', () => {
    expect(screen).not.toContain('Your Moments</Text>');
    expect(screen).not.toContain('Private keepsakes');
  });
});

describe('Empty Circle (prototype card)', () => {
  it('shows the card only when there is nobody and no pending invitation', () => {
    expect(panel).toContain(
      "{demo && loaded && !loading && !members.length && !invitations.some((invite) => invite.status === 'pending') ? (",
    );
    expect(panel).toContain('Prepare with the people you trust.');
    expect(panel).toContain('Private by default. Nothing is shared until you confirm it.');
  });

  it('its one action opens the same invite form as the button above', () => {
    expect(panel).toMatch(/onPress=\{onInvite\}[\s\S]{0,200}testID="circle-empty-invite"/);
    expect(screen).toContain('onInvite={() => setInviteOpen(true)}');
  });

  it('promises nothing the app cannot do: no per-Moment or time-limited invite', () => {
    const card = panel.slice(panel.indexOf('circle-empty-card'), panel.indexOf('{!demo && loaded'));
    expect(card).not.toMatch(/for how long|check-in after dinner|to a Moment/);
  });

  it('the older layout keeps its own empty state', () => {
    expect(panel).toContain('{!demo && loaded && !loading && !members.length && (');
    expect(panel).toContain('Start with one person.');
  });
});
