/**
 * The Profile row that opens account deletion (Account section, after
 * settings and sign-out).
 *
 * Shown only when the server says deletion is available for this member
 * (decision D4: no row with nothing behind it while the server switch is
 * off). The preview is asked once per signed-in member.
 *
 * After the server confirms the data is gone, the member's data on this
 * phone is wiped (D5) before the result is shown; sign-out follows on OK.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@clerk/expo';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/Icon';
import { af } from '@/theme';
import {
  fetchAccountDeletionPreview,
  requestAccountDeletion,
  type AccountDeletionOutcome,
  type AccountDeletionPreview,
} from '@/services/accountDeletion';
import { defaultLocalWipeDeps, wipeDeletedMemberFromDevice } from '@/services/localAccountWipe';
import { DeleteAccountScreen } from './DeleteAccountScreen';

export function DeleteAccountRow() {
  const { t } = useTranslation();
  const auth = useAuth();
  const userId = auth.isSignedIn ? auth.userId ?? null : null;
  const [preview, setPreview] = useState<AccountDeletionPreview | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let live = true;
    setPreview(null);
    if (!userId) return;
    void fetchAccountDeletionPreview().then((p) => {
      if (live) setPreview(p);
    });
    return () => {
      live = false;
    };
  }, [userId]);

  const onConfirm = useCallback(async (): Promise<AccountDeletionOutcome> => {
    const outcome = await requestAccountDeletion();
    if (userId && (outcome.kind === 'deleted' || outcome.kind === 'data_deleted_signin_kept')) {
      // The server data is gone; this phone's copy goes too. Never throws.
      try {
        await wipeDeletedMemberFromDevice(userId, await defaultLocalWipeDeps());
      } catch {
        // A partial wipe is not a reason to keep the member signed in.
      }
    }
    return outcome;
  }, [userId]);

  const signOut = useCallback(() => {
    setOpen(false);
    void Promise.resolve(auth.signOut()).catch(() => {
      // The Clerk user may already be gone; the local session still ends.
    });
  }, [auth]);

  if (!userId || !preview?.available) return null;

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
        accessibilityLabel={t('profile.delete_account.row_label')}
        accessibilityHint={t('profile.delete_account.row_a11y_hint')}
        testID="profile-delete-account"
      >
        <View style={s.text}>
          <Text style={s.label}>{t('profile.delete_account.row_label')}</Text>
          <Text style={s.sub}>{t('profile.delete_account.row_sub')}</Text>
        </View>
        <Icon name="chevron-right" size={16} color={af.textTertiary} />
      </Pressable>
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setOpen(false)}
      >
        <DeleteAccountScreen
          preview={preview}
          onConfirm={onConfirm}
          onCancel={() => setOpen(false)}
          onDeleted={signOut}
          onSignOut={signOut}
        />
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 14, paddingHorizontal: 16, marginTop: 12, marginBottom: 4,
    borderRadius: 20, borderWidth: 1, borderColor: af.border, backgroundColor: af.surface,
  },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: af.redText },
  sub: { fontFamily: 'Inter_400Regular', fontSize: 13, color: af.textSecondary },
});
