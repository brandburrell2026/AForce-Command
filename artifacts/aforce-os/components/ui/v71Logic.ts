/**
 * Pure helpers for the Founder demo v7.1 primitives (docs/visual-parity/v7-1).
 * Kept free of React Native so they run in plain unit tests.
 */

export type AFTagTone = 'quiet' | 'proof' | 'restricted';

/** Tag text is uppercase mono furniture. Blank labels render nothing. */
export function tagText(label: string | null | undefined): string {
  return (label ?? '').trim().toUpperCase();
}

/** The restricted tag leads with a diamond, as in the demo ("◆ RESTRICTED"). */
export const RESTRICTED_GLYPH = '◆';

/**
 * What VoiceOver reads for the Profile chip: the member's name and where it
 * goes, once ("Julius, Profile"). Falls back to the destination alone.
 */
export function profileChipA11yLabel(name: string | null | undefined, profileLabel: string): string {
  const n = (name ?? '').trim();
  return n ? `${n}, ${profileLabel}` : profileLabel;
}

/** The chip shows a first name only, so a long full name never pushes the mark off the row. */
export function chipFirstName(name: string | null | undefined): string {
  const n = (name ?? '').trim();
  if (!n) return '';
  return n.split(/\s+/)[0]!;
}

/** A photo card is one accessible element: its eyebrow, title and sub line in reading order. */
export function photoCardA11yLabel(parts: Array<string | null | undefined>): string {
  return parts.map((p) => (p ?? '').trim()).filter(Boolean).join(', ');
}
