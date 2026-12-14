/**
 * MomentsCinematic — the Moments tab, Founder demo v7.1 layout (slice S5,
 * docs/visual-parity/v7-1):
 *
 *   title      "Moments" and the Profile entry
 *   Coming up  one card per upcoming Moment: its name, "Today · 2:00 PM",
 *              and a chevron, or a red dot and "· Sealed" once it is sealed
 *   Done       the same cards, quieter
 *   Playbook   "your approved lessons", only where that screen exists
 *   More       Calendar, Protocols, Travel
 *
 * Decisions (Brandon, 2026-11-29): no worlds strip (there is no worlds
 * feature yet), and no hero or "Plan a Moment" button: the Breath orb plans.
 * With nothing planned, the empty card keeps one way to plan.
 *
 * Red is used once, for the sealed dot: sealed is the Lock-In state, and
 * Lock-In is the brand's red word. It is never a status colour.
 * Presentation only: every string and row arrives as a prop.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { af, afLayout, AF_MAX_DISPLAY_FONT_SCALE } from '@/theme';
import type { MomentRowModel } from './momentsCinematicLogic';

export interface MomentsLink {
  title: string;
  sub: string;
  onPress: () => void;
  testID?: string;
}

export interface MomentsCinematicProps {
  profileEntry?: React.ReactNode;
  /** Sealed Moments under way. Drawn first, under "NOW"; absent when there are none. */
  live?: MomentRowModel[];
  upcoming: MomentRowModel[];
  done: MomentRowModel[];
  onPressRow: (id: string) => void;
  /** Shown only when nothing is coming up. */
  empty: { title: string; sub: string; actionLabel: string; onPlan: () => void };
  /** "Playbook · your approved lessons": only where /remembers exists. */
  playbook?: { line: string; onPress: () => void } | null;
  links: MomentsLink[];
  /** Flag-gated entries the container keeps above the lists. */
  children?: React.ReactNode;
}

function Card({ row, onPress, muted }: { row: MomentRowModel; onPress: () => void; muted?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${row.title}. ${row.sub}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      testID={`moments-row-${row.id}`}
    >
      <View style={styles.cardText}>
        <Text style={[styles.cardTitle, muted && styles.cardTitleMuted]}>{row.title}</Text>
        <Text style={styles.cardSub}>{row.sub}</Text>
      </View>
      {row.sealed ? (
        <View style={styles.sealedDot} testID={`moments-row-${row.id}-sealed`} />
      ) : row.pill === 'Done' ? (
      // Upcoming rows carry a chevron (or the sealed dot); only Done keeps its word.
        <Text style={styles.pillText}>{row.pill}</Text>
      ) : (
        <Text style={styles.chev}>›</Text>
      )}
    </Pressable>
  );
}

export function MomentsCinematic(p: MomentsCinematicProps) {
  return (
    <View testID="moments-cinematic">
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.title} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>
          Moments
        </Text>
        {p.profileEntry}
      </View>

      {p.children}

      {p.live && p.live.length > 0 ? (
        <>
          <Text style={styles.eyebrow}>NOW</Text>
          <View style={styles.list} testID="moments-now">
            {p.live.map((r) => (
              <Card key={r.id} row={r} onPress={() => p.onPressRow(r.id)} />
            ))}
          </View>
        </>
      ) : null}

      {/* With a Moment under way and nothing after it, "Your first Moment" would be untrue. */}
      {p.upcoming.length === 0 && p.live && p.live.length > 0 ? null : <Text style={styles.eyebrow}>COMING UP</Text>}
      {p.upcoming.length > 0 ? (
        <View style={styles.list}>
          {p.upcoming.map((r) => (
            <Card key={r.id} row={r} onPress={() => p.onPressRow(r.id)} />
          ))}
        </View>
      ) : p.live && p.live.length > 0 ? null : (
        <View style={styles.empty} testID="moments-empty">
          <Text style={styles.emptyTitle}>{p.empty.title}</Text>
          <Text style={styles.emptySub}>{p.empty.sub}</Text>
          <Pressable
            onPress={p.empty.onPlan}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
            testID="moments-plan"
          >
            <Text style={styles.primaryLabel}>{p.empty.actionLabel}</Text>
          </Pressable>
        </View>
      )}

      {p.done.length > 0 ? (
        <>
          <Text style={styles.eyebrow}>DONE</Text>
          <View style={styles.list}>
            {p.done.map((r) => (
              <Card key={r.id} row={r} muted onPress={() => p.onPressRow(r.id)} />
            ))}
          </View>
        </>
      ) : null}

      {p.playbook ? (
        <>
          <Text style={styles.eyebrow}>PLAYBOOK · YOUR APPROVED LESSONS</Text>
          <Pressable
            onPress={p.playbook.onPress}
            accessibilityRole="button"
            accessibilityLabel={`Playbook. ${p.playbook.line}`}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            testID="moments-playbook"
          >
            <Text style={[styles.cardSub, styles.playbookLine]}>{p.playbook.line}</Text>
            <Text style={styles.chev}>›</Text>
          </Pressable>
        </>
      ) : null}

      {p.links.length > 0 ? (
        <>
          <Text style={styles.eyebrow}>MORE</Text>
          <View style={styles.list}>
            {p.links.map((l) => (
              <Pressable
                key={l.title}
                onPress={l.onPress}
                accessibilityRole="button"
                accessibilityLabel={`${l.title}. ${l.sub}`}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                testID={l.testID}
              >
                <View style={styles.cardText}>
                  <Text style={styles.cardTitle}>{l.title}</Text>
                  <Text style={styles.cardSub}>{l.sub}</Text>
                </View>
                <Text style={styles.chev}>›</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

const MONO = 'IBMPlexMono_400Regular';

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginTop: 12, marginBottom: 18 },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 32, lineHeight: 38, letterSpacing: -1, color: af.textPrimary },
  eyebrow: { fontFamily: MONO, fontSize: 11, letterSpacing: 2, color: af.textSecondary, marginTop: 18, marginBottom: 10 },
  list: { gap: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 66,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: afLayout.radiusTile,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    backgroundColor: af.surface,
  },
  pressed: { opacity: 0.72 },
  cardText: { flex: 1, gap: 3 },
  cardTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 16, color: af.textPrimary },
  cardTitleMuted: { color: af.textSecondary },
  cardSub: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, color: af.textSecondary },
  playbookLine: { flex: 1 },
  sealedDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: af.red, marginRight: 4 },
  chev: { fontFamily: 'Inter_400Regular', fontSize: 20, color: af.textSecondary },
  pillText: { fontFamily: 'Inter_400Regular', fontSize: 12, color: af.textSecondary },
  empty: {
    backgroundColor: af.surface,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    borderRadius: afLayout.radiusPanel,
    padding: 18,
    gap: 6,
  },
  emptyTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 20, color: af.textPrimary },
  emptySub: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20, color: af.textSecondary },
  primary: {
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: af.primaryFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    marginTop: 10,
  },
  primaryLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: af.onPrimaryFill },
});
