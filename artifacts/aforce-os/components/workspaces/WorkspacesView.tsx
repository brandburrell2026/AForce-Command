/**
 * WorkspacesView — the Workspaces hub (Founder demo v7.1, slice S4), as a
 * view. Back, a mono eyebrow, "Workspaces.", one line, then one card per
 * workspace this build actually opens, each marked ◆ Restricted.
 *
 * No viewer-switch segment and no "sample workspaces" note: both are demo
 * furniture. No photographs: the demo's are third-party.
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AFPhotoCard } from '@/components/ui/AFPhotoCard';
import { AFTag } from '@/components/ui/AFTag';
import { Icon } from '@/components/Icon';
import { af } from '@/theme';
import { WORKSPACES_EYEBROW, WORKSPACES_LINE, WORKSPACES_TITLE, type Workspace } from './workspacesLogic';

export interface WorkspacesViewProps {
  workspaces: Workspace[];
  onBack: () => void;
  onOpen: (w: Workspace) => void;
  topInset?: number;
  bottomInset?: number;
}

export function WorkspacesView({ workspaces, onBack, onOpen, topInset = 0, bottomInset = 0 }: WorkspacesViewProps) {
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingTop: topInset + 8, paddingBottom: bottomInset + 32 }]}
      testID="workspaces-screen"
    >
      <Pressable onPress={onBack} style={styles.back} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back" testID="workspaces-back">
        <Icon name="chevron-left" size={16} color={af.textPrimary} />
        <Text style={styles.backText}>Back</Text>
      </Pressable>
      <Text style={styles.eyebrow}>{WORKSPACES_EYEBROW.toUpperCase()}</Text>
      <Text style={styles.title} accessibilityRole="header">
        {WORKSPACES_TITLE}
      </Text>
      <Text style={styles.line}>{WORKSPACES_LINE}</Text>
      <View style={styles.cards}>
        {workspaces.map((w) => (
          <AFPhotoCard
            key={w.key}
            badge={<AFTag label="Restricted" tone="restricted" />}
            title={w.title}
            subtitle={w.line}
            minHeight={236}
            titleSize="large"
            onPress={() => onOpen(w)}
            testID={`workspace-${w.key}`}
          >
            <Text style={styles.action}>{w.action} →</Text>
          </AFPhotoCard>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: af.canvas },
  content: { paddingHorizontal: 16 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44, alignSelf: 'flex-start' },
  backText: { fontFamily: 'Inter_400Regular', fontSize: 15, color: af.textPrimary, textDecorationLine: 'underline' },
  eyebrow: { fontFamily: 'IBMPlexMono_400Regular', fontSize: 11, letterSpacing: 2, color: af.textSecondary, marginTop: 14 },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 40, lineHeight: 46, letterSpacing: -1.4, color: af.textPrimary, marginTop: 6 },
  line: { fontFamily: 'Inter_400Regular', fontSize: 16, lineHeight: 23, color: af.textPrimary, opacity: 0.88, marginTop: 4 },
  cards: { gap: 16, marginTop: 22 },
  action: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: af.textPrimary },
});
