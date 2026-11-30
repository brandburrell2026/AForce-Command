/**
 * AFTag — the small mono label from Founder demo v7.1 ("SAMPLE RULES",
 * "ALWAYS PRIVATE", "◆ RESTRICTED"). Furniture only: it never carries a
 * status colour.
 *
 *   quiet       hairline outline, faint text (sample / fixture notes)
 *   proof       Proof Blue fill at low alpha, light blue text (privacy promises)
 *   restricted  dark chip with a red diamond (licensed workspaces)
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { af, afType, withAlpha } from '@/theme';
import { RESTRICTED_GLYPH, tagText, type AFTagTone } from './v71Logic';

export interface AFTagProps {
  /** Already translated. Shown uppercase. */
  label: string;
  tone?: AFTagTone;
  testID?: string;
}

export function AFTag({ label, tone = 'quiet', testID }: AFTagProps) {
  const text = tagText(label);
  if (!text) return null;
  return (
    <View style={[styles.base, TONE[tone]]} testID={testID} accessible accessibilityLabel={label}>
      {tone === 'restricted' ? (
        <Text style={styles.diamond} accessibilityElementsHidden importantForAccessibility="no">
          {RESTRICTED_GLYPH}
        </Text>
      ) : null}
      <Text style={[styles.text, { color: TEXT[tone] }]}>{text}</Text>
    </View>
  );
}

const TONE = {
  quiet: { borderColor: af.border, backgroundColor: 'transparent' },
  proof: { borderColor: 'transparent', backgroundColor: withAlpha(af.blue, 0.16) },
  restricted: { borderColor: withAlpha(af.textPrimary, 0.14), backgroundColor: withAlpha(af.canvas, 0.45) },
} as const;

const TEXT: Record<AFTagTone, string> = {
  quiet: af.textTertiary,
  proof: af.blueText,
  restricted: af.textPrimary,
};

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  text: { ...afType.micro, letterSpacing: 1.3 },
  diamond: { ...afType.micro, color: af.redText, letterSpacing: 0 },
});
