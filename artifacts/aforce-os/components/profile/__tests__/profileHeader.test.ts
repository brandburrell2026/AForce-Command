/** Profile header, laid out as the v7.1 demo. (The pills are gone: Profile is one page.) */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import en from '@/locales/en.json';

const header = readFileSync(join(__dirname, '..', 'ProfileHeader.tsx'), 'utf8');
const screen = readFileSync(join(__dirname, '..', 'ProfileScreenV2.tsx'), 'utf8');

// Restated so it runs without loading React Native.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function memberLine(place: string | null, joinedAt: Date | null): string {
  const where = (place ?? '').trim();
  const since = joinedAt && !Number.isNaN(joinedAt.getTime()) ? `${MONTHS[joinedAt.getMonth()]} ${joinedAt.getFullYear()}` : '';
  if (where && since) return `${where} · member since ${since}`;
  if (since) return `Member since ${since}`;
  return where;
}

describe('Profile header', () => {
  it('writes where and since when, and never invents either', () => {
    expect(memberLine('New York', new Date(2026, 10, 3))).toBe('New York · member since Nov 2026');
    expect(memberLine('', new Date(2026, 10, 3))).toBe('Member since Nov 2026');
    expect(memberLine('New York', null)).toBe('New York');
    expect(memberLine(null, null)).toBe('');
    expect(header).toContain('return `${where} · member since ${since}`;');
  });

  it('has the v7.1 parts: Back, "Profile", a 76pt photo in the chip ring, the name at 28pt, the email', () => {
    expect(header).toContain('>PROFILE</Text>');
    expect(header).toContain('PROFILE_PHOTO_SIZE = 76');
    expect(header).toContain('export const PROFILE_RING_COLORS = [af.red, af.blue] as const;');
    expect(header).toContain('fontSize: 28');
    expect(header).toContain('{p.email ? <Text style={styles.email}');
    // No photo upload and no sign-in method are drawn (D3: nothing behind them).
    expect(header.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/Add photo|Signed in with/);
  });

  it("shows the member's own photo or their initials, never a stand-in", () => {
    expect(header).toContain('p.photoUri.length > 0 && !failed');
    expect(header).toContain('{p.initials}');
  });

  it('uses red only in the photo ring (the same ring as the Home Profile chip)', () => {
    expect(header.match(/af\.red(Text)?\b/g)).toHaveLength(1);
  });
});

describe('Profile screen', () => {
  it('no rank, streak or aura chips', () => {
    expect(screen).not.toMatch(/<IdentityChip/);
  });
  it('every feature that sat above the pills is still on the page (v7.1 S3)', () => {
    expect(screen).toContain('const blocks: Record<string, React.ReactNode> = { identityBlock, gentleEntry, skinIAEntry };');
    expect(screen).toContain('const page = PROFILE_PAGE_ORDER.map((name) => blocks[name]);');
  });
});
