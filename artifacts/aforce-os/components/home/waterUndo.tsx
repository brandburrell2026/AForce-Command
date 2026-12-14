/**
 * Undo for a water log made from Home.
 *
 * Home's confirmation closes on its own after a moment, so the way to take a
 * log back lives here instead: one line under the offline banner that names
 * the log and offers Undo. It stays until the next log replaces it.
 *
 * Truth rules:
 * - The line is built only from the store's settled cycle result, which the
 *   store sets from the log the server returned. A failed write never has one.
 * - Undo is offered only for a log the server confirmed (`intake-<id>`). A log
 *   still waiting in the offline queue has no server id to take back, so it
 *   gets no line at all; the offline banner already says it is waiting.
 * - One line takes back exactly one log, once. The store's `undoIntake` does
 *   the reversal; nothing is recomputed here.
 */
import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useActionsSlice } from '@/store/slices';
import { af } from '@/theme';

/** The server's own id for a landed intake, or null when there is none to take back. */
export function undoableIntakeId(id: string | null | undefined): string | null {
  return typeof id === 'string' && /^intake-\d+$/.test(id) ? id : null;
}

export interface SavedWater {
  handle: string;
  /** What the server recorded, e.g. "16 oz Water". */
  label: string;
}

/** The saved log a settled cycle result names, or null when it cannot be undone. */
export function savedWaterFrom(result: { id: string; recordedLabel: string } | null | undefined): SavedWater | null {
  const handle = undoableIntakeId(result?.id);
  return handle && result ? { handle, label: result.recordedLabel } : null;
}

export function waterUndoLine(saved: SavedWater, undone: boolean): string {
  return undone ? 'Undone. Nothing counts from it.' : `${saved.label} logged.`;
}

interface UndoActions {
  undoIntake: (cycleResultId: string) => Promise<boolean>;
}

export interface WaterUndo {
  saved: SavedWater | null;
  undone: boolean;
  busy: boolean;
  /** Call with the settled cycle result of a log this screen made. */
  note: (result: { id: string; recordedLabel: string } | null | undefined) => void;
  undo: () => Promise<void>;
}

export function useWaterUndo(): WaterUndo {
  const { undoIntake } = useActionsSlice<UndoActions>();
  const [saved, setSaved] = React.useState<SavedWater | null>(null);
  const [undone, setUndone] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const busyRef = React.useRef(false);

  const note = React.useCallback((result: { id: string; recordedLabel: string } | null | undefined) => {
    // A new log replaces the line. One that cannot be undone clears it, so an
    // older Undo is never left standing beside a newer log.
    setSaved(savedWaterFrom(result));
    setUndone(false);
  }, []);

  const undo = React.useCallback(async () => {
    if (!saved || undone || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      // `undoIntake` raises its own alert when the request fails. It returns
      // false without one only when it refused to start (a write in flight).
      const ok = await undoIntake(saved.handle);
      if (ok) setUndone(true);
    } catch {
      Alert.alert('Not undone', 'That drink is still in your log. Try again.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [saved, undone, undoIntake]);

  return { saved, undone, busy, note, undo };
}

export function WaterUndoRow({ undo }: { undo: WaterUndo }) {
  if (!undo.saved) return null;
  const line = waterUndoLine(undo.saved, undo.undone);
  return (
    <View style={styles.row} testID="home-water-saved">
      <Text style={styles.text}>{line}</Text>
      {!undo.undone ? (
        <Pressable
          onPress={() => { void undo.undo(); }}
          disabled={undo.busy}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={`Undo. ${line}`}
          accessibilityState={{ disabled: undo.busy }}
          style={styles.button}
          testID="home-water-undo"
        >
          <Text style={styles.undo}>{undo.busy ? 'Undoing…' : 'Undo'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  text: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 12.5, lineHeight: 18, color: af.textSecondary },
  button: { minHeight: 44, justifyContent: 'center' },
  undo: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: af.textPrimary, textDecorationLine: 'underline' },
});
