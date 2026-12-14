/**
 * AForce Concierge — action card.
 *
 * Proposal → the exact details → member confirms or edits → execution through
 * a working app path → success ONLY when it succeeded; edit/undo where the
 * capability supports it; a second tap can never double-run (ActionLedger).
 *
 * Black Issue: the card sits INSIDE the reply card under a hairline; Edit is
 * an outlined pill, Confirm the one red-filled pill. Only the actions the
 * reply already exposes ever render here — the labels are the existing
 * confirm/edit/undo copy, nothing is added.
 */
import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { af, afLayout, afType } from '@/theme';
import { Icon } from '@/components/Icon';
import { useAFEyebrowType } from '@/hooks/useAFEyebrowType';
import { ConciergePill } from './conciergeKit';
import { fireMoment } from '@/services/haptics';
import {
  executeAction,
  undoAction,
  type ActionLedger,
  type ActionOutcome,
  type ExecuteDeps,
  OZ_MAX,
  OZ_MIN,
} from '@/services/concierge/conciergeActions';
import type { ConciergeAction } from '@/services/concierge/conciergeTypes';
import { actionDetail, actionTitle } from './conciergePresentation';

export interface ConciergeActionCardProps {
  actionId: string;
  action: ConciergeAction;
  ledger: ActionLedger;
  deps: Omit<ExecuteDeps, 'ledger'>;
  testID?: string;
}

type Phase = 'proposed' | 'editing' | 'running' | 'done' | 'undone' | 'failed';

