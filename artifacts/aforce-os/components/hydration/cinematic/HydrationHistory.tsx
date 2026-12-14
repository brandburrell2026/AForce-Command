/**
 * HydrationHistory — the History section of the Hydration tab, as in the
 * app prototype: a Week / Month switch, one read-out line for the day the
 * member tapped, and one column of cells per day against the starting target.
 *
 * `HydrationHistoryChart` is presentation only. `HydrationHistory` loads past
 * days through the existing read-only daily-totals request. The chart is
 * always drawn: today's column comes from the live total, and if the past
 * totals cannot be read those days are simply empty. It never writes.
 *
 * Founder ruling 2026-12-13 (Brandon): the chart is back on the tab,
 * reversing D10 of 2026-11-29. The row to the full history screen stays.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { af, withAlpha } from '@/theme';
import { fetchJournalRollups } from '@/services/realApi';
import {
  HISTORY_SEGMENTS,
  historyBars,
  historyLitCells,
  historyReadout,
  historySpoken,
  historyTargetLine,
  type HistoryBar,
  type HistoryRange,
} from './hydrationHistoryLogic';

const CELL = 6;
const CELL_GAP = 2;
const PLOT_HEIGHT = HISTORY_SEGMENTS * CELL + (HISTORY_SEGMENTS - 1) * CELL_GAP;
const MONO = 'IBMPlexMono_400Regular';
const CELLS = Array.from({ length: HISTORY_SEGMENTS }, (_, i) => i);

export interface HydrationHistoryChartProps {
  range: HistoryRange;
  onRange: (r: HistoryRange) => void;
  bars: HistoryBar[];
  targetOz: number;
  /** 0–1 from the bottom. */
  targetLine: number;
  /** The day whose read-out shows (a day key). */
  selected: string;
  onSelect: (date: string) => void;
  /** "WED · 042 OZ · 044% · MOMENT" */
  readout: string;
  /** Each column in full words, by day key. */
  spoken: Record<string, string>;
}

