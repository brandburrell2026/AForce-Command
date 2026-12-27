/**
 * "Block or report" for one person in your Circle (SS-08): its own full
 * screen, opened over the Circles tab. Five steps, laid out as the approved
 * prototype's `block`, `blockConfirm`, `blocked`, `report` and `reported`.
 *
 * Presentational: the parent sends the block or the report through `onBlock`
 * and `onReport`, and this screen shows the outcome it is handed. It says
 * "is blocked" or "Report sent" only when that outcome is `done`. Blocking
 * takes effect at once and has no Undo (founder decision 2026-12-27), and a
 * report does not block: "Also block" is offered afterwards.
 *
 * Every copy line is in `locales/en.json` under `community.safety`.
 */
import React, { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { af } from '@/theme';
import {
  CIRCLE_REPORT_DETAILS_MAX,
  CIRCLE_REPORT_REASONS,
  type CircleReportReason,
  type CircleSafetyOutcome,
} from '@/services/circleSafetyService';

type Step = 'menu' | 'blockConfirm' | 'blocked' | 'report' | 'reported';
type Failure = Exclude<CircleSafetyOutcome['kind'], 'done'>;

export interface CircleSafetyScreenProps {
  /** The name this member knows the other person by. */
  readonly who: string;
  /** Blocks them. Must not throw. */
  readonly onBlock: () => Promise<CircleSafetyOutcome>;
  /** Sends one report. Must not throw. */
  readonly onReport: (reason: CircleReportReason, details: string) => Promise<CircleSafetyOutcome>;
  /** Leave the screen. */
  readonly onClose: () => void;
}

/** The line shown when a block or a report did not happen. */
const FAILURE: Record<Failure, string> = {
  unavailable: 'error_unavailable',
  not_in_circle: 'error_not_in_circle',
  limit: 'error_limit',
  slow_down: 'error_slow_down',
  signed_out: 'error_signed_out',
  failed: 'error_failed',
};

const REASON: Record<CircleReportReason, string> = {
  unwanted_invites: 'reason_unwanted_invites',
  harassment: 'reason_harassment',
  impersonation: 'reason_impersonation',
  other: 'reason_other',
};

export function CircleSafetyScreen({ who, onBlock, onReport, onClose }: CircleSafetyScreenProps) {
  const s = circleSafetyStyles;
  const { t } = useTranslation();
  const copy = (key: string) => t(`community.safety.${key}`, { who });
  const [step, setStep] = useState<Step>('menu');
  const [reason, setReason] = useState<CircleReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  // One request at a time, even if a tap lands before the re-render.
  const inFlight = useRef(false);

  const go = (next: Step) => {
    setFailure(null);
    setStep(next);
  };

  const send = useCallback(
    async (request: () => Promise<CircleSafetyOutcome>, done: Step) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setWorking(true);
      setFailure(null);
      let outcome: CircleSafetyOutcome;
      try {
        outcome = await request();
      } catch {
        outcome = { kind: 'failed' };
      }
      inFlight.current = false;
      setWorking(false);
      if (outcome.kind === 'done') setStep(done);
      else setFailure(outcome.kind);
    },
    [],
  );

  const back = (to: Step | null) => (
    <View style={s.bar}>
      <Pressable
        onPress={working ? undefined : () => (to ? go(to) : onClose())}
        disabled={working}
        style={({ pressed }) => [s.back, pressed && s.pressed]}
        accessibilityRole="button"
        accessibilityLabel={copy('back')}
        accessibilityState={{ disabled: working }}
        testID="circle-safety-back"
      >
        <Text style={s.backMark} accessibilityElementsHidden importantForAccessibility="no">‹</Text>
        <Text style={s.backText}>{copy('back')}</Text>
      </Pressable>
    </View>
  );

  const problem = failure ? (
    <Text style={s.problem} accessibilityLiveRegion="polite" testID="circle-safety-problem">
      {copy(FAILURE[failure])}
    </Text>
  ) : null;

  if (step === 'blocked' || step === 'reported') {
    const blocked = step === 'blocked';
    return (
      <View style={[s.root, s.content, s.centered]} testID="circle-safety-screen">
        <Text style={s.h2} accessibilityRole="header" testID={blocked ? 'circle-safety-blocked' : 'circle-safety-reported'}>
          {copy(blocked ? 'blocked_title' : 'reported_title')}
        </Text>
        <Text style={[s.sub, s.center]} accessibilityLiveRegion="polite">
          {copy(blocked ? 'blocked_body' : 'reported_body')}
        </Text>
        {blocked ? (
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [s.ghost, s.gapTop, pressed && s.pressed]}
            accessibilityRole="button"
            accessibilityLabel={copy('back_to_circles')}
            testID="circle-safety-done"
          >
            <Text style={s.ghostText}>{copy('back_to_circles')}</Text>
          </Pressable>
        ) : (
          <>
            <Pressable
              onPress={() => go('blockConfirm')}
              style={({ pressed }) => [s.ghost, s.gapTop, pressed && s.pressed]}
              accessibilityRole="button"
              accessibilityLabel={copy('also_block')}
              testID="circle-safety-also-block"
            >
              <Text style={s.ghostText}>{copy('also_block')}</Text>
            </Pressable>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [s.text, pressed && s.pressed]}
              accessibilityRole="button"
              accessibilityLabel={copy('back_to_circles')}
              testID="circle-safety-done"
            >
              <Text style={s.textLabel}>{copy('back_to_circles')}</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  }

  if (step === 'blockConfirm') {
    return (
      <ScrollView style={s.root} contentContainerStyle={s.content} testID="circle-safety-screen">
        {back('menu')}
        <Text style={[s.h1, s.h1Tight]} accessibilityRole="header">{copy('block_confirm_title')}</Text>
        <Text style={[s.sub, s.subWide]}>{copy('block_confirm_body')}</Text>
        {problem}
        <Pressable
          onPress={working ? undefined : () => void send(onBlock, 'blocked')}
          disabled={working}
          style={({ pressed }) => [s.primary, working && s.off, pressed && s.pressed]}
          accessibilityRole="button"
          accessibilityLabel={copy(working ? 'blocking' : 'block_button')}
          accessibilityState={{ disabled: working, busy: working }}
          testID="circle-safety-block-confirm"
        >
          <Text style={s.primaryText}>{copy(working ? 'blocking' : 'block_button')}</Text>
        </Pressable>
        <Pressable
          onPress={working ? undefined : () => go('menu')}
          disabled={working}
          style={({ pressed }) => [s.text, pressed && s.pressed]}
          accessibilityRole="button"
          accessibilityLabel={copy('cancel')}
          accessibilityState={{ disabled: working }}
          testID="circle-safety-cancel"
        >
          <Text style={s.textLabel}>{copy('cancel')}</Text>
        </Pressable>
      </ScrollView>
    );
  }

  if (step === 'report') {
    const ready = reason !== null && !working;
    return (
      <ScrollView
        style={s.root}
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        testID="circle-safety-screen"
      >
        {back('menu')}
        <Text style={[s.h1, s.h1Close]} accessibilityRole="header">{copy('report_title')}</Text>
        <Text style={[s.sub, s.subNear]}>{copy('report_question')}</Text>
        <View style={s.reasons} accessibilityRole="radiogroup" accessibilityLabel={copy('report_question')}>
          {CIRCLE_REPORT_REASONS.map((id) => {
            const chosen = reason === id;
            return (
              <Pressable
                key={id}
                onPress={working ? undefined : () => setReason(id)}
                disabled={working}
                style={({ pressed }) => [s.reason, chosen && s.reasonOn, pressed && s.pressed]}
                accessibilityRole="radio"
                accessibilityLabel={copy(REASON[id])}
                accessibilityState={{ checked: chosen, disabled: working }}
                aria-checked={chosen}
                testID={`circle-safety-reason-${id}`}
              >
                <Text style={s.reasonText}>{copy(REASON[id])}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={s.note}>{copy('details_label')}</Text>
        <TextInput
          value={details}
          onChangeText={setDetails}
          editable={!working}
          multiline
          maxLength={CIRCLE_REPORT_DETAILS_MAX}
          textAlignVertical="top"
          style={s.field}
          accessibilityLabel={copy('details_label')}
          testID="circle-safety-details"
        />
        <Text style={[s.note, s.noteGap]}>{copy('report_note')}</Text>
        {problem}
        <Pressable
          onPress={ready ? () => void send(() => onReport(reason, details), 'reported') : undefined}
          disabled={!ready}
          style={({ pressed }) => [s.primary, !ready && s.unready, pressed && s.pressed]}
          accessibilityRole="button"
          accessibilityLabel={copy(working ? 'sending' : 'submit_report')}
          accessibilityState={{ disabled: !ready, busy: working }}
          testID="circle-safety-report-submit"
        >
          <Text style={s.primaryText}>{copy(working ? 'sending' : 'submit_report')}</Text>
        </Pressable>
        <Pressable
          onPress={working ? undefined : () => go('menu')}
          disabled={working}
          style={({ pressed }) => [s.text, pressed && s.pressed]}
          accessibilityRole="button"
          accessibilityLabel={copy('cancel')}
          accessibilityState={{ disabled: working }}
          testID="circle-safety-cancel"
        >
          <Text style={s.textLabel}>{copy('cancel')}</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.root} contentContainerStyle={s.content} testID="circle-safety-screen">
      {back(null)}
      <Text style={[s.h1, s.h1Far]} accessibilityRole="header">{copy('title')}</Text>
      <View style={s.list}>
        <Pressable
          onPress={() => go('blockConfirm')}
          style={({ pressed }) => [s.row, s.rowRuled, pressed && s.pressed]}
          accessibilityRole="button"
          accessibilityLabel={copy('block_option')}
          accessibilityHint={copy('block_option_sub')}
          testID="circle-safety-block"
        >
          <View style={s.rowText}>
            <Text style={s.rowTitle}>{copy('block_option')}</Text>
            <Text style={s.rowSub}>{copy('block_option_sub')}</Text>
          </View>
          <Text style={s.chev} accessibilityElementsHidden importantForAccessibility="no">›</Text>
        </Pressable>
        <Pressable
          onPress={() => go('report')}
          style={({ pressed }) => [s.row, pressed && s.pressed]}
          accessibilityRole="button"
          accessibilityLabel={copy('report_option')}
          accessibilityHint={copy('report_option_sub')}
          testID="circle-safety-report"
        >
          <View style={s.rowText}>
            <Text style={s.rowTitle}>{copy('report_option')}</Text>
            <Text style={s.rowSub}>{copy('report_option_sub')}</Text>
          </View>
          <Text style={s.chev} accessibilityElementsHidden importantForAccessibility="no">›</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

// Measures are the prototype's (.tb, .h1, .h2, .sub, .note, .list, .card,
// .btn, .chip, .field); colours are the app's tokens. Shared with the Blocked
// people screen so the two read as one flow.
export const circleSafetyStyles = StyleSheet.create({
  root: { flex: 1, backgroundColor: af.canvas },
  content: { paddingHorizontal: 20, paddingTop: 60, paddingBottom: 48 },
  centered: { alignItems: 'center', paddingTop: 150, gap: 14 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.72 },
  bar: { minHeight: 44, marginBottom: 22, flexDirection: 'row', alignItems: 'center' },
  back: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 12 },
  backMark: { fontFamily: 'Inter_400Regular', fontSize: 22, lineHeight: 24, color: af.textSecondary },
  backText: { fontFamily: 'Inter_400Regular', fontSize: 14, color: af.textSecondary },
  h1: { fontFamily: 'Inter_600SemiBold', fontSize: 32, lineHeight: 36, letterSpacing: -0.96, color: af.textPrimary },
  h1Far: { marginBottom: 20 },
  h1Tight: { marginBottom: 12 },
  h1Close: { marginBottom: 8 },
  h2: { fontFamily: 'Inter_600SemiBold', fontSize: 24, lineHeight: 28, letterSpacing: -0.48, color: af.textPrimary, textAlign: 'center' },
  sub: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20, color: af.textSecondary },
  subWide: { marginBottom: 24 },
  subNear: { marginBottom: 16 },
  note: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, color: af.textSecondary },
  noteGap: { marginTop: 16, marginBottom: 18 },
  problem: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20, color: af.redText, marginBottom: 14 },
  list: { backgroundColor: af.surface, borderWidth: 1, borderColor: af.divider, borderRadius: 20, paddingHorizontal: 18 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  rowRuled: { borderBottomWidth: 1, borderBottomColor: af.divider },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: 'Inter_400Regular', fontSize: 15, color: af.textPrimary },
  rowSub: { fontFamily: 'Inter_400Regular', fontSize: 12.5, lineHeight: 17, color: af.textSecondary },
  chev: { fontFamily: 'Inter_400Regular', fontSize: 20, color: af.textTertiary },
  reasons: { gap: 8, marginBottom: 16 },
  reason: { minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: af.border, paddingHorizontal: 14, justifyContent: 'center' },
  reasonOn: { borderColor: af.primaryFill, backgroundColor: af.surfaceRaised },
  reasonText: { fontFamily: 'Inter_400Regular', fontSize: 13, color: af.textPrimary },
  field: {
    minHeight: 90, marginTop: 6, borderRadius: 14, borderWidth: 1, borderColor: af.border,
    backgroundColor: af.canvas, paddingHorizontal: 14, paddingVertical: 12,
    fontFamily: 'Inter_400Regular', fontSize: 16, color: af.textPrimary,
  },
  primary: { minHeight: 52, borderRadius: 999, backgroundColor: af.primaryFill, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: af.onPrimaryFill },
  off: { opacity: 0.6 },
  unready: { opacity: 0.4 },
  ghost: { alignSelf: 'stretch', minHeight: 52, borderRadius: 999, borderWidth: 1, borderColor: af.border, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: af.textPrimary },
  gapTop: { marginTop: 10 },
  text: { alignSelf: 'stretch', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  textLabel: { fontFamily: 'Inter_500Medium', fontSize: 14, color: af.textSecondary },
});