export function ConciergeActionCard({ actionId, action: initial, ledger, deps, testID = 'concierge-action-card' }: ConciergeActionCardProps) {
  const { t, i18n } = useTranslation();
  const eyebrowType = useAFEyebrowType();
  const [action, setAction] = React.useState<ConciergeAction>(initial);
  const [phase, setPhase] = React.useState<Phase>(() => {
    const s = ledger.get(actionId);
    return s === 'done' ? 'done' : s === 'undone' ? 'undone' : 'proposed';
  });
  const [note, setNote] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<Record<string, string>>({});
  const undoRef = React.useRef(false);

  const run = React.useCallback(async () => {
    if (phase === 'running' || phase === 'done') return; // duplicate-tap guard (UI layer)
    setPhase('running');
    setNote(null);
    const outcome: ActionOutcome = await executeAction(actionId, action, { ...deps, ledger });
    if (!outcome.ok) {
      if (outcome.kind === 'duplicate') {
        setPhase(ledger.get(actionId) === 'done' ? 'done' : 'proposed');
        return;
      }
      setPhase('failed');
      if (outcome.kind === 'invalid') setNote(t('concierge.action.invalid'));
      else if (outcome.kind === 'reminder_failed') {
        if (outcome.reason === 'permission') setNote(t('concierge.action.permission_needed'));
        else if (outcome.reason === 'limit_reached') setNote(t('concierge.action.reminder_limit'));
        else if (outcome.reason === 'in_past' || outcome.reason === 'invalid') setNote(t('concierge.action.invalid'));
        else setNote(t('concierge.action.failed'));
      } else setNote(t('concierge.action.failed'));
      return;
    }
    setPhase('done');
    // Receipts state what happened and when — never a cheer, never a claim.
    const at = new Date().toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' });
    if (outcome.kind === 'logged') {
      fireMoment('hydration_logged');
      setNote(t('concierge.action.receipt_logged', { oz: outcome.oz, time: at }));
    } else if (outcome.kind === 'queued') {
      // Saved on this phone, not on the server yet: say that, never "Logged".
      setNote(t('common.offline_banner.queued', { count: 1 }));
    } else if (outcome.kind === 'reminder_set') {
      setNote(
        outcome.shifted
          ? t('concierge.action.quiet_hours', { time: outcome.timeLocal })
          : t('concierge.action.receipt_reminder', { time: outcome.timeLocal }),
      );
    } else if (outcome.kind === 'navigated') {
      setNote(t('concierge.action.receipt_opened', { time: at }));
    }
  }, [action, actionId, deps, ledger, phase, t]);

  const undo = React.useCallback(async () => {
    if (undoRef.current) return;
    undoRef.current = true;
    let ok = false;
    try {
      ok = await undoAction(actionId, action, ledger, deps.undoIntake);
    } finally {
      undoRef.current = false;
    }
    if (ok) {
      setPhase('undone');
      setNote(t('concierge.action.undone'));
    }
  }, [action, actionId, deps.undoIntake, ledger, t]);

  const startEdit = () => {
    if (action.type === 'log_hydration') setDraft({ oz: String(action.oz) });
    if (action.type === 'set_reminder') setDraft({ time: action.timeLocal, date: action.dateLocal, title: action.title });
    setPhase('editing');
  };

  const applyEdit = () => {
    if (action.type === 'log_hydration') {
      const oz = Number(draft['oz']);
      if (!Number.isInteger(oz) || oz < OZ_MIN || oz > OZ_MAX) {
        setNote(t('concierge.action.invalid'));
        return;
      }
      setAction({ ...action, oz });
    }
    if (action.type === 'set_reminder') {
      const time = draft['time'] ?? action.timeLocal;
      const date = draft['date'] ?? action.dateLocal;
      const title = (draft['title'] ?? action.title).trim();
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) {
        setNote(t('concierge.action.invalid'));
        return;
      }
      setAction({ ...action, timeLocal: time, dateLocal: date, title });
    }
    setNote(null);
    setPhase('proposed');
  };

  const editable = action.type === 'log_hydration' || action.type === 'set_reminder';
  // A reminder can be cancelled. A water log can be taken back only when this
  // card landed one (the ledger holds its server id) and the store can undo.
  const canUndo =
    phase === 'done' &&
    (action.type === 'set_reminder' ||
      (action.type === 'log_hydration' && !!deps.undoIntake && ledger.logIdFor(actionId) != null));
  const title = actionTitle(action, t);
  const detail = actionDetail(action, t);

  return (
    <View style={styles.card} testID={testID} accessible={false}>
      <View style={styles.head}>
        <Icon name={phase === 'done' ? 'check-circle' : 'arrow-right-circle'} size={16} color={phase === 'done' ? af.green : af.textPrimary} />
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
      </View>

      {phase === 'editing' ? (
        <View style={styles.editBlock}>
          {action.type === 'log_hydration' ? (
            <>
              <Text style={[styles.fieldLabel, eyebrowType]}>{t('concierge.action.oz_label')}</Text>
              <TextInput
                value={draft['oz'] ?? ''}
                onChangeText={(v) => setDraft({ ...draft, oz: v.replace(/[^\d]/g, '') })}
                keyboardType="number-pad"
                style={styles.input}
                accessibilityLabel={t('concierge.action.oz_label')}
                maxLength={2}
                testID={`${testID}-oz`}
              />
            </>
          ) : null}
          {action.type === 'set_reminder' ? (
            <>
              <Text style={[styles.fieldLabel, eyebrowType]}>{t('concierge.action.set_reminder_title')}</Text>
              <TextInput
                value={draft['title'] ?? ''}
                onChangeText={(v) => setDraft({ ...draft, title: v })}
                style={styles.input}
                accessibilityLabel={t('concierge.action.set_reminder_title')}
                maxLength={80}
              />
              <Text style={[styles.fieldLabel, eyebrowType]}>{t('concierge.action.time_label')}</Text>
              <TextInput
                value={draft['time'] ?? ''}
                onChangeText={(v) => setDraft({ ...draft, time: v })}
                style={styles.input}
                accessibilityLabel={t('concierge.action.time_label')}
                maxLength={5}
                autoCapitalize="none"
              />
              <Text style={[styles.fieldLabel, eyebrowType]}>{t('concierge.action.date_label')}</Text>
              <TextInput
                value={draft['date'] ?? ''}
                onChangeText={(v) => setDraft({ ...draft, date: v })}
                style={styles.input}
                accessibilityLabel={t('concierge.action.date_label')}
                maxLength={10}
                autoCapitalize="none"
              />
            </>
          ) : null}
          <View style={styles.row}>
            <ConciergePill label={t('common.cancel')} onPress={() => setPhase('proposed')} />
            <ConciergePill label={t('concierge.action.done')} onPress={applyEdit} tone="filled" testID={`${testID}-apply-edit`} />
          </View>
        </View>
      ) : (
        <>
          <Text style={styles.detail} testID={`${testID}-detail`}>{detail}</Text>
          {phase === 'done' || phase === 'undone' ? (
            <View style={styles.row}>
              <Text style={[styles.status, phase === 'done' && styles.statusDone]} accessibilityRole="text">
                {phase === 'done' ? t('concierge.action.done') : t('concierge.action.undone')}
              </Text>
              {canUndo ? <ConciergePill label={t('concierge.action.undo')} onPress={() => void undo()} testID={`${testID}-undo`} /> : null}
            </View>
          ) : (
            <View style={styles.row}>
              {editable ? <ConciergePill label={t('concierge.action.edit')} onPress={startEdit} testID={`${testID}-edit`} /> : null}
              <ConciergePill
                label={phase === 'failed' ? t('common.retry') : t('concierge.action.confirm_cta')}
                onPress={() => void run()}
                loading={phase === 'running'}
                tone="filled"
                testID={`${testID}-confirm`}
              />
            </View>
          )}
        </>
      )}
      {note ? (
        <Text style={[styles.note, phase === 'failed' && styles.noteError]} accessibilityLiveRegion="polite" testID={`${testID}-note`}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Lives inside the reply card: one hairline above, no box of its own.
  card: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: afLayout.hairline,
    borderTopColor: af.divider,
    gap: 8,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { ...afType.bodyStrong, color: af.textPrimary, flex: 1 },
  detail: { ...afType.secondary, color: af.textSecondary },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 4 },
  status: { ...afType.caption, color: af.textSecondary, flex: 1 },
  statusDone: { color: af.green },
  editBlock: { gap: 6 },
  fieldLabel: { ...afType.eyebrow, color: af.textTertiary, textTransform: 'uppercase' },
  input: {
    ...afType.body,
    color: af.textPrimary,
    minHeight: afLayout.controlMinHeight,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: afLayout.radiusButton,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    backgroundColor: af.canvas,
  },
  note: { ...afType.caption, color: af.textSecondary },
  noteError: { color: af.redText },
});
