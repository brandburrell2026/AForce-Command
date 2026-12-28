/**
 * "Blocked people" (SS-08): who this member blocked, and Unblock. Its own
 * full screen, opened from Profile's privacy card.
 *
 * The approved prototype has no frame for this screen; it promises one
 * ("You can unblock anytime"). It is laid out with the same measures as the
 * block and report screens so the two read as one flow.
 *
 * Presentational: the parent reads the list through `load` and lifts a block
 * through `onUnblock`, and this screen shows the outcome it is handed. It
 * says nobody is blocked only when the list came back empty, and says someone
 * is unblocked only when that outcome is `done`. Unblocking asks first, never
 * puts anyone back in a Circle, and tells the other person nothing.
 *
 * Every copy line is in `locales/en.json` under `community.blocked`.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { af } from '@/theme';
import type { CircleBlockedPerson, CircleSafetyOutcome } from '@/services/circleSafetyService';
import { circleSafetyStyles as s } from './CircleSafetyScreen';

type Failure = Exclude<CircleSafetyOutcome['kind'], 'done'>;

export type BlockedPeopleLoad =
  | { readonly kind: 'done'; readonly people: readonly CircleBlockedPerson[] }
  | { readonly kind: Failure };

export interface CircleBlockedPeopleScreenProps {
  /** Reads the list. Must not throw. */
  readonly load: () => Promise<BlockedPeopleLoad>;
  /** Lifts one block. Must not throw. */
  readonly onUnblock: (userId: string) => Promise<CircleSafetyOutcome>;
  /** Leave the screen. */
  readonly onClose: () => void;
}

/** The line for a list that could not be read, or a block that was not lifted. */
function failureKey(kind: Failure, reading: boolean): string {
  if (kind === 'unavailable') return 'error_unavailable';
  if (kind === 'slow_down') return 'error_slow_down';
  if (kind === 'signed_out') return 'error_signed_out';
  return reading ? 'error_load' : 'error_failed';
}

