/**
 * The account-deletion confirm screen (SS-04 stage 4, decision D6, Brandon
 * 2026-11-29): its own full screen, opened over Profile, where the member
 * types DELETE before the red button works.
 *
 * Presentational: the parent runs the request and the device wipe through
 * `onConfirm`, and this screen shows the outcome it is handed. It never shows
 * "deleted" unless `onConfirm` resolved `deleted`.
 *
 * Every copy line is in `locales/en.json` under `profile.delete_account`.
 */
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { af } from '@/theme';
import {
  DELETE_CONFIRMATION_WORD,
  type AccountDeletionOutcome,
  type AccountDeletionPreview,
} from '@/services/accountDeletion';

type Phase =
  | { readonly kind: 'confirm' }
  | { readonly kind: 'working' }
  | { readonly kind: 'result'; readonly outcome: AccountDeletionOutcome };

export interface DeleteAccountScreenProps {
  readonly preview: AccountDeletionPreview;
  /** Runs the deletion (and, on success, the device wipe). Must not throw. */
  readonly onConfirm: () => Promise<AccountDeletionOutcome>;
  /** Leave without deleting. */
  readonly onCancel: () => void;
  /** After a confirmed deletion: sign out. */
  readonly onDeleted: () => void;
  /** After a partial deletion the member chose not to retry. */
  readonly onSignOut: () => void;
}

export function DeleteAccountScreen({
  preview,
  onConfirm,
  onCancel,
  onDeleted,
  onSignOut,
}: DeleteAccountScreenProps) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'confirm' });
  // One request at a time, even if a tap lands before the re-render.
  const inFlight = useRef(false);
  const armed = typed.trim() === DELETE_CONFIRMATION_WORD;

  const run = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPhase({ kind: 'working' });
    try {
      setPhase({ kind: 'result', outcome: await onConfirm() });
    } catch {
      setPhase({ kind: 'result', outcome: { kind: 'nothing_deleted' } });
    } finally {
      inFlight.current = false;
    }
  }, [onConfirm]);

  if (phase.kind === 'result') {
    return <ResultView outcome={phase.outcome} onRetry={run} onDeleted={onDeleted} onSignOut={onSignOut} onCancel={onCancel} />;
  }

  const working = phase.kind === 'working';
  return (
    <ScrollView style={s.root} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" testID="delete-account-screen">
      <Text style={s.title} accessibilityRole="header">{t('profile.delete_account.title')}</Text>
      <Text style={s.body}>{t('profile.delete_account.body')}</Text>
      <Text style={s.strong}>{t('profile.delete_account.when')}</Text>
      <Text style={s.body}>{t('profile.delete_account.kept')}</Text>
      {preview.stripeSubscriptionActive && (
        <Text style={s.body} testID="delete-account-stripe">{t('profile.delete_account.stripe_active')}</Text>
      )}
      {preview.shopifySubscriptionActive && (
        <View style={s.notice} testID="delete-account-shopify" accessible accessibilityRole="text">
          <Text style={s.strong}>{t('profile.delete_account.shopify_title')}</Text>
          <Text style={s.body}>{t('profile.delete_account.shopify_body')}</Text>
        </View>
      )}

      <Text style={s.prompt} nativeID="delete-account-prompt">{t('profile.delete_account.type_prompt')}</Text>
      <TextInput
        value={typed}
        onChangeText={setTyped}
        editable={!working}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        style={s.input}
        placeholder={DELETE_CONFIRMATION_WORD}
        placeholderTextColor={af.textTertiary}
        accessibilityLabel={t('profile.delete_account.input_a11y')}
        accessibilityLabelledBy="delete-account-prompt"
        testID="delete-account-input"
      />

      <Pressable
        onPress={armed && !working ? () => void run() : undefined}
        disabled={!armed || working}
        style={({ pressed }) => [s.danger, (!armed || working) && s.dangerOff, pressed && { opacity: 0.8 }]}
        accessibilityRole="button"
        accessibilityLabel={t('profile.delete_account.confirm_button')}
        accessibilityHint={armed ? undefined : t('profile.delete_account.confirm_hint_disabled')}
        accessibilityState={{ disabled: !armed || working, busy: working }}
        testID="delete-account-confirm"
      >
        {working ? (
          <>
            <ActivityIndicator color={af.onRed} />
            <Text style={s.dangerText}>{t('profile.delete_account.working')}</Text>
          </>
        ) : (
          <Text style={s.dangerText}>{t('profile.delete_account.confirm_button')}</Text>
        )}
      </Pressable>
      <Pressable
        onPress={working ? undefined : onCancel}
        disabled={working}
        style={s.secondary}
        accessibilityRole="button"
        accessibilityLabel={t('profile.delete_account.cancel')}
        accessibilityState={{ disabled: working }}
        testID="delete-account-cancel"
      >
        <Text style={s.secondaryText}>{t('profile.delete_account.cancel')}</Text>
      </Pressable>
    </ScrollView>
  );
}

