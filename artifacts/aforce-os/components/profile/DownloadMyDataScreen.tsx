/**
 * The "Download my data" screen (SS-04 stage 5): its own full screen, opened
 * over Profile. It says what the file holds and that it is private, and only
 * then prepares it.
 *
 * Presentational: the parent runs the export through `onConfirm`, and this
 * screen shows the outcome it is handed. It never says a file was prepared
 * unless `onConfirm` resolved `handed_over`. It never holds or shows any of
 * the member's data.
 *
 * Every copy line is in `locales/en.json` under `profile.download_data`.
 */
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { af } from '@/theme';
import type { DownloadOutcome } from '@/services/accountExportFile';

type Phase =
  | { readonly kind: 'confirm' }
  | { readonly kind: 'working' }
  | { readonly kind: 'result'; readonly outcome: DownloadOutcome };

export interface DownloadMyDataScreenProps {
  /** Runs the whole export. Must not throw. */
  readonly onConfirm: () => Promise<DownloadOutcome>;
  /** Leave the screen. */
  readonly onClose: () => void;
}

/** The one line shown for each outcome, and whether trying again can help. */
const RESULT: Record<DownloadOutcome['kind'], { readonly copy: string; readonly retry: boolean }> = {
  handed_over: { copy: 'result_handed_over_body', retry: false },
  cannot_share: { copy: 'result_cannot_share', retry: false },
  unavailable: { copy: 'result_unavailable', retry: false },
  rate_limited: { copy: 'result_rate_limited', retry: false },
  signed_out: { copy: 'result_signed_out', retry: false },
  failed: { copy: 'result_failed', retry: true },
  share_failed: { copy: 'result_share_failed', retry: true },
  cleanup_failed: { copy: 'result_cleanup_failed', retry: false },
};

export function DownloadMyDataScreen({ onConfirm, onClose }: DownloadMyDataScreenProps) {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>({ kind: 'confirm' });
  // One export at a time, even if a tap lands before the re-render.
  const inFlight = useRef(false);

  const run = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPhase({ kind: 'working' });
    try {
      setPhase({ kind: 'result', outcome: await onConfirm() });
    } catch {
      setPhase({ kind: 'result', outcome: { kind: 'failed' } });
    } finally {
      inFlight.current = false;
    }
  }, [onConfirm]);

  if (phase.kind === 'result') {
    const result = RESULT[phase.outcome.kind];
    return (
      <View style={[s.root, s.content]} testID="download-data-screen">
        {phase.outcome.kind === 'handed_over' && (
          <Text style={s.title} accessibilityRole="header" testID="download-data-result-title">
            {t('profile.download_data.result_handed_over_title')}
          </Text>
        )}
        <Text style={s.body} accessibilityLiveRegion="polite" testID="download-data-result">
          {t(`profile.download_data.${result.copy}`)}
        </Text>
        {result.retry && (
          <Pressable
            onPress={() => void run()}
            style={s.primary}
            accessibilityRole="button"
            accessibilityLabel={t('profile.download_data.try_again')}
            testID="download-data-retry"
          >
            <Text style={s.primaryText}>{t('profile.download_data.try_again')}</Text>
          </Pressable>
        )}
        <Pressable
          onPress={onClose}
          style={result.retry ? s.secondary : s.primary}
          accessibilityRole="button"
          accessibilityLabel={t('profile.download_data.done')}
          testID="download-data-done"
        >
          <Text style={result.retry ? s.secondaryText : s.primaryText}>{t('profile.download_data.done')}</Text>
        </Pressable>
      </View>
    );
  }

  const working = phase.kind === 'working';
  return (
    <ScrollView style={s.root} contentContainerStyle={s.content} testID="download-data-screen">
      <Text style={s.title} accessibilityRole="header">{t('profile.download_data.title')}</Text>
      <Text style={s.body}>{t('profile.download_data.body')}</Text>
      <Text style={s.body}>{t('profile.download_data.includes')}</Text>
      <Text style={s.body}>{t('profile.download_data.left_out')}</Text>
      <View style={s.notice} accessible accessibilityRole="text" testID="download-data-private">
        <Text style={s.strong}>{t('profile.download_data.private_title')}</Text>
        <Text style={s.body}>{t('profile.download_data.private_body')}</Text>
      </View>

      <Pressable
        onPress={working ? undefined : () => void run()}
        disabled={working}
        style={({ pressed }) => [s.primary, s.row, working && s.off, pressed && { opacity: 0.8 }]}
        accessibilityRole="button"
        accessibilityLabel={t(working ? 'profile.download_data.working' : 'profile.download_data.confirm_button')}
        accessibilityState={{ disabled: working, busy: working }}
        testID="download-data-confirm"
      >
        {working ? (
          <>
            <ActivityIndicator color={af.onPrimaryFill} />
            <Text style={s.primaryText}>{t('profile.download_data.working')}</Text>
          </>
        ) : (
          <Text style={s.primaryText}>{t('profile.download_data.confirm_button')}</Text>
        )}
      </Pressable>
      <Pressable
        onPress={working ? undefined : onClose}
        disabled={working}
        style={s.secondary}
        accessibilityRole="button"
        accessibilityLabel={t('profile.download_data.cancel')}
        accessibilityState={{ disabled: working }}
        testID="download-data-cancel"
      >
        <Text style={s.secondaryText}>{t('profile.download_data.cancel')}</Text>
      </Pressable>
    </ScrollView>
  );
}

// The same measures as DeleteAccountScreen, so the two Account screens match.
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: af.canvas },
  content: { paddingHorizontal: 24, paddingTop: 72, paddingBottom: 48, gap: 14 },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 28, lineHeight: 34, color: af.textPrimary },
  body: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 22, color: af.textSecondary },
  strong: { fontFamily: 'Inter_600SemiBold', fontSize: 15, lineHeight: 22, color: af.textPrimary },
  notice: {
    gap: 6, padding: 16, borderRadius: 20, borderWidth: 1,
    borderColor: af.border, backgroundColor: af.surface,
  },
  primary: {
    minHeight: 52, borderRadius: 999, backgroundColor: af.primaryFill,
    alignItems: 'center', justifyContent: 'center', marginTop: 8,
  },
  row: { flexDirection: 'row', gap: 8 },
  off: { opacity: 0.6 },
  primaryText: { fontFamily: 'Inter_600SemiBold', fontSize: 16, color: af.onPrimaryFill },
  secondary: {
    minHeight: 48, borderRadius: 999, borderWidth: 1, borderColor: af.border,
    alignItems: 'center', justifyContent: 'center',
  },
  secondaryText: { fontFamily: 'Inter_500Medium', fontSize: 15, color: af.textPrimary },
});
