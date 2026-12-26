/**
 * The Profile row that opens "Download my data" (Account section, above the
 * delete row).
 *
 * Shown only when the server says the export is switched on for this member,
 * the same rule as the delete row (D4: no row with nothing behind it). The
 * question is asked once per signed-in member and never uses an export
 * attempt. Phones only: the web build has no private file to hand over.
 *
 * Every time this row mounts, whether or not it is shown, any export file an
 * interrupted session left on this phone is removed.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@clerk/expo';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/Icon';
import { af } from '@/theme';
import { fetchAccountExportAvailable, requestAccountExport } from '@/services/accountExport';
import {
  defaultExportFileDeps,
  purgeExportFiles,
  runMemberExport,
  type DownloadOutcome,
} from '@/services/accountExportFile';
import { defaultLocalMemberDataDeps, readMemberDataOnThisPhone } from '@/services/localMemberData';
import { DownloadMyDataScreen } from './DownloadMyDataScreen';

const ON_A_PHONE = Platform.OS === 'ios' || Platform.OS === 'android';

export function DownloadMyDataRow() {
  const { t } = useTranslation();
  const auth = useAuth();
  const userId = auth.isSignedIn ? auth.userId ?? null : null;
  const [available, setAvailable] = useState(false);
  const [open, setOpen] = useState(false);
  // Read when the export returns, so a member who signed out or switched
  // while it was in flight is never handed someone else's file.
  const current = useRef<string | null>(userId);
  current.current = userId;

  useEffect(() => {
    if (!ON_A_PHONE) return;
    void defaultExportFileDeps().then(purgeExportFiles).catch(() => undefined);
  }, []);

  useEffect(() => {
    let live = true;
    setAvailable(false);
    setOpen(false);
    if (!userId || !ON_A_PHONE) return;
    void fetchAccountExportAvailable().then((yes) => {
      if (live) setAvailable(yes);
    });
    return () => {
      live = false;
    };
  }, [userId]);

  const onConfirm = useCallback(async (): Promise<DownloadOutcome> => {
    if (!userId) return { kind: 'signed_out' };
    try {
      const [file, phoneDeps] = await Promise.all([defaultExportFileDeps(), defaultLocalMemberDataDeps()]);
      return await runMemberExport(userId, {
        file,
        request: (id) => requestAccountExport(id),
        readPhone: (id) => readMemberDataOnThisPhone(id, phoneDeps),
        currentUserId: () => current.current,
      });
    } catch {
      return { kind: 'failed' };
    }
  }, [userId]);

  if (!userId || !available) return null;

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
        accessibilityLabel={t('profile.download_data.row_label')}
        accessibilityHint={t('profile.download_data.row_a11y_hint')}
        testID="profile-download-data"
      >
        <View style={s.text}>
          <Text style={s.label}>{t('profile.download_data.row_label')}</Text>
          <Text style={s.sub}>{t('profile.download_data.row_sub')}</Text>
        </View>
        <Icon name="chevron-right" size={16} color={af.textTertiary} />
      </Pressable>
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setOpen(false)}
      >
        <DownloadMyDataScreen onConfirm={onConfirm} onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}

// The same measures as DeleteAccountRow; the label is not red.
const s = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 14, paddingHorizontal: 16, marginTop: 12, marginBottom: 4,
    borderRadius: 20, borderWidth: 1, borderColor: af.border, backgroundColor: af.surface,
  },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: af.textPrimary },
  sub: { fontFamily: 'Inter_400Regular', fontSize: 13, color: af.textSecondary },
});