function ResultView({
  outcome,
  onRetry,
  onDeleted,
  onSignOut,
  onCancel,
}: {
  outcome: AccountDeletionOutcome;
  onRetry: () => void;
  onDeleted: () => void;
  onSignOut: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const line = (key: string) => (
    <Text style={s.body} accessibilityLiveRegion="polite" testID="delete-account-result">{t(key)}</Text>
  );
  const button = (label: string, onPress: () => void, testID: string, primary = false) => (
    <Pressable
      onPress={onPress}
      style={primary ? s.primary : s.secondary}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
    >
      <Text style={primary ? s.primaryText : s.secondaryText}>{label}</Text>
    </Pressable>
  );

  switch (outcome.kind) {
    case 'deleted':
      return (
        <View style={[s.root, s.content]} testID="delete-account-screen">
          <Text style={s.title} accessibilityRole="header" testID="delete-account-result-title">
            {t('profile.delete_account.result_deleted_title')}
          </Text>
          {line('profile.delete_account.result_deleted_body')}
          {outcome.shopifySubscriptionActive && (
            <Text style={s.strong} testID="delete-account-result-shopify">{t('profile.delete_account.result_deleted_shopify')}</Text>
          )}
          {button(t('profile.delete_account.done'), onDeleted, 'delete-account-done', true)}
        </View>
      );
    case 'data_deleted_signin_kept':
      return (
        <View style={[s.root, s.content]} testID="delete-account-screen">
          {line('profile.delete_account.result_signin_kept')}
          {outcome.shopifySubscriptionActive && (
            <Text style={s.strong}>{t('profile.delete_account.result_deleted_shopify')}</Text>
          )}
          {button(t('profile.delete_account.try_again'), onRetry, 'delete-account-retry', true)}
          {button(t('profile.delete_account.sign_out_instead'), onSignOut, 'delete-account-sign-out')}
        </View>
      );
    case 'subscription_cancelled_data_kept':
      return (
        <View style={[s.root, s.content]} testID="delete-account-screen">
          {line('profile.delete_account.result_sub_kept')}
          {button(t('profile.delete_account.try_again'), onRetry, 'delete-account-retry', true)}
          {button(t('profile.delete_account.cancel'), onCancel, 'delete-account-cancel')}
        </View>
      );
    case 'unavailable':
      return (
        <View style={[s.root, s.content]} testID="delete-account-screen">
          {line('profile.delete_account.result_unavailable')}
          {button(t('profile.delete_account.done'), onCancel, 'delete-account-cancel', true)}
        </View>
      );
    case 'nothing_deleted':
    default:
      return (
        <View style={[s.root, s.content]} testID="delete-account-screen">
          {line('profile.delete_account.result_nothing')}
          {button(t('profile.delete_account.try_again'), onRetry, 'delete-account-retry', true)}
          {button(t('profile.delete_account.cancel'), onCancel, 'delete-account-cancel')}
        </View>
      );
  }
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: af.canvas },
  content: { paddingHorizontal: 24, paddingTop: 72, paddingBottom: 48, gap: 14 },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 28, lineHeight: 34, color: af.textPrimary },
  body: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 22, color: af.textSecondary },
  strong: { fontFamily: 'Inter_600SemiBold', fontSize: 15, lineHeight: 22, color: af.textPrimary },
  notice: {
    gap: 6, padding: 16, borderRadius: 20, borderWidth: 1,
    borderColor: af.borderAlert, backgroundColor: af.surfaceAlert,
  },
  prompt: { fontFamily: 'Inter_500Medium', fontSize: 15, lineHeight: 22, color: af.textPrimary, marginTop: 8 },
  input: {
    minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: af.border,
    backgroundColor: af.surface, color: af.textPrimary, paddingHorizontal: 16,
    fontFamily: 'Inter_600SemiBold', fontSize: 17, letterSpacing: 2,
  },
  danger: {
    minHeight: 52, borderRadius: 999, backgroundColor: af.red,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 8,
  },
  dangerOff: { opacity: 0.4 },
  dangerText: { fontFamily: 'Inter_600SemiBold', fontSize: 16, color: af.onRed },
  primary: {
    minHeight: 52, borderRadius: 999, backgroundColor: af.primaryFill,
    alignItems: 'center', justifyContent: 'center', marginTop: 8,
  },
  primaryText: { fontFamily: 'Inter_600SemiBold', fontSize: 16, color: af.onPrimaryFill },
  secondary: {
    minHeight: 48, borderRadius: 999, borderWidth: 1, borderColor: af.border,
    alignItems: 'center', justifyContent: 'center',
  },
  secondaryText: { fontFamily: 'Inter_500Medium', fontSize: 15, color: af.textPrimary },
});
