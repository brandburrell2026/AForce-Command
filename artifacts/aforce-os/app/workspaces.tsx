/**
 * /workspaces — the Workspaces hub (Founder demo v7.1, slice S4). Opened from
 * Profile's Workspaces row. Closed (back to Home) when this build opens no
 * workspace, so a public build never shows an empty or promising page.
 */
import React from 'react';
import { Redirect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFeatureFlags } from '@/store/useAppStore';
import { WorkspacesView } from '@/components/workspaces/WorkspacesView';
import { availableWorkspaces } from '@/components/workspaces/workspacesLogic';

export default function WorkspacesRoute() {
  const flags = useFeatureFlags();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const workspaces = availableWorkspaces(flags);
  if (workspaces.length === 0) return <Redirect href="/" />;
  return (
    <WorkspacesView
      workspaces={workspaces}
      topInset={insets.top}
      bottomInset={insets.bottom}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      onOpen={(w) => router.push(w.route)}
    />
  );
}
