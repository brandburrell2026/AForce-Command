/**
 * PerformanceSignalV3 — the Hydration tab's "Command History / Performance
 * Signal" screen (founder comps 2026-08-11), rendered only when
 * `signal_v3_dashboard_enabled` is on.
 *
 * BUILD-61 CORRECTION — this is a DETAIL surface, not the Hydration tab. It
 * used to be returned by `app/(tabs)/journal.tsx` ahead of HydrationScreenV2,
 * which made the hydration dashboard unreachable in production. It is now the
 * pushed route `app/performance-signal.tsx`, reached from the Hydration root's
 * "Performance Signal" row, and takes an `onBack` handler from that route.
 * Nothing below this line changed with the move.
 *
 * HONEST-DATA CONTRACT (see signalV3Presentation.ts):
 *  - Every row renders the server's real per-day `JournalRollup`s
 *    (GET /journal/rollups — the same source the shipped Journal uses).
 *  - Chips carry only rollup metrics: real end-of-day oz, the rollup's own
 *    Peak+Balanced time share ("in band"), and snapshotsCount labeled
 *    "checks" — never "commands" (snapshots are engine checks, not issued
 *    commands), and no per-day streak (the rollup has none).
 *  - Offline/failed fetch shows the same error posture as the shipped
 *    Journal; an empty account shows an empty state — never sample rows.
 *  - Band pills/accents: shipped day-card thresholds tinted by the same
 *    homePresentation accents as the Home arc and Protocol ring.
 *
 * WAVE-5 EXPERIENCE PASS — one signal leads, detail is one tap deeper.
 * The default view used to carry four competing layers: a 56pt week average, a
 * bar chart, seven equal-weight day cards each with a tinted band pill and
 * three dotted metric chips, and a five-row "Weekly averages" card whose first
 * row repeated the 56pt number verbatim. Roughly thirty numerals, no hierarchy.
 * Now the week average is the only dominant number; the day rows state day /
 * band / score and nothing else; per-day metrics and the weekly aggregates live
 * in ONE AFDisclosureSheet (the repo's established disclosure pattern — see
 * ProtocolScreenV2's "why this plan"), driven by a single `detail` state.
 *
 * EVIDENCE, not decoration: the average wears the shipped ConfidenceChip
 * (completenessChip) so "78" is never read without knowing how many of the
 * seven days are actually behind it. Inside the sheet, a day's LOGGED ounces
 * and the engine's INTERPOLATED score / in-band share are grouped separately
 * and the check count that produced the estimates is stated — an interpolation
 * across a handful of checks must not look like a measurement.
 *
 * BLACK ISSUE RESTYLE (PR 5, presentation only) — the screen head is the AFORCE
 * wordmark (AFMasthead) over AFTopBar's red breadcrumb + statement, which keeps
 * the pushed route's back control and the Concierge action. The summary card
 * pairs the week average with a seven-slot strip (one slot per calendar day of
 * the window: a bar for an OBSERVED day, an empty well for a day with no
 * reading — never a fabricated bar), and each day row is a card with a left
 * accent rail, mono meta drawn from the rollup's own fields, the band word and
 * the score. A DEPLETED day uses the alert card. Band colours stay
 * system-sourced (D3) and red text stays `af.redText` (D1).
 *
 * `fixtureRollups` exists ONLY for the demo gallery / tests (production
 * builds never pass it): it skips the network and renders the given days.
 */
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  RefreshControl,
  AccessibilityInfo,
  Platform,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  AFScreen,
  AFMasthead,
  AFTopBar,
  AFCard,
  AFStatusBadge,
  AFDisclosureSheet,
  AFInlineErrorRow,
  AFSecondaryButton,
  AFTextButton,
  type AFStatusTone,
  type AFTopBarAction,
} from '@/components/ui';
import { SignalSkeleton } from './SignalSkeleton';
import { Icon } from '@/components/Icon';
import { ConfidenceChip } from '@/components/ConfidenceChip';
import { completenessChip } from '@/utils/confidence/confidenceChip';
import { af, afType, afLayout, Spacing, AF_MAX_DISPLAY_FONT_SCALE } from '@/theme';
import { useAFEyebrowType } from '@/hooks/useAFEyebrowType';
import type { JournalRollup } from '@/types';
import { fetchJournalRollups } from '@/services/realApi';
import { computeRecapStats } from '@/utils/journalRecapStats';
import { classifyStreakEligibility, observedRows, reportedSpanDays } from '@/utils/scoring/boundarySeries';
import {
  buildDayViews,
  buildWeekStrip,
  accentTextForScore,
  EM_DASH,
  historyCompletenessLevel,
  weeklyAvgOz,
  weeklyChecks,
  weeklyInBandAvg,
  weeklyTotalOz,
  type SignalDayView,
} from './signalV3Presentation';

