/**
 * orb-check route — dev/demo-only harness for the One Breath orb.
 *
 * Same guard as the gallery route: it opens only in a development build or a
 * build that sets `EXPO_PUBLIC_DEMO_MODE`, and redirects home everywhere else,
 * so members never see it. It exists so the orb can be seen running, in every
 * state, before it is wired into a screen members use.
 *
 * The level here is a TEST level chosen on this screen. It is not a
 * microphone, and the screen says so.
 *
 * Deep link: /orb-check?state=<state>&level=<0..1>&social=1
 *
 * With `view=conversation` it draws the One Breath conversation view itself in
 * the asked state, with fixed sample lines and a banner that says so. Nothing
 * is saved, sent or sealed from here: every handler does nothing.
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useSharedValue } from 'react-native-reanimated';

import { Orb } from '@/components/oneBreath/Orb';
import { OneBreathConversation } from '@/components/oneBreath/OneBreathConversation';
import type { ConversationItem } from '@/utils/oneBreath/conversation';
import { DEMO_MODE } from '@/services/demoMode';
import { af, afType } from '@/theme';
import type { OrbState } from '@/utils/oneBreath/orbMotion';

const STATES: readonly OrbState[] = ['standby', 'listening', 'operating', 'awaiting_seal', 'sealed', 'quiet'];
const LEVELS = [0, 0.3, 0.6, 0.9] as const;

/** The status word the conversation screen shows for each orb state. */
const STATUS: Record<OrbState, string> = {
  standby: 'Standby',
  listening: 'Listening',
  operating: 'Operating',
  awaiting_seal: 'Awaiting seal',
  sealed: 'Sealed',
  quiet: 'Quiet',
};

/** Sample lines for this check screen only. Not a member's plan. */
const SAMPLE_ASK: ConversationItem[] = [
  { kind: 'me', key: 'm1', text: 'Sample: long run Saturday at 7.' },
  { kind: 'ai', key: 'a1', text: 'Sample reply. Here is what I heard.' },
  { kind: 'heard', key: 'h1', rows: [{ label: 'What', value: 'Long run' }, { label: 'When', value: 'Saturday 7:00 AM' }] },
];
const SAMPLE_PLAN: ConversationItem[] = [
  ...SAMPLE_ASK,
  { kind: 'plan', key: 'p1', rows: [{ at: '6:15 AM', text: 'Sample step one' }, { at: '6:45 AM', text: 'Sample step two' }] },
];
const noop = () => {};

function ConversationCheck({ state, level, social }: { state: OrbState; level: number; social: boolean }) {
  const testLevel = useSharedValue(level);
  const items = state === 'standby' ? [] : state === 'listening' || state === 'operating' ? SAMPLE_ASK : SAMPLE_PLAN;
  return (
    <View style={styles.screen}>
      <OneBreathConversation
        social={social}
        status={STATUS[state]}
        items={items}
        awaitingSeal={state === 'awaiting_seal'}
        sealed={state === 'sealed'}
        quiet={state === 'quiet'}
        micLevel={testLevel}
        onSeal={noop}
        onChoice={noop}
        onUndo={noop}
        onClose={noop}
        onTalk={noop}
        voiceAvailable={false}
        voiceListening={state === 'listening'}
        words=""
        onChangeWords={noop}
        onSend={noop}
        prompt="What's coming?"
      />
      <Text pointerEvents="none" style={styles.banner} testID="orb-check-sample-banner">CHECK SCREEN · SAMPLE LINES · NOTHING IS SAVED</Text>
    </View>
  );
}

export default function OrbCheckRoute() {
  const params = useLocalSearchParams<{ state?: string; level?: string; social?: string; view?: string }>();
  const asked = STATES.find((s) => s === params.state);
  const askedLevel = Number(params.level);
  const [state, setState] = React.useState<OrbState>(asked ?? 'standby');
  const [level, setLevel] = React.useState(Number.isFinite(askedLevel) ? Math.min(1, Math.max(0, askedLevel)) : 0);
  const [social, setSocial] = React.useState(params.social === '1');
  // A second deep link to this screen lands on the same mounted route.
  React.useEffect(() => {
    if (asked) setState(asked);
  }, [asked]);
  const testLevel = useSharedValue(level);
  React.useEffect(() => {
    testLevel.value = level;
  }, [level, testLevel]);

  if (!__DEV__ && !DEMO_MODE) return <Redirect href="/" />;
  if (params.view === 'conversation') return <ConversationCheck state={state} level={level} social={social} />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.body}>
      <Text style={styles.label} testID="orb-check-state">{state.replace('_', ' ').toUpperCase()}</Text>
      <Orb state={state} size={290} micLevel={testLevel} social={social} />
      <Text style={styles.note}>TEST LEVEL {level.toFixed(1)} · NOT A MICROPHONE</Text>
      <View style={styles.row}>
        {STATES.map((s) => (
          <Pressable key={s} onPress={() => setState(s)} style={[styles.chip, s === state && styles.chipOn]} accessibilityRole="button" testID={`orb-check-${s}`}>
            <Text style={[styles.chipText, s === state && styles.chipTextOn]}>{s.replace('_', ' ')}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.row}>
        {LEVELS.map((l) => (
          <Pressable key={l} onPress={() => setLevel(l)} style={[styles.chip, l === level && styles.chipOn]} accessibilityRole="button">
            <Text style={[styles.chipText, l === level && styles.chipTextOn]}>level {l}</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => setSocial((v) => !v)} style={[styles.chip, social && styles.chipOn]} accessibilityRole="button">
          <Text style={[styles.chipText, social && styles.chipTextOn]}>social</Text>
        </Pressable>
      </View>
      <View style={styles.sizes}>
        <Orb state={state} size={176} micLevel={testLevel} social={social} />
        <Orb state={state} size={64} micLevel={testLevel} social={social} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: af.canvas },
  body: { alignItems: 'center', paddingTop: 72, paddingBottom: 48, gap: 14 },
  label: { ...afType.eyebrow, color: af.textPrimary },
  note: { ...afType.micro, color: af.textTertiary },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: af.border },
  chipOn: { backgroundColor: af.primaryFill, borderColor: af.primaryFill },
  chipText: { ...afType.micro, color: af.textSecondary },
  chipTextOn: { color: af.onPrimaryFill },
  banner: { ...afType.micro, color: af.textTertiary, position: 'absolute', top: 44, left: 0, right: 0, textAlign: 'center' },
  sizes: { flexDirection: 'row', alignItems: 'center', gap: 24, marginTop: 8 },
});
