/**
 * scanKit — S2-8b: the Scan screen's presentational layer, extracted from
 * `HydrationScanScreenV2.tsx` (stage-2 analog of `profileKit.tsx`).
 *
 * ONE-WAY RULE: the screen imports from this kit; this kit must never import
 * from the screen (pinned by `scanKitS28b.test.ts`).
 *
 * The helpers and the stylesheet are byte-moved from the screen. The single
 * deliberate transform in the move: the 25 hand-written `'Inter_*'` family
 * string literals become `Typography.fonts.*` tokens — the token VALUES are
 * these exact strings (theme/typography.ts), so the rendered output is
 * unchanged and the family source of truth is single again (S2-4 precedent).
 *
 * BLACK ISSUE (PR 5, 2026-10): this sheet is re-pointed to the `af.*` / `afType`
 * tokens for the HydroScan reference frame (viewfinder plate, DETECTED card,
 * hairline rows, full-width CTA). The old 9-14px tracked-micro dialect is
 * gone: tracked mono content sits on `afType.eyebrow` (11pt) and the screen
 * appends `useAFEyebrowType()` so tracking yields at large Dynamic Type.
 * Presentation only — no scanner, catalog, consent, analytics or flag change.
 */
import React from 'react';
import { StyleSheet, View, Text, Pressable } from 'react-native';
import { Icon } from '@/components/Icon';
import { af, afAlpha, afType, afLayout, withAlpha, Typography } from '@/theme';
import { useAFEyebrowType } from '@/hooks/useAFEyebrowType';

export function verdictColor(v: string): string {
  switch (v) {
    case 'optimal': return af.green;
    case 'strong': return af.green;
    case 'acceptable': return af.amber;
    case 'suboptimal': return af.red;
    case 'avoid': return af.red;
    default: return af.textTertiary;
  }
}

export function impactColor(level: string): string {
  switch (level) {
    case 'HIGH_SUPPORT': return af.green;
    case 'NEUTRAL': return af.cyan;
    case 'MODERATE_IMPACT': return af.amber;
    case 'HIGH_IMPACT': return af.red;
    default: return af.textTertiary;
  }
}

// af.red (#C1281B) is a fill/border color — it measures ~3.3:1 as TEXT on
// these dark surfaces, under the 4.5:1 AA floor. verdictColor/impactColor
// above are shared with dot backgroundColor (fills are fine at af.red);
// this wrapper is for the two Text usages only, swapping to af.redText
// (~5:1, AA-verified) without touching the dot fill color.
export function toTextSafeColor(color: string): string {
  return color === af.red ? af.redText : color;
}

