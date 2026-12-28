/**
 * The "Blocked people" row in Profile's privacy card (SS-08).
 *
 * Shown only when the server says block and report are installed here, the
 * same question the Circles list asks before it shows "Block or report" (D4:
 * no row with nothing behind it). It is shown even when nobody is blocked, so
 * "You can unblock anytime in Profile" is always true where blocking exists.
 *
 * The list is read each time the screen opens, never kept between members:
 * the session is rebuilt whenever the signed-in member changes.
 */
import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/Icon';
import { af } from '@/theme';
import { getScopeState, subscribeScopeState, type ScopeState } from '@/services/userScope';
import {
  circleSafetyOutcome,
  createCircleSafetyClient,
  type CircleSafetyOutcome,
} from '@/services/circleSafetyService';
import { CircleBlockedPeopleScreen, type BlockedPeopleLoad } from '@/components/community/CircleBlockedPeopleScreen';
import { profilePrivacyRowStyles as row } from './ProfilePrivacyCard';

export function BlockedPeopleRow() {
  const scope = useSyncExternalStore(subscribeScopeState, getScopeState, getScopeState);
  // Scope identity changes on every identity transition, including A → B → A.
  const [session, setSession] = useState({ scope, key: 0 });
  if (session.scope !== scope) setSession({ scope, key: session.key + 1 });
  return <MemberRow key={session.key} scope={scope} />;
}

function MemberRow({ scope }: { scope: ScopeState }) {
  const { t } = useTranslation();
  const client = useMemo(() => createCircleSafetyClient(scope), [scope]);
  const [available, setAvailable] = useState(false);
  const [open, setOpen] = useState(false);
  // A fresh screen, and a fresh read of the list, each time it opens.
  const [visit, setVisit] = useState(0);

  useEffect(() => {
    let live = true;
    if (scope.status !== 'AUTHENTICATED') return;
    void client
      .available()
      .then((yes) => live && setAvailable(yes === true))
      .catch(() => live && setAvailable(false));
    return () => { live = false; };
  }, [client, scope.status]);

  const load = useCallback(async (): Promise<BlockedPeopleLoad> => {
    try {
      return { kind: 'done', people: await client.blocked() };
    } catch (e) {
      const outcome = circleSafetyOutcome(e);
      return outcome.kind === 'done' ? { kind: 'failed' } : outcome;
    }
  }, [client]);

  const unblock = useCallback(async (userId: string): Promise<CircleSafetyOutcome> => {
    try {
      await client.unblock(userId);
      return { kind: 'done' };
    } catch (e) {
      return circleSafetyOutcome(e);
    }
  }, [client]);

  if (scope.status !== 'AUTHENTICATED' || !available) return null;

  return (
    <>
      <Pressable
        onPress={() => { setVisit((n) => n + 1); setOpen(true); }}
        style={({ pressed }) => [row.row, row.ruled, pressed && row.pressed]}
        accessibilityRole="button"
        accessibilityLabel={t('community.blocked.row_label')}
        accessibilityHint={t('community.blocked.row_a11y_hint')}
        testID="profile-privacy-blocked"
      >
        <View style={row.text}>
          <Text style={row.title}>{t('community.blocked.row_label')}</Text>
          <Text style={row.sub}>{t('community.blocked.row_sub')}</Text>
        </View>
        <Icon name="chevron-right" size={16} color={af.textTertiary} />
      </Pressable>
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setOpen(false)}
      >
        <CircleBlockedPeopleScreen key={visit} load={load} onUnblock={unblock} onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}