const RANGE_DAYS = 7;

/** Which detail the single disclosure sheet is showing; null = closed. */
type Detail = { kind: 'week' } | { kind: 'day'; date: string };

function localTodayIso(): string {
  const d = new Date();
  const mm = `${d.getMonth() + 1}`.padStart(2, '0');
  const dd = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y!, m! - 1, d!)),
  );
}

/** One-letter weekday for the strip ("T", "F", …), locale-aware, UTC-anchored. */
function weekdayLetter(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, { weekday: 'narrow', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y!, m! - 1, d!)),
  );
}

/** Band → status tone. The tones resolve to the SAME system colours the band
 *  accents use (peak green, balanced cyan, recovering amber, depleted red), so
 *  the pill, the rail and the numeral can never disagree about the band. */
const BAND_TONE: Record<SignalDayView['bandKey'], AFStatusTone> = {
  peak: 'positive',
  balanced: 'info',
  recovering: 'caution',
  depleted: 'critical',
};

function weekdayName(weekday: number): string {
  // Anchor week: 2026-08-09 is a Sunday; weekday is 0(Sun)…6(Sat).
  return new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2026, 7, 9 + weekday)),
  );
}

/** Mount-fetch retry backoff — covers the cold-launch auth race (the Clerk
 *  token getter wires up only after ClerkAuthBridge mounts; a deep link
 *  straight to this tab can fetch before it) and transient network. */
const RETRY_DELAYS_MS = [1500, 4000];