export function formatRelativeTime(iso: string, t: (k: string, o?: Record<string, unknown>) => string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '';
  const diff = Date.now() - parsed;
  const m = Math.floor(diff / 60000);
  if (m < 1) return t('hydroScan2.v2.time_just_now');
  if (m < 60) return t('hydroScan2.v2.time_m_ago', { m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('hydroScan2.v2.time_h_ago', { h });
  const d = Math.floor(h / 24);
  return t('hydroScan2.v2.time_d_ago', { d });
}

/**
 * "SUN · SEP 13" — the return-row day stamp (weekday · month day), uppercase.
 * Pure over (now, locale); falls back to en-US if the locale is rejected.
 */
export function formatScanDay(nowMs: number, locale: string): string {
  const d = new Date(nowMs);
  const fmt = (loc: string): string => {
    const weekday = d.toLocaleDateString(loc, { weekday: 'short' });
    const monthDay = d.toLocaleDateString(loc, { month: 'short', day: 'numeric' });
    return `${weekday} \u00b7 ${monthDay}`;
  };
  let out: string;
  try {
    out = fmt(locale);
  } catch {
    out = fmt('en-US');
  }
  return out.replace(/,/g, '').toUpperCase();
}

/**
 * ScanRow — a hairline-separated action row: mono caps title left, mono meta
 * and a chevron right. Mounted only for actions that exist today (manual add,
 * hydration check, other ways to log). Meta wraps rather than clips at large
 * Dynamic Type; the whole row is one 48pt+ button whose spoken label is the
 * composed sentence.
 */
export function ScanRow({
  title,
  meta,
  onPress,
  testID,
}: {
  title: string;
  meta?: string;
  onPress: () => void;
  testID?: string;
}) {
  const eyebrowType = useAFEyebrowType();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={meta ? `${title}, ${meta}` : title}
      testID={testID}
      style={({ pressed }) => [styles.scanRow, pressed && styles.scanRowPressed]}
    >
      <Text style={[styles.scanRowTitle, eyebrowType]}>{title.toUpperCase()}</Text>
      {meta ? <Text style={[styles.scanRowMeta, eyebrowType]}>{meta.toUpperCase()}</Text> : null}
      <Icon name="chevron-right" size={14} color={af.textTertiary} />
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: af.canvas },
  flashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: af.green,
  },
  stack: { gap: 20 },

  // ── Masthead block: return row + breadcrumb over one hairline ────────────
  headBlock: {
    borderBottomWidth: 1, borderBottomColor: af.divider,
    paddingBottom: 12, gap: 2,
  },
  returnRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    minHeight: 44, alignSelf: 'flex-start',
  },
  returnText: { ...afType.eyebrow, color: af.textSecondary, flexShrink: 1 },
  statementRow: {
    flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between',
    flexWrap: 'wrap', columnGap: 12, rowGap: 4,
  },
  statement: { ...afType.title1, color: af.textPrimary },
  readerMeta: { ...afType.eyebrow, color: af.textSecondary, flexShrink: 1, textAlign: 'right', marginBottom: 6 },

  // ── Viewfinder plate ─────────────────────────────────────────────────────
  viewfinder: {
    minHeight: 196, borderRadius: 2,
    backgroundColor: af.canvasFocused, borderWidth: 1, borderColor: af.border,
    paddingHorizontal: 16, paddingVertical: 16, gap: 10,
    justifyContent: 'space-between', overflow: 'hidden',
  },
  plateHead: { alignItems: 'center', gap: 4 },
  platePoint: { ...afType.eyebrow, color: af.textPrimary, textAlign: 'center' },
  plateClaim: { ...afType.eyebrow, color: af.textSecondary, textAlign: 'center' },
  scanZone: { minHeight: 64, alignItems: 'center', justifyContent: 'center' },
  // Static (Wave-5: nothing on this surface pulses). Fill, not text: af.red.
  scanGlow: {
    position: 'absolute', left: 0, right: 0, height: 10,
    backgroundColor: withAlpha(af.red, afAlpha.a24),
  },
  scanLine: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: af.red },
  scanGlyph: { padding: 6, backgroundColor: af.canvasFocused },
  codeDigits: { ...afType.eyebrow, color: af.textSecondary, textAlign: 'center' },
  plateFoot: { gap: 6 },
  plateCaption: { ...afType.eyebrow, color: af.textSecondary, textAlign: 'center' },
  plateFootRow: {
    flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap',
    columnGap: 12, rowGap: 2,
  },
  plateLocked: { ...afType.eyebrow, color: af.redText },
  plateKind: { ...afType.eyebrow, color: af.textSecondary },
  corner: { position: 'absolute', width: 22, height: 22, borderColor: af.red, borderWidth: 2 },
  cornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0 },
  cornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0 },
  cornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0 },
  cornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0 },

  // ── DETECTED card ────────────────────────────────────────────────────────
  detectedEyebrow: { ...afType.eyebrow, color: af.redText },
  detectedName: { ...afType.title3, color: af.textPrimary, marginTop: 6 },
  detectedLine: { ...afType.eyebrow, color: af.textSecondary, marginTop: 8 },

  privacyBody: { ...afType.secondary, color: af.textSecondary },
  readSection: { gap: 14 },

  // ── Hairline action rows ─────────────────────────────────────────────────
  rows: { borderTopWidth: 1, borderTopColor: af.divider },
  scanRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    minHeight: 52, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: af.divider,
  },
  scanRowPressed: { backgroundColor: af.surfacePressed },
  scanRowTitle: { ...afType.eyebrow, color: af.textPrimary, flex: 1 },
  scanRowMeta: { ...afType.eyebrow, color: af.textSecondary, flexShrink: 1, maxWidth: '55%', textAlign: 'right' },

  historyCard: {
    padding: 14,
    borderRadius: afLayout.radiusCard,
    borderWidth: 1,
    borderColor: af.border,
    backgroundColor: af.surface,
    gap: 10,
  },
  historyHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  historyHeaderText: { ...afType.eyebrow, flex: 1, color: af.textSecondary },
  historySync: { ...afType.eyebrow, color: af.green },
  historyAdvisory: { ...afType.eyebrow, color: af.textSecondary },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  historyDot: { width: 6, height: 6, borderRadius: 3 },
  historyTitle: { ...afType.caption, color: af.textPrimary, fontFamily: Typography.fonts.semibold },
  historyMeta: { ...afType.caption, color: af.textTertiary, marginTop: 2 },
  historyVerdict: { ...afType.eyebrow },

  trayCard: {
    // S2-14b: the card's own min-content (row of pills, picker text) must
    // never push it past the scroll container — clamp it so the wrapping
    // rules below actually bind against the screen width.
    maxWidth: '100%',
    backgroundColor: af.surface,
    borderRadius: afLayout.radiusCard, borderWidth: 1, borderColor: af.border,
    padding: 14, gap: 10,
  },
  trayHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  trayHeaderText: { ...afType.eyebrow, color: af.textSecondary },
  trayChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 10, paddingVertical: 7,
    borderRadius: afLayout.radiusPill, borderWidth: 1, borderColor: af.border,
    backgroundColor: af.surface,
  },
  chipText: { fontSize: 11, fontFamily: Typography.fonts.semibold, color: af.textPrimary },
  tabRow: {
    flexDirection: 'row', gap: 6,
    // S2-14b: at accessibility type sizes the pills outgrow the tray width —
    // wrap instead of pushing an option off-screen. Single-line (and
    // byte-identical) at normal sizes; both options stay fully visible and
    // tappable at every size.
    flexWrap: 'wrap',
    maxWidth: '100%',
    padding: 3,
    borderRadius: afLayout.radiusPill,
    backgroundColor: af.surface,
    alignSelf: 'flex-start',
  },
  tabPill: {
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: afLayout.radiusPill,
  },
  tabPillActive: {
    backgroundColor: af.red,
    borderWidth: 1, borderColor: af.red,
  },
  tabPillText: {
    fontSize: 11, fontFamily: Typography.fonts.semibold,
    color: af.textSecondary, letterSpacing: 0.4,
  },
  tabPillTextActive: {
    color: af.onRed,
  },
  pickerCta: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 8,
    borderRadius: afLayout.radiusPill, borderWidth: 1,
    borderColor: af.border,
    backgroundColor: af.surfaceRaised,
    alignSelf: 'flex-start',
  },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: withAlpha(af.canvas, afAlpha.a67),
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: af.surface,
    borderTopLeftRadius: afLayout.radiusHero, borderTopRightRadius: afLayout.radiusHero,
    borderWidth: 1, borderColor: af.divider,
    paddingHorizontal: 16, paddingTop: 16, paddingBottom: 28,
  },
  pickerHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: af.divider,
    marginBottom: 4,
  },
  pickerTitle: {
    ...afType.eyebrow,
    color: af.textPrimary,
    textTransform: 'uppercase',
  },
  pickerRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 14, paddingHorizontal: 6,
    borderBottomWidth: 1, borderBottomColor: af.divider,
  },
  pickerRowText: {
    flex: 1,
    fontFamily: Typography.fonts.semibold,
    fontSize: 13,
    color: af.textPrimary,
  },

  manualBlock: { gap: 8 },
  manualLabel: { ...afType.eyebrow, color: af.textSecondary },
  manualRow: { flexDirection: 'row', gap: 8 },
  manualInput: {
    minHeight: 44,
    flex: 1, borderRadius: afLayout.radiusButton,
    paddingHorizontal: 12, color: af.textPrimary,
    backgroundColor: af.surface,
    borderWidth: 1, borderColor: af.border,
    fontFamily: Typography.fonts.medium, fontSize: 15,
  },
  manualBtn: {
    minWidth: 44, minHeight: 44,
    width: 44, height: 44, borderRadius: afLayout.radiusButton,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: af.surface,
    borderWidth: 1, borderColor: af.border,
  },

  errorCard: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: withAlpha(af.amber, afAlpha.a08),
    borderColor: withAlpha(af.amber, afAlpha.a34),
    borderWidth: 1, borderRadius: afLayout.radiusCard, padding: 12,
  },
  errorText: { ...afType.caption, fontFamily: Typography.fonts.medium, color: af.textPrimary, flex: 1 },

  recoveryStrip: {
    alignSelf: 'stretch', maxWidth: '100%',
    marginTop: 4, paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 999, borderWidth: StyleSheet.hairlineWidth,
    borderColor: af.divider,
    backgroundColor: withAlpha(af.textPrimary, 0.02),
  },
  recoveryStripText: { ...afType.eyebrow, color: af.textSecondary, flexShrink: 1 },

  emptyTitle: { ...afType.bodyStrong, color: af.textPrimary, marginTop: 4, textAlign: 'center' },
  emptyHint: { ...afType.caption, color: af.textSecondary, textAlign: 'center' },
  emptyBody: { alignItems: 'center', gap: 6, paddingVertical: 6 },
  scanDisclaimer: {
    ...afType.caption,
    color: af.textTertiary, textAlign: 'center',
    marginTop: 4, marginBottom: 6,
    paddingHorizontal: 8,
  },
});