export function HydrationHistoryChart({ range, onRange, bars, targetOz, targetLine, selected, onSelect, readout, spoken }: HydrationHistoryChartProps) {
  const targetRow = Math.round(targetLine * HISTORY_SEGMENTS);
  return (
    <View testID="hydration-history">
      <View style={styles.head}>
        <Text style={styles.eyebrow}>HISTORY</Text>
        <View style={styles.seg} accessibilityRole="tablist">
          {(['Week', 'Month'] as const).map((k) => {
            const on = range === k;
            return (
              <Pressable
                key={k}
                onPress={() => onRange(k)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.segItem, on && styles.segItemOn]}
                testID={`hydration-history-${k.toLowerCase()}`}
              >
                <Text style={[styles.segText, on && styles.segTextOn]}>{k}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.readoutRow}>
          <View style={styles.readoutDot} />
          <Text style={styles.readout} numberOfLines={1} accessibilityLiveRegion="polite" testID="hydration-history-readout">
            {readout}
          </Text>
        </View>
        <View style={styles.plot}>
          {targetRow > 0 ? (
            <View style={[styles.targetLine, { bottom: targetRow * (CELL + CELL_GAP) - CELL_GAP / 2 }]} pointerEvents="none">
              <Text style={styles.targetLabel}>{String(Math.round(targetOz)).padStart(3, '0')}</Text>
            </View>
          ) : null}
          <View style={[styles.cols, range === 'Month' && styles.colsMonth]}>
            {bars.map((b) => {
              const lit = historyLitCells(b);
              const on = b.date === selected;
              return (
                <Pressable
                  key={b.date}
                  onPress={() => onSelect(b.date)}
                  style={[styles.col, on && styles.colOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={spoken[b.date] ?? b.date}
                  testID={`hydration-history-day-${b.date}`}
                >
                  {b.hasMoment ? <View style={styles.momentMark} testID={`hydration-history-moment-${b.date}`} /> : null}
                  {CELLS.map((k) => (
                    <View
                      key={k}
                      style={[
                        styles.cell,
                        k < lit
                          ? b.isToday && k === lit - 1
                            ? styles.cellLead
                            : b.metTarget
                              ? styles.cellMet
                              : styles.cellUnder
                          : b.oz == null && k === 0
                            ? styles.cellStub
                            : null,
                      ]}
                    />
                  ))}
                </Pressable>
              );
            })}
          </View>
        </View>
        {range === 'Week' ? (
          <View style={styles.labels}>
            {bars.map((b) => (
              <Text key={b.date} style={[styles.dayLabel, b.date === selected && styles.dayLabelOn]}>{b.label}</Text>
            ))}
          </View>
        ) : null}
      </View>
      <Text style={styles.note}>
        Bars show what you logged against your starting target. Red marks are Moments. Missed days aren't flagged.
      </Text>
    </View>
  );
}

export function HydrationHistory({
  targetOz,
  todayOz,
  momentDays,
}: {
  targetOz: number;
  todayOz: number;
  /** Day keys (YYYY-MM-DD) that have a Moment. */
  momentDays?: ReadonlySet<string>;
}) {
  const [range, setRange] = React.useState<HistoryRange>('Week');
  const [days, setDays] = React.useState<{ date: string; oz: number | null }[]>([]);
  const [picked, setPicked] = React.useState<string | null>(null);

  React.useEffect(() => {
    let live = true;
    fetchJournalRollups(30)
      .then((rows) => {
        if (!live) return;
        setDays(rows.map((r) => ({ date: r.date, oz: r.snapshotsCount > 0 ? r.endOzConsumed : null })));
      })
      .catch(() => {
        // Past totals unavailable: the chart still draws, with today's column
        // from the live total and the unknown days left empty.
        if (live) setDays([]);
      });
    return () => {
      live = false;
    };
  }, []);

  const now = new Date();
  const bars = historyBars(days, targetOz, now, todayOz, range, momentDays);
  // Today is read out until the member taps another day that is on the chart.
  const shown = bars.find((b) => b.date === picked) ?? bars.find((b) => b.isToday) ?? bars[bars.length - 1]!;
  const spoken: Record<string, string> = {};
  for (const b of bars) spoken[b.date] = historySpoken(b, now);
  return (
    <HydrationHistoryChart
      range={range}
      onRange={setRange}
      bars={bars}
      targetOz={targetOz}
      targetLine={historyTargetLine(bars, targetOz)}
      selected={shown.date}
      onSelect={setPicked}
      readout={historyReadout(shown, targetOz, now, range)}
      spoken={spoken}
    />
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, marginBottom: 12 },
  eyebrow: { fontFamily: MONO, fontSize: 11, letterSpacing: 2, color: af.textSecondary },
  seg: { flexDirection: 'row', borderWidth: 1, borderColor: af.border, borderRadius: 999, padding: 3, gap: 2 },
  segItem: { minHeight: 30, paddingHorizontal: 16, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segItemOn: { backgroundColor: af.primaryFill },
  segText: { fontFamily: 'Inter_500Medium', fontSize: 13, color: af.textSecondary },
  segTextOn: { color: af.onPrimaryFill, fontFamily: 'Inter_600SemiBold' },
  card: { backgroundColor: af.surface, borderWidth: 1, borderColor: af.border, borderRadius: 20, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12 },
  readoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingBottom: 14,
    marginBottom: 22,
    borderBottomWidth: 1,
    borderBottomColor: af.divider,
  },
  readoutDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: af.textPrimary },
  readout: { flex: 1, fontFamily: MONO, fontSize: 10.5, letterSpacing: 1.4, color: af.textPrimary, fontVariant: ['tabular-nums'] },
  plot: { height: PLOT_HEIGHT },
  targetLine: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderTopColor: af.border, borderStyle: 'dashed', alignItems: 'flex-end' },
  targetLabel: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 1, color: af.textTertiary, marginTop: -14 },
  cols: { flexDirection: 'row', height: PLOT_HEIGHT, gap: 6 },
  colsMonth: { gap: 2 },
  // Cells stack from the bottom up, so cell 0 is the lowest.
  col: { flex: 1, flexDirection: 'column-reverse', gap: CELL_GAP, borderRadius: 3 },
  colOn: { backgroundColor: withAlpha(af.textPrimary, 0.06) },
  cell: { height: CELL, borderRadius: 1.5, backgroundColor: withAlpha(af.textPrimary, 0.05) },
  cellMet: { backgroundColor: af.textPrimary },
  // A day under the target is a dimmer column. It is not marked as missed.
  cellUnder: { backgroundColor: withAlpha(af.textPrimary, 0.42) },
  // Today's top cell is the brightest mark on the chart.
  cellLead: { backgroundColor: af.textPrimary },
  cellStub: { backgroundColor: withAlpha(af.textPrimary, 0.16) },
  // The one small red mark for a day that has a Moment (prototype).
  momentMark: { position: 'absolute', top: -12, alignSelf: 'center', width: 5, height: 5, borderRadius: 2.5, backgroundColor: af.red },
  labels: { flexDirection: 'row', gap: 6, marginTop: 8 },
  dayLabel: { flex: 1, textAlign: 'center', fontFamily: MONO, fontSize: 9.5, letterSpacing: 1, color: af.textTertiary },
  dayLabelOn: { color: af.textPrimary },
  note: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, color: af.textSecondary, marginTop: 10 },
});