export function PerformanceSignalV3({
  fixtureRollups,
  onBack,
  topBarActions,
}: {
  fixtureRollups?: JournalRollup[];
  /** Back handler for the PUSHED route (app/performance-signal.tsx). Omitted
   *  by the demo gallery, which mounts this screen with no stack under it.
   *  Passed as a prop rather than read from `useRouter()` here so the screen
   *  stays router-free and mountable from a fixture. */
  onBack?: () => void;
  /** Optional AFTopBar actions (e.g. the Ask Concierge entry), built by the
   *  route so this screen stays router-free and fixture-mountable. */
  topBarActions?: AFTopBarAction[];
}) {
  const { t } = useTranslation();
  const eyebrowType = useAFEyebrowType();
  const [rollups, setRollups] = React.useState<JournalRollup[] | null>(fixtureRollups ?? null);
  const [error, setError] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const [detail, setDetail] = React.useState<Detail | null>(null);

  const load = React.useCallback(async (): Promise<boolean> => {
    try {
      const r = await fetchJournalRollups(RANGE_DAYS);
      setRollups(r);
      setError(false);
      return true;
    } catch {
      // `rollups` is deliberately NOT touched. It used to take
      // `(prev) => prev ?? []`, which turned a thrown read into an EMPTY WEEK:
      // a 401 / 5xx / timeout became indistinguishable from an account that
      // genuinely has no tracked days, and — because `rollups` went non-null —
      // the loaded-transition announcement below fired "History loaded" over a
      // read that had failed. Null means UNKNOWN and stays unknown; a week
      // already on screen stays on screen (behind the stale notice). `error`
      // is the only thing a failure is allowed to assert.
      setError(true);
      return false;
    }
  }, []);

  React.useEffect(() => {
    if (fixtureRollups) return;
    let cancelled = false;
    void (async () => {
      if (await load()) return;
      for (const delay of RETRY_DELAYS_MS) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (cancelled) return;
        if (await load()) return;
      }
    })();
    return () => { cancelled = true; };
  }, [fixtureRollups, load]);

  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  }, [load]);

  const days: SignalDayView[] = React.useMemo(
    () => (rollups ? buildDayViews(rollups, localTodayIso()) : []),
    [rollups],
  );
  // One slot per calendar day of the window: a bar where a day was OBSERVED,
  // an empty well where it was not. Dates come from the caller's clock.
  const strip = React.useMemo(() => buildWeekStrip(days, localTodayIso(), RANGE_DAYS), [days]);
  // OBSERVED DAYS ONLY, on the way in. `computeRecapStats` is a naive
  // aggregator — it reads `avgScore` and `.length` with no observation gate —
  // and every other caller in the app hands it a pre-filtered population
  // (`journalShareContext` passes `recapStatsScope`; `computeRecapCardStats`
  // passes its `scorePopulation`). This screen was the one place that passed
  // the raw wire, which on the dense contract folds the server's sentinel
  // zeros into the week average, the peak, the best streak AND pins the
  // coverage chip to `rich` — the chip specifically is supposed to report how
  // much evidence is behind that average.
  const observed = React.useMemo(() => observedRows(rollups ?? []), [rollups]);
  const recap = React.useMemo(() => computeRecapStats([...observed]), [observed]);
  // THE DENOMINATOR IS THE MEMBER'S ELIGIBLE WINDOW, NOT THE REQUESTED ONE.
  // `RANGE_DAYS` is what the picker ASKED the server for; the response is
  // clamped to the member's own history floor, so a member three days old gets
  // three rows. Dividing their coverage by 7 told them "2 of 7 days tracked"
  // and handed them a sparse-evidence chip for a window they had covered
  // completely — measuring them against days that predate their account.
  // These are the same three windows this program keeps having to hold apart:
  // REQUESTED, ELIGIBLE, and OBSERVED. `reportedSpanDays` answers the middle
  // one; `recap.daysTracked` (from `observed`) answers the last.
  const eligibleDays = React.useMemo(() => reportedSpanDays(rollups ?? []), [rollups]);
  const chip = React.useMemo(
    () => completenessChip(historyCompletenessLevel(recap.daysTracked, eligibleDays)),
    [recap.daysTracked, eligibleDays],
  );
  // THE SAME QUESTION THE RECAP CARD ASKS, through the same helper. A
  // HydroState-derived streak is UNKNOWABLE across a day HydroState did not
  // observe — it may not be broken (that asserts a failure the member did not
  // have) and may not be skipped. `computeRecapStats` breaks the run at the
  // calendar gap and returns a real, smaller number; publishing it here while
  // the recap card suppresses the very same streak for the very same array is
  // the cross-surface disagreement this program keeps having to remove.
  const streakEligible = React.useMemo(
    () => classifyStreakEligibility(rollups ?? []).kind === 'eligible',
    [rollups],
  );

  // The spinner and the history occupy the same place, so a VoiceOver member
  // was never told the load finished. `accessibilityLiveRegion` covers Android;
  // iOS needs the explicit announcement, fired only on the loading→loaded
  // transition (the WeeklyReportV3 / RiskTimerDisplay pattern). A fixture
  // starts non-null, so the demo gallery never announces.
  const wasLoadingRef = React.useRef(rollups == null);
  React.useEffect(() => {
    if (rollups == null) {
      wasLoadingRef.current = true;
      return;
    }
    if (!wasLoadingRef.current) return;
    wasLoadingRef.current = false;
    if (Platform.OS !== 'ios') return;
    AccessibilityInfo.announceForAccessibility(t('signal.v3.loaded_a11y'));
  }, [rollups, t]);

  const dayNameOf = React.useCallback(
    (d: SignalDayView) =>
      d.dayLabel.kind === 'today'
        ? t('signal.v3.today')
        : d.dayLabel.kind === 'yesterday'
          ? t('signal.v3.yesterday')
          : weekdayName(d.dayLabel.weekday),
    [t],
  );

  const daysTrackedText = t('signal.v3.days_tracked', {
    n: recap.daysTracked,
    total: eligibleDays,
  });
  const detailDay = detail?.kind === 'day' ? days.find((d) => d.date === detail.date) : undefined;

  return (
    <AFScreen
      scroll
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        fixtureRollups ? undefined : (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={af.textTertiary}
          />
        )
      }
    >
      {/* Build-61: this screen is pushed from the Hydration root now, so it
          gets AFTopBar's back control (spec §4.2 — a back control is used only
          when the destination is not a root tab; it is no longer a root tab).
          Black Issue: the AFORCE wordmark leads (AFMasthead, wordmark only);
          AFTopBar then carries the red breadcrumb, the statement, the back
          control and the Concierge action — the route-owned controls. */}
      <AFMasthead testID="signal-v3-masthead" />
      <AFTopBar
        onBack={onBack}
        actions={topBarActions}
        eyebrow={`${t('tabs.hydration')} / ${t('signal.v3.eyebrow')}`}
        title={`${t('signal.v3.title')}.`}
      />

      {/* BUILD-61 CORRECTION — the regions below are SIBLINGS, not one nested
          ternary. They used to be a single `loading : empty-or-error : history`
          chain, which had two consequences the device QA caught: a failed read
          rendered in the SAME block as an empty account (the only difference
          was which strings it passed), and it replaced the entire body — the
          member lost the week they already had, the disclosure affordances and
          every section at once, because one fetch threw. Failure is now its own
          branch, rendered ABOVE whatever the screen can still show, and each
          history-dependent section is guarded by the data IT needs, so a
          section that cannot render takes only itself down. */}

      {/* WHAT BROKE — a stale week and an unknown week are different facts, so
          they get different sentences. Both offer the SAME existing retry
          (`onRefresh`), never a second fetch path. */}
      {error ? (
        <View style={styles.staleWrap}>
          {days.length > 0 ? (
            /* A refresh that fails once history is already on screen used to
               say NOTHING: the pull-to-refresh spinner retracted, `error` went
               true, and the week stayed exactly as it was — last week's numbers
               presented with the authority of a fresh read. This row names what
               happened, what still works, and offers the same retry. It appears
               ABOVE the average it qualifies, for the same reason the
               completeness chip shares the average's card. */
            <AFInlineErrorRow
              message={t('signal.v3.stale_notice')}
              onRetry={() => void onRefresh()}
              retryLabel={t('signal.v3.retry')}
              testID="signal-v3-stale"
            />
          ) : (
            /* Nothing on screen for the notice to qualify — so it states the
               read itself failed rather than describing days that aren't
               there. */
            <AFInlineErrorRow
              message={t('signal.v3.load_failed')}
              onRetry={() => void onRefresh()}
              retryLabel={t('signal.v3.retry')}
              testID="signal-v3-load-error"
            />
          )}
        </View>
      ) : null}

      {/* EMPTY — reachable ONLY with `rollups` non-null, i.e. a read that
          SUCCEEDED and returned no days. It can no longer stand in for a read
          that failed. */}
      {rollups !== null && days.length === 0 ? (
        <View style={styles.stateWrap} accessibilityLiveRegion="polite" testID="signal-v3-empty">
          <Text style={styles.stateTitle} accessibilityRole="header">
            {t('signal.v3.empty_title')}
          </Text>
          <Text style={styles.stateBody}>{t('signal.v3.empty_body')}</Text>
        </View>
      ) : null}

      {/* UNKNOWN — the read threw and `rollups` stayed null. Not empty, not
          loading: we do not know, and the screen says so instead of drawing a
          skeleton that promises data no longer on its way. The alert row above
          carries the headline, so this block carries only what is still true
          and the retry. */}
      {rollups === null && error ? (
        <View style={styles.stateWrap} testID="signal-v3-unknown">
          <Text style={styles.stateBody}>{t('signal.v3.load_failed_body')}</Text>
          <AFSecondaryButton
            label={t('signal.v3.retry')}
            onPress={() => void onRefresh()}
            loading={refreshing}
            testID="signal-v3-retry"
          />
        </View>
      ) : null}

      {/* LOADING — only while nothing is known AND nothing has failed. The
          loading window holds the history's own shape (summary card + seven day
          rows) rather than a bare spinner on an empty canvas — and it claims
          nothing: a skeleton block says something is coming, never what it will
          say. Still ONE accessible progressbar, so the shaped blocks don't each
          announce themselves. */}
      {rollups === null && !error ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={t('signal.v3.loading_a11y')}
          accessibilityLiveRegion="polite"
          testID="signal-v3-loading"
        >
          <SignalSkeleton dayCount={RANGE_DAYS} />
        </View>
      ) : null}

      {/* THE screen's one dominant number: the week average, its trend, and
          — on the same card, so it can never be read without it — how much
          of the week is actually behind it. Guarded on its OWN evidence
          (`recap.daysTracked`, the coverage the average is computed from), so
          it withholds the number whenever there are no tracked days behind it
          rather than inheriting some other section's condition. */}
      {recap.daysTracked > 0 ? (
        <AFCard
          style={styles.summaryCard}
          testID="signal-v3-summary"
          accessibilityLabel={t('signal.v3.summary_a11y', {
            days: recap.daysTracked,
            score: recap.avgScore,
            tracked: daysTrackedText,
            completeness: chip.label,
          })}
        >
          <View style={styles.summaryRow}>
            <View style={styles.summaryFigure}>
              <Text
                style={[styles.summaryAvg, { color: accentTextForScore(recap.avgScore) }]}
                maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}
              >
                {recap.avgScore}
              </Text>
              <Text style={[styles.summaryLabel, eyebrowType]}>
                {t('signal.v3.avg_label', { days: recap.daysTracked }).toUpperCase()}
              </Text>
            </View>
            <View style={styles.barsWrap} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <View style={styles.barsRow}>
                {strip.map((slot) => {
                  const b = slot.bar;
                  return (
                    <View key={slot.date} style={styles.barTrack}>
                      {b ? (
                        <View style={[styles.bar, { height: `${Math.round(b.height * 100)}%`, backgroundColor: b.accent }]} />
                      ) : null}
                    </View>
                  );
                })}
              </View>
              <View style={styles.lettersRow}>
                {strip.map((slot) => (
                  <Text key={slot.date} style={[styles.barLetter, eyebrowType]}>
                    {weekdayLetter(slot.date).toUpperCase()}
                  </Text>
                ))}
              </View>
            </View>
          </View>
          <View style={styles.summaryFooter}>
            <ConfidenceChip
              label={chip.label}
              opacity={chip.opacity}
              a11yContext={t('signal.v3.completeness_a11y_context')}
            />
            <Text style={styles.summaryFooterFact}>{daysTrackedText}</Text>
          </View>
        </AFCard>
      ) : null}

      {/* Day rows — newest first. One line each: which day, which band,
          which score. Ounces / in-band share / check count moved into the
          day sheet; the spoken label still carries them all, so a
          screen-reader member loses nothing to the disclosure. Guarded on the
          rows it actually draws. */}
      {days.length > 0 ? (
        <View style={styles.dayList}>
          {days.map((d) => {
            const dayName = dayNameOf(d);
            const band = t(`signal.v3.band_${d.bandKey}`);
            // Mono meta from the rollup's OWN fields only: logged ounces, the
            // Peak+Balanced time share, and the engine-check count. No streak
            // (the rollup has none) and no "commands" (checks are not commands).
            const meta = [
              t('signal.v3.meta_oz', { oz: d.oz }),
              t('signal.v3.meta_in_band', { pct: d.inBandPct }),
              d.checks > 0 ? t('signal.v3.meta_checks', { checks: d.checks }) : null,
            ]
              .filter((part): part is string => part !== null)
              .join(' · ')
              .toUpperCase();
            return (
              <AFCard
                key={d.date}
                variant={d.bandKey === 'depleted' ? 'alert' : 'standard'}
                style={styles.dayCard}
                testID={`signal-v3-day-${d.date}`}
                onPress={() => setDetail({ kind: 'day', date: d.date })}
                accessibilityLabel={t('signal.v3.day_a11y', {
                  day: dayName,
                  date: shortDate(d.date),
                  score: d.score,
                  band,
                  oz: d.oz,
                  pct: d.inBandPct,
                  checks: d.checks,
                })}
              >
                <View style={[styles.dayAccent, { backgroundColor: d.accent }]} />
                <View style={styles.dayBody}>
                  <View style={styles.dayTop}>
                    <View style={styles.dayMain}>
                      <Text style={styles.dayName}>{dayName}</Text>
                      <Text style={[styles.dayDate, eyebrowType]}>{shortDate(d.date).toUpperCase()}</Text>
                    </View>
                    {/* The band WORD in an outlined pill: the accent rail and the
                        score colour already carry the band, and the word keeps
                        it perceivable without relying on colour. */}
                    <AFStatusBadge label={band} tone={BAND_TONE[d.bandKey]} />
                    {/* accentTextForScore, not d.accent: as TEXT the DEPLETED
                        band's Signal Red fails AA on this canvas (~3.1:1). The
                        rail beside it keeps the fill accent. */}
                    <Text style={[styles.dayScore, { color: accentTextForScore(d.score) }]} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>
                      {d.score}
                    </Text>
                    <Icon name="chevron-right" size={16} color={af.textTertiary} />
                  </View>
                  <Text style={[styles.dayMeta, eyebrowType]}>{meta}</Text>
                </View>
              </AFCard>
            );
          })}
        </View>
      ) : null}

      {/* WEEKLY AVERAGES — one mono line from the window's own aggregates
          (the same helpers the week sheet uses); observed days only. */}
      {days.length > 0 ? (
        <Text style={[styles.weeklyLine, eyebrowType]} testID="signal-v3-weekly-line">
          <Text style={styles.weeklyLabel}>{t('signal.v3.weekly_label').toUpperCase()}</Text>
          {'   '}
          {[
            t('signal.v3.footer_in_band', { pct: weeklyInBandAvg(days) }),
            t('signal.v3.footer_oz_day', { oz: weeklyAvgOz(days) }),
          ]
            .join(' · ')
            .toUpperCase()}
        </Text>
      ) : null}

      {/* The week-detail affordance opens a sheet of WINDOW aggregates, so it
          is guarded on the window having days — never on whether some other
          section rendered. */}
      {days.length > 0 ? (
        <View style={styles.weekDetailRow}>
          <AFTextButton
            label={t('signal.v3.week_detail')}
            icon="chevron-down"
            onPress={() => setDetail({ kind: 'week' })}
            testID="signal-v3-week-detail"
          />
        </View>
      ) : null}

      {/* ONE sheet for both disclosures — a week's aggregates or a single day's
          metrics — so the screen gains no second modal system. */}
      <AFDisclosureSheet
        visible={detail !== null}
        onClose={() => setDetail(null)}
        title={
          detailDay
            ? `${dayNameOf(detailDay)} · ${shortDate(detailDay.date)}`
            : t('signal.v3.weekly_label')
        }
        testID="signal-v3-detail-sheet"
      >
        {detailDay ? (
          <>
            {/* MEASURED: ounces the member logged. */}
            <Text style={styles.sheetEyebrow}>{t('signal.v3.logged_label')}</Text>
            <SheetRow
              label={t('signal.v3.sheet_oz')}
              value={`${detailDay.oz} ${t('signal.v3.oz')}`}
            />

            {/* ESTIMATED: the engine's own numbers, interpolated across the
                day's checks. Grouped and captioned apart from the logged value
                so the two never read as the same grade of evidence. */}
            <Text style={[styles.sheetEyebrow, styles.sheetEyebrowSpaced]}>
              {t('signal.v3.estimated_label')}
            </Text>
            <SheetRow
              label={t('signal.v3.sheet_score')}
              value={`${detailDay.score} · ${t(`signal.v3.band_${detailDay.bandKey}`)}`}
            />
            <SheetRow label={t('signal.v3.in_band')} value={`${detailDay.inBandPct}%`} />
            <Text style={styles.sheetNote}>
              {t('signal.v3.day_basis', { checks: detailDay.checks })}
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.sheetEyebrow}>{t('signal.v3.weekly_range', { days: RANGE_DAYS })}</Text>
            <SheetRow label={t('signal.v3.in_band')} value={`${weeklyInBandAvg(days)}%`} />
            {/* Rounded here: computeRecapStats.peakScore is the raw max, which
                rendered as e.g. "88.4" beside whole-number scores. */}
            <SheetRow label={t('signal.v3.recap_peak')} value={`${Math.round(recap.peakScore)}`} />
            <SheetRow
              label={t('signal.v3.recap_best_streak')}
              value={
                streakEligible
                  ? t('signal.v3.recap_days', { n: recap.bestStreak })
                  : EM_DASH
              }
            />
            <SheetRow
              label={t('signal.v3.recap_total_oz')}
              value={`${weeklyTotalOz(days)} ${t('signal.v3.oz')}`}
            />
            <Text style={styles.sheetNote}>
              {t('signal.v3.week_basis', {
                tracked: daysTrackedText,
                checks: weeklyChecks(days),
              })}
            </Text>
          </>
        )}
      </AFDisclosureSheet>
    </AFScreen>
  );
}