export function CircleBlockedPeopleScreen({ load, onUnblock, onClose }: CircleBlockedPeopleScreenProps) {
  const { t, i18n } = useTranslation();
  const copy = (key: string, vars?: Record<string, string>) => t(`community.blocked.${key}`, vars);
  const [people, setPeople] = useState<readonly CircleBlockedPerson[] | null>(null);
  const [loadFailure, setLoadFailure] = useState<Failure | null>(null);
  const [asking, setAsking] = useState<CircleBlockedPerson | null>(null);
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [unblocked, setUnblocked] = useState<string | null>(null);
  // One request at a time, even if a tap lands before the re-render.
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const read = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoadFailure(null);
    setPeople(null);
    let outcome: BlockedPeopleLoad;
    try {
      outcome = await load();
    } catch {
      outcome = { kind: 'failed' };
    }
    inFlight.current = false;
    if (!mounted.current) return;
    if (outcome.kind === 'done') setPeople(outcome.people);
    else setLoadFailure(outcome.kind);
  }, [load]);
  useEffect(() => { void read(); }, [read]);

  const nameOf = (person: CircleBlockedPerson) => person.name || copy('unnamed');
  const dayOf = (person: CircleBlockedPerson): string | null => {
    if (!person.blockedAt) return null;
    try {
      return copy('blocked_on', {
        date: new Date(person.blockedAt).toLocaleDateString(i18n.language, {
          day: 'numeric', month: 'short', year: 'numeric',
        }),
      });
    } catch {
      return null;
    }
  };

  const unblock = async (person: CircleBlockedPerson) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setWorking(true);
    setFailure(null);
    let outcome: CircleSafetyOutcome;
    try {
      outcome = await onUnblock(person.userId);
    } catch {
      outcome = { kind: 'failed' };
    }
    inFlight.current = false;
    if (!mounted.current) return;
    setWorking(false);
    if (outcome.kind !== 'done') {
      setFailure(outcome.kind);
      return;
    }
    setPeople((list) => (list ?? []).filter((other) => other.userId !== person.userId));
    setUnblocked(nameOf(person));
    setAsking(null);
  };

  const back = (toList: boolean) => (
    <View style={s.bar}>
      <Pressable
        onPress={working ? undefined : () => { if (toList) { setFailure(null); setAsking(null); } else onClose(); }}
        disabled={working}
        style={({ pressed }) => [s.back, pressed && s.pressed]}
        accessibilityRole="button"
        accessibilityLabel={copy('back')}
        accessibilityState={{ disabled: working }}
        testID="circle-blocked-back"
      >
        <Text style={s.backMark} accessibilityElementsHidden importantForAccessibility="no">‹</Text>
        <Text style={s.backText}>{copy('back')}</Text>
      </Pressable>
    </View>
  );

  if (asking) {
    const who = nameOf(asking);
    return (
      <ScrollView style={s.root} contentContainerStyle={s.content} testID="circle-blocked-screen">
        {back(true)}
        <Text style={[s.h1, s.h1Tight]} accessibilityRole="header">{copy('confirm_title', { who })}</Text>
        <Text style={[s.sub, s.subWide]}>{copy('confirm_body', { who })}</Text>
        {failure ? (
          <Text style={s.problem} accessibilityLiveRegion="polite" testID="circle-blocked-problem">
            {copy(failureKey(failure, false))}
          </Text>
        ) : null}
        <Pressable
          onPress={working ? undefined : () => void unblock(asking)}
          disabled={working}
          style={({ pressed }) => [s.primary, (pressed || working) && s.off]}
          accessibilityRole="button"
          accessibilityLabel={copy(working ? 'unblocking' : 'unblock_a11y', { who })}
          accessibilityState={{ disabled: working, busy: working }}
          testID="circle-blocked-confirm"
        >
          <Text style={s.primaryText}>{copy(working ? 'unblocking' : 'unblock')}</Text>
        </Pressable>
        <Pressable
          onPress={working ? undefined : () => { setFailure(null); setAsking(null); }}
          disabled={working}
          style={({ pressed }) => [s.text, pressed && s.pressed]}
          accessibilityRole="button"
          accessibilityState={{ disabled: working }}
          testID="circle-blocked-cancel"
        >
          <Text style={s.textLabel}>{copy('cancel')}</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.root} contentContainerStyle={s.content} testID="circle-blocked-screen">
      {back(false)}
      <Text style={[s.h1, s.h1Tight]} accessibilityRole="header">{copy('title')}</Text>
      <Text style={[s.sub, s.subWide]}>{copy('body')}</Text>
      {unblocked ? (
        <Text style={[s.note, own.said]} accessibilityLiveRegion="polite" testID="circle-blocked-unblocked">
          {copy('unblocked', { who: unblocked })}
        </Text>
      ) : null}
      {loadFailure ? (
        <>
          <Text style={s.problem} accessibilityLiveRegion="polite" testID="circle-blocked-problem">
            {copy(failureKey(loadFailure, true))}
          </Text>
          <Pressable
            onPress={() => void read()}
            style={({ pressed }) => [s.ghost, pressed && s.pressed]}
            accessibilityRole="button"
            testID="circle-blocked-retry"
          >
            <Text style={s.ghostText}>{copy('try_again')}</Text>
          </Pressable>
        </>
      ) : people === null ? (
        <Text style={s.note} accessibilityLiveRegion="polite" testID="circle-blocked-loading">{copy('loading')}</Text>
      ) : people.length === 0 ? (
        <View style={[s.list, own.empty]} testID="circle-blocked-empty">
          <Text style={s.sub}>{copy('empty')}</Text>
        </View>
      ) : (
        <>
          <View style={s.list} testID="circle-blocked-list">
            {people.map((person, i) => {
              const day = dayOf(person);
              return (
                <View
                  key={person.userId}
                  style={[s.row, i < people.length - 1 && s.rowRuled]}
                  testID={`circle-blocked-person-${person.userId}`}
                >
                  <View style={s.rowText}>
                    <Text style={s.rowTitle}>{nameOf(person)}</Text>
                    {day ? <Text style={s.rowSub}>{day}</Text> : null}
                  </View>
                  <Pressable
                    onPress={() => { setFailure(null); setUnblocked(null); setAsking(person); }}
                    style={({ pressed }) => [own.pill, pressed && s.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={copy('unblock_a11y', { who: nameOf(person) })}
                    hitSlop={6}
                    testID={`circle-blocked-unblock-${person.userId}`}
                  >
                    <Text style={own.pillText}>{copy('unblock')}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
          <Text style={[s.note, own.after]}>{copy('note')}</Text>
        </>
      )}
    </ScrollView>
  );
}

// The pill is the prototype's small outline pill (the Circles list's "Revoke").
const own = StyleSheet.create({
  said: { marginBottom: 14, color: af.textPrimary },
  empty: { paddingVertical: 18 },
  after: { marginTop: 14 },
  pill: {
    minHeight: 36, borderRadius: 999, borderWidth: 1, borderColor: af.border,
    paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center',
  },
  pillText: { fontFamily: 'Inter_500Medium', fontSize: 13, color: af.textPrimary },
});