/** One label/value line in the sheet, spoken as a single "label, value". */
function SheetRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.sheetRow} accessible accessibilityLabel={`${label}, ${value}`}>
      <Text style={styles.sheetKey}>{label}</Text>
      <Text style={styles.sheetValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingBottom: Spacing[24] + Spacing[8] },
  stateWrap: { marginTop: Spacing[16], alignItems: 'center', gap: 10, paddingHorizontal: Spacing[6] },
  stateTitle: { ...afType.title3, color: af.textPrimary, textAlign: 'center' },
  stateBody: { ...afType.body, color: af.textTertiary, textAlign: 'center' },
  staleWrap: { marginTop: 20 },
  summaryCard: { marginTop: 24 },
  // Wraps rather than clips: at accessibility text sizes the strip drops below
  // the numeral instead of being squeezed beside it.
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: Spacing[6], rowGap: Spacing[4] },
  summaryFigure: { flexShrink: 0 },
  summaryAvg: { ...afType.displayScore, fontSize: 56, lineHeight: 60, fontVariant: ['tabular-nums'] },
  summaryLabel: { ...afType.eyebrow, color: af.textSecondary, marginTop: 4 },
  barsWrap: { flexGrow: 1, flexBasis: 160, gap: 6 },
  barsRow: { flexDirection: 'row', gap: 6, height: 64 },
  // The well is the empty state: a slot with no reading draws no bar.
  barTrack: { flex: 1, justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 4, backgroundColor: af.surfacePressed },
  bar: { borderRadius: 4 },
  lettersRow: { flexDirection: 'row', gap: 6 },
  barLetter: { ...afType.eyebrow, flex: 1, textAlign: 'center', color: af.textSecondary },
  summaryFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: af.divider,
  },
  summaryFooterFact: { ...afType.caption, color: af.textTertiary },
  dayList: { marginTop: 24, gap: afLayout.cardGap },
  dayCard: { flexDirection: 'row', alignItems: 'stretch', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  dayAccent: { width: 3, alignSelf: 'stretch', borderRadius: 2 },
  dayBody: { flex: 1, gap: 4 },
  dayTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Name + date share a line and wrap (date drops under the name) when the
  // pill, numeral and chevron leave too little room.
  dayMain: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  dayName: { ...afType.bodyStrong, color: af.textPrimary },
  dayDate: { ...afType.eyebrow, color: af.textSecondary },
  dayMeta: { ...afType.eyebrow, color: af.textSecondary },
  dayScore: { ...afType.title2, color: af.textPrimary, fontVariant: ['tabular-nums'], minWidth: 34, textAlign: 'right' },
  weeklyLine: { ...afType.eyebrow, color: af.textSecondary, marginTop: 16 },
  weeklyLabel: { color: af.redText },
  weekDetailRow: { marginTop: 4, alignItems: 'flex-start' },
  sheetEyebrow: { ...afType.eyebrow, color: af.textTertiary },
  sheetEyebrowSpaced: { marginTop: 24 },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: af.divider,
  },
  sheetKey: { ...afType.body, color: af.textSecondary },
  sheetValue: { ...afType.title3, color: af.textPrimary, fontVariant: ['tabular-nums'] },
  sheetNote: { ...afType.caption, color: af.textTertiary, marginTop: 14, lineHeight: 18 },
});
