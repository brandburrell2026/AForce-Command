/**
 * af.* — AForce OS premium-redesign semantic tokens (spec §3, §12).
 *
 * The redesign spec defines an `af.*` semantic token namespace. This module is
 * that namespace, bound to the AFORCE brand values in the Codex Master Brief
 * (2026-11-05, App Spec v1.8.2 Appendix F §2), which is the governing source:
 *
 *   - AFORCE Black **#090A0A** is every background.
 *   - Warm white **#F7F4EF** is text and the neutral primary button.
 *   - Signal Red **#E51E2A** means four things only: the N–И mark, the One
 *     Breath orb, Lock In, and real urgency. Small red text uses #FF5A63.
 *   - Proof Blue **#2765FF** means two things only: Social and proof. Small
 *     blue text uses #A9BEFF.
 *
 * HISTORY: a founder ruling of 2026-07-20 froze red at #C1281B and the canvas
 * at #0D0D0D (Brand v2.2.0). The Master Brief reversed that on 2026-11-05 and
 * the values changed on 2026-11-06; comments in this file kept saying #C1281B
 * until 2026-11-18. #C1281B and #0D0D0D are retired in the app.
 *
 * Semantic status colors (green / amber / cyan below) still bind to the
 * existing state palette. They are off the Master Brief palette and are
 * tracked for removal (docs/AFORCE-OS-Visual-Gap-Report-2026-11-18.md §3.2).
 *
 * Everything that has a home in the existing token layer (`Colors`, `Typography`,
 * `Spacing`, `Radii`) REFERENCES it, so there is one source of truth and no
 * drift. Net-new values (surface ramp lifts, text greys, motion) are literals
 * here, chosen to satisfy the spec's WCAG 2.2 AA contrast floor (§11) — pinned
 * by `__tests__/afTokens.test.ts`.
 *
 * This module is intentionally free of any react-native / reanimated import so
 * it stays pure and unit-testable (motion is expressed as plain numbers +
 * cubic-bezier tuples; consumers map them to Reanimated/Easing at the edge).
 *
 * BLACK ISSUE (2026-10-06, docs/black-issue-restyle-plan.md — founder decisions
 * D1–D7): the surface ramp, text greys, hairlines, type roles and layout
 * values below were re-pointed to the "Black Issue" language — the app's own
 * Editorial OS palette (the ed* token module in theme/) applied to card-based
 * screens: neutral #141414 cards, warm #2B2925 hairlines, #EDEAE3 ivory ink,
 * Inter 700 for every statement and numeral, 32pt gutters, 12pt card radius.
 * Where an af.* value now equals an ed* value the equality is pinned by
 * theme/__tests__/afTokens.test.ts so the two layers cannot drift.
 */
import { Colors } from './colors';
import { Typography } from './typography';
import { Spacing, Radii, Shadows } from './spacing';

// ─── Color (spec §3.1) ───────────────────────────────────────────────────────
// Surfaces ascend in lightness: canvas (root) → surface (cards) → raised
// (elevated/selected) → pressed. Anchored at AFORCE Black.
export const af = {
  // Surfaces
  canvas: Colors.background.primary, //   #090A0A — AFORCE Black, app root
  canvasElevated: '#090A0A', //           subtle alternate page plane (neutral, no blue cast)
  surface: '#121313', //                  cards, sheets, grouped content (Black Issue card)
  surfaceRaised: '#121313', //            elevated / selected interactive surface
  surfacePressed: '#292A2A', //           pressed state; also the "empty" bar in charts
  canvasFocused: '#090A0A', //            deeper focused-mode field (Recovery Coach)

  // Text — the Editorial OS ink family (edInk.ivory / quietOnBlack), 16.2:1
  // and 5.6:1 on the canvas. `textSecondary` is the Black Issue quiet grey
  // (7.1:1 canvas, 6.7:1 card). The brief's darker furniture greys (#6B665C,
  // #5A5852) fail AA as text and are kept out of the text ramp; #5A5852 is
  // the DISABLED/decorative tone only (never the sole carrier of meaning).
  textPrimary: '#F7F4EF', //              primary text + large values (= edInk.ivory)
  textSecondary: '#AEAAA3', //            supporting copy
  textTertiary: '#8A867F', //             micro-labels + inactive labels (= edInk.quietOnBlack)
  textDisabled: '#8A867F', //             disabled / decorative only (2.7:1 — not for text that carries meaning)

  // Lines — one warm solid hairline (= edRule.onBlack) replaces the alpha-white
  // family; cards and controls share it, `borderStrong` is the focus outline.
  divider: '#292A2A', //                  hairlines + card edges
  border: '#292A2A', //                   controls + card edges
  borderStrong: '#292A2A', //             focus / high-emphasis outline

  // Signal Red #E51E2A. Reserved for the N–И mark, the One Breath orb, Lock
  // In and real urgency (Master Brief §2). Distinct from the DEPLETED state red
  // (#FF2800), which is owned by the off-limits statusColor.ts.
  red: Colors.accent.primary, //          #E51E2A — Signal Red (FILLS only)
  onRed: '#FFFFFF', //                    text/icons on af.red (AA-verified)
  // Signal Red is too dark for TEXT/icons on the dark surfaces (fails WCAG AA:
  // ~3.1:1). redText is a lightened Signal Red for red text/icon color ONLY —
  // AA-clean on canvas/surface/surfaceRaised (5.30/4.98/4.68:1). Fills, borders,
  // dots and pill backgrounds keep `red`.
  redText: '#FF5A63', //                  red text/icons on dark surfaces (AA)
  // Primary action (Master Brief §2, Screen Upgrade v1.1): warm white fill with
  // black text — 18.0:1. Red is NOT the primary-button colour; it stays on the
  // mark, the One Breath orb, Lock In and real urgency.
  primaryFill: '#F7F4EF', //              primary button fill (= textPrimary warm white)
  onPrimaryFill: '#090A0A', //            text/icons on primaryFill (= canvas black)
  onPrimaryFillMuted: '#6B6A66', //       supporting text on primaryFill (the prototype's plan card, 4.9:1)
  onPrimaryFillRule: 'rgba(9,10,10,0.1)', // hairline between rows on primaryFill
  // Proof Blue #2765FF. Reserved for Social and proof (Master Brief §2): the
  // Social orb and primary action, the live Social border, the thin ring on
  // the centre orb during Social, Replay, "Observed" and "Confirmed".
  blue: Colors.accent.secondary, //       #2765FF — Proof Blue (FILLS only)
  onBlue: '#FFFFFF', //                   text/icons on af.blue (4.8:1; warm white is 4.4:1)
  blueText: '#A9BEFF', //                 blue text/icons on dark surfaces (AA)
  redDim: 'rgba(229,30,42,0.16)', //      red atmosphere / selected background
  redHairline: 'rgba(229,30,42,0.34)', // progress + ambient rings
  // Red-tinted ALERT surface — the depleted / critical card (Guardian roster
  // rows, Clutch grid, Performance Signal's depleted day). Solid, matched to
  // the Black Issue reference; pair with text/shape, never color alone.
  surfaceAlert: '#121313', //             alert card fill
  borderAlert: '#E51E2A', //              alert card edge

  // Guardian — #8B5CF6 (rgb 139,92,246). RATIFIED as a named af.* brand token
  // per founder Ruling E (RC-2, 2026-08-05): the value already shipped as the
  // Guardian tier/feature accent (subscription plan cards, Profile's Guardian
  // flag rows + phase card, Store's Guardian flavor tint, flavor/product data)
  // via a repeated raw literal at 8+ call sites — this gives it one source of
  // truth instead. Bound to the pre-existing `Colors.guardian.primary` so
  // there is still a single canonical definition, matching the
  // `red: Colors.accent.primary` pattern above. NOT a semantic status color
  // (see green/amber/cyan below) — like `red`, it names a specific brand
  // feature (Guardian), not a hydration state.
  guardian: Colors.guardian.primary, //   #8B5CF6 — Guardian tier/feature accent
  // Moments travel-category tint (founder comp 2026-08-12) — deliberately
  // the SAME violet as the Guardian tier so the palette stays single-violet;
  // a feature tint, NOT a semantic status color (same rule as `guardian`).
  travel: Colors.guardian.primary,
  // The three alpha variants below replace call-site `${'#8B5CF6'}XX` hex-
  // suffix concatenation hacks BYTE-FOR-BYTE (RC-2 Ruling E requires
  // byte-identical rendered color — no new dim/hairline design here, just
  // the three distinct alphas that had already shipped, precomputed so nothing
  // renders differently). Each decimal is chosen so the RN/CSS color parser's
  // Math.round(alpha*255) reproduces the exact original hex-suffix byte:
  //   guardianDim       0.1020 -> round(26.01) = 26 (0x1A) — icon-tint bg
  //   guardianTint      0.1333 -> round(33.99) = 34 (0x22) — selected bg
  //   guardianHairline  0.3333 -> round(84.99) = 85 (0x55) — border
  guardianDim: 'rgba(139,92,246,0.1020)', //      icon-tint background (was `${'#8B5CF6'}1A`)
  guardianTint: 'rgba(139,92,246,0.1333)', //     selected/active background (was `${'#8B5CF6'}22`)
  guardianHairline: 'rgba(139,92,246,0.3333)', // border emphasis (was `${'#8B5CF6'}55`)

  // Semantic status — bound to the brand state palette. Pair every use with
  // text/icon/shape, never color alone (spec §3.1).
  green: Colors.states.PEAK.primary, //      #1FA35A — verified positive / connected
  amber: Colors.states.RECOVERING.primary, // #FFA01E — caution / pending
  cyan: Colors.states.BALANCED.primary, //    #00E5C8 — informational sensor

  // A switch that is on (Founder demo v7.1, decision D4, Brandon 2026-11-29):
  // Soursop Green from the brand system v2.2.0. It names a control state,
  // not a hydration state, and it is used by switches only. statusColor.ts is
  // not involved.
  switchOn: '#1FA35A',
} as const;

// ─── Typography (spec §3.2) ──────────────────────────────────────────────────
// Ready-to-spread RN text-style fragments (family + size + line height, plus
// tracking where the spec calls for it). App prototype style (founder,
// 2026-11-20): statements are Inter 600, the hero numeral is Inter 300, both
// sentence case and tightly tracked. This supersedes the Black Issue (D2)
// Inter 700 ruling for these roles. Archivo Black stays loaded for the brand mark only; mono is
// reserved for furniture (eyebrow / micro) and live data.
export const afType = {
  // Hero numeral (69 / 72 / 82). Tabular lining figures via fontVariant at the
  // call site keep digits from jittering as values change.
  displayScore: { fontFamily: 'Inter_300Light', fontSize: 84, lineHeight: 84, letterSpacing: -3.4 },
  displayHero: { fontFamily: Typography.fonts.semibold, fontSize: 44, lineHeight: 48, letterSpacing: -0.9 },
  title1: { fontFamily: Typography.fonts.semibold, fontSize: 34, lineHeight: 38, letterSpacing: -0.7 },
  title2: { fontFamily: Typography.fonts.semibold, fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  title3: { fontFamily: Typography.fonts.semibold, fontSize: 21, lineHeight: 27, letterSpacing: -0.35 },
  body: { fontFamily: Typography.fonts.regular, fontSize: 17, lineHeight: 24 },
  bodyStrong: { fontFamily: Typography.fonts.semibold, fontSize: 17, lineHeight: 24 },
  secondary: { fontFamily: Typography.fonts.regular, fontSize: 15, lineHeight: 21 },
  caption: { fontFamily: Typography.fonts.regular, fontSize: 13, lineHeight: 18 },
  // Tracked uppercase micro-label. Spec tracking 0.14–0.18em ≈ 1.6px at 11px.
  eyebrow: { fontFamily: Typography.roles.eyebrow, fontSize: 11, lineHeight: 14, letterSpacing: 1.6 },
  // Furniture micro — tab labels, pills, node states, trailing meta. The floor
  // of the system (= edType.micro); scales with Dynamic Type like every role.
  // Tracking matches `eyebrow` so the S2-14b yield (afEyebrowAt) is the one
  // tracking authority for every mono furniture role.
  micro: { fontFamily: Typography.roles.mono, fontSize: 9, lineHeight: 13, letterSpacing: 1.6 },
  tab: { fontFamily: Typography.fonts.medium, fontSize: 11, lineHeight: 14 },
  // Bold counterpart to `tab` — small tracked/emphasized inline labels (trend
  // arrows, verbs, deltas) that need Inter Bold rather than Medium at the
  // same micro scale. Added for LiveStatusLine's af.* migration (RC-1
  // Wave-1 r2, item 5) since no existing afType entry covers bold at 11px.
  microLabel: { fontFamily: Typography.fonts.bold, fontSize: 11, lineHeight: 14 },
} as const;

// ─── Layout: spacing, radius, sizing (spec §3.3, §4.3) ───────────────────────
// Spacing steps reference the shared 4pt scale so there is one source of truth.
/**
 * One look for every switch (v7.1, D4): Soursop Green when on, the quiet
 * pressed surface when off, a bone thumb either way. Spread onto <Switch>.
 */
export const afSwitch = {
  trackColor: { false: af.surfacePressed, true: af.switchOn },
  thumbColor: af.textPrimary,
  // react-native-web draws the "on" thumb from this prop instead.
  activeThumbColor: af.textPrimary,
  ios_backgroundColor: af.surfacePressed,
} as const;

export const afLayout = {
  screenPaddingX: Spacing[8], //          32 — standard phone gutter (Black Issue, D6)
  screenPaddingXCompact: Spacing[6], //   24 — compact width (≤375pt)
  compactWidthMax: 375, //                widths at or below this use the compact gutter
  cardPadding: Spacing[5], //             20 — card internal padding (min)
  cardPaddingLarge: Spacing[6], //        24 — card internal padding (max)
  cardGap: Spacing[3], //                 12 — gap between cards
  sectionGap: Spacing[8], //              32 — gap between sections
  buttonHeight: 52, //                    primary button height (44pt floor + margin)
  controlMinHeight: 44, //                minimum touch target (iOS)
  radiusCard: 20, //                      card radius: the app's rounder card (was 12)
  radiusHero: 24, //                      hero / sheet radius (was 14)
  radiusButton: 26, //                    button radius: a pill at buttonHeight 52 (was 10)
  radiusPill: Radii.full, //              9999 — compact filters / statuses only
  // Founder demo v7.1 shapes (docs/visual-parity/v7-1). Opt-in: screens move
  // to them one slice at a time; radiusCard stays 20 until every card moves.
  radiusPanel: 22, //                     v7.1 card / panel
  radiusTile: 18, //                      v7.1 worlds tile, list row
  radiusTrack: 16, //                     v7.1 segmented track (segments are radiusTrack - 4)
  radiusSheet: 30, //                     v7.1 bottom sheet, top corners
  hairline: 1, //                         1pt borders
  maxContentWidth: 640, //                tablet operational column max width
} as const;

// ─── Opacity scale (spec §3.1) ───────────────────────────────────────────────
// Canonical alphas for translucent fills/borders/atmospheres. These replace the
// call-site `${color}NN` hex-suffix concatenation anti-pattern: instead of
// `${af.green}55`, write `withAlpha(af.green, afAlpha.a34)`. Numeric alphas are
// not color literals, so they are outside the raw-color drift ratchet.
export const afAlpha = {
  a06: 0.06,
  a08: 0.08,
  a12: 0.12,
  a16: 0.16,
  a24: 0.24,
  a34: 0.34,
  a50: 0.5,
  a67: 0.67,
} as const;

/**
 * withAlpha(hexColor, alpha) → 'rgba(r,g,b,alpha)'.
 *
 * STRICT, PREDICTABLE INPUT CONTRACT (fails loudly on misuse — inputs are
 * compile-time token constants, so a throw only ever fires in dev/test):
 *   - `hexColor` MUST be a solid `#RGB` or `#RRGGBB` hex literal (a theme
 *     token). An already-translucent `rgba()`, an `#RRGGBBAA`, a named color,
 *     or any non-string throws a TypeError — this helper adds alpha to an
 *     opaque color, it does not re-alpha an existing one.
 *   - `alpha` MUST be a finite number in the inclusive range [0, 1]. Anything
 *     else (NaN, Infinity, <0, >1, non-number) throws a RangeError. Out-of-range
 *     is NOT clamped: silent degradation would hide the bug.
 */
export function withAlpha(hexColor: string, alpha: number): string {
  if (
    typeof hexColor !== 'string' ||
    !/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hexColor)
  ) {
    throw new TypeError(
      `withAlpha: expected a solid #RGB or #RRGGBB hex color, received ${JSON.stringify(hexColor)}`,
    );
  }
  if (typeof alpha !== 'number' || !Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
    throw new RangeError(
      `withAlpha: alpha must be a finite number in [0,1], received ${JSON.stringify(alpha)}`,
    );
  }
  let h = hexColor.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// ─── Elevation (spec §3.3) ───────────────────────────────────────────────────
// Directly-spreadable RN ViewStyle fragments that pair a surface + hairline
// border + a NEUTRAL (black) cross-platform shadow. Every key below is a valid
// RN ViewStyle property on BOTH platforms: `backgroundColor` / `borderColor` /
// `borderWidth` are universal; the spread `Shadows.card` supplies iOS
// `shadow{Color,Offset,Opacity,Radius}` AND Android `elevation`, so a raised
// recipe casts a shadow on both. `flat` is intentionally shadowless (surface +
// hairline only). Usage: `<View style={afElev.raised} />`.
export const afElev = {
  flat: {
    backgroundColor: af.surface,
    borderColor: af.divider,
    borderWidth: afLayout.hairline,
  },
  raised: {
    backgroundColor: af.surfaceRaised,
    borderColor: af.border,
    borderWidth: afLayout.hairline,
    ...Shadows.card,
  },
  sheet: {
    backgroundColor: af.canvasElevated,
    borderColor: af.borderStrong,
    borderWidth: afLayout.hairline,
    ...Shadows.card,
  },
  modal: {
    backgroundColor: af.surface,
    borderColor: af.borderStrong,
    borderWidth: afLayout.hairline,
    ...Shadows.card,
  },
} as const;

// ─── Motion (spec §12) ───────────────────────────────────────────────────────
// Plain data — durations in ms, translate in pt, easing as cubic-bezier tuples.
// Every motion MUST have a reduced/static alternative at the call site (§11/§12);
// these tokens describe the animated register only.
//
// ─── The six named patterns (RC-1 Wave-2A motion-language proposal) ─────────
// Every animated surface in the app is an instance of ONE of these six. Two
// rules are non-negotiable and apply to every pattern below without
// exception: (1) a `useReducedMotion` gate with a static alternative — never
// Reanimated's per-call `reduceMotion` option alone, so the whole app reads
// one signal (see `hooks/useReducedMotion.ts`); (2) `cancelAnimation` in the
// effect's cleanup for anything driven by `withRepeat`, so no shared value
// keeps animating on the UI thread past unmount.
//
//   1. ENTER    — a surface (sheet, overlay, card) arriving on screen.
//                 opacity 0→1 (+ short translateY) at `durations.standard`
//                 or `.entrance`, `easing.standardOut`. Reference:
//                 components/ScoreBreakdownSheet.tsx (sheet rise-in).
//   2. EXIT     — the same surface leaving. Faster than its own enter
//                 (`durations.fast`/`.selection`), no bounce, native easing
//                 (`Easing.in`) — never `standardOut` in reverse. Reference:
//                 components/DataBehindThisSheet.tsx (dismiss fade).
//   3. EMPHASIZE — a momentary call-out on an already-visible element: a
//                 press-scale, a value pop, a selection tone change.
//                 `durations.fast` + `scale.pressed`, or a spring for a
//                 tactile release. Reference:
//                 components/ui/AFMotionPressable.tsx (press-scale).
//   4. TRANSITION — content swapping in place (a step, a tab, a re-keyed
//                 card) without the container itself entering/exiting.
//                 `durations.standard`/`.slow` cross-fade + short rise.
//                 Reference: components/voiceCheckIn/VoiceCheckInOverlay.tsx
//                 (`Fade`, step-to-step).
//   5. PROGRESS  — a value filling toward a target: a bar, a ring, a
//                 count-up. Duration scales with the value change rather
//                 than a fixed token; `easing.standardOut` or
//                 `Easing.out(Easing.cubic)`. Reference:
//                 components/ui/AFReadinessArc.tsx (score ring fill).
//   6. CELEBRATE — a hero, low-frequency moment (cycle complete, a
//                 milestone). The only tier allowed to run longer than
//                 `durations.slow` and to compose multiple springs/ripples.
//                 `durations.cinematic` for the reveal beat. Reference:
//                 components/CycleSuccessOverlay.tsx (ripple + count-up).
//
// A `withRepeat` ambient loop (a pulse, a breathing ring, a Ken-Burns pan) is
// not a seventh pattern — it is PROGRESS or EMPHASIZE running unbounded, and
// is held to the same two non-negotiable rules above. Reference for the
// gate+cleanup shape: WhoopSnapshotCard's connection-dot gate.
export const afMotion = {
  durations: {
    fast: 120, //        120ms — press-scale, tab dot; the quickest register
    selection: 150, //   120–180ms — tone/opacity change, no bounce
    standard: 220, //    220ms — the default UI transition
    entrance: 260, //    220–320ms — opacity + short translate, ease-out
    sheet: 300, //       native sheet spring
    slow: 360, //        360ms — larger content transitions
    cinematic: 700, //   550–800ms — hero reveals (arc draw-in, count-up window)
    pulse: 3200, //      recovery pulse — extremely subtle ring scale/opacity
  },
  entranceTranslateY: 10, // 8–12pt entrance rise
  // Press-scale for interactive surfaces (E3). rest = 1; pressed compresses
  // slightly. A static (reduced-motion) surface simply stays at `rest`.
  scale: {
    rest: 1,
    pressed: 0.97,
  },
  easing: {
    standardOut: [0.22, 1, 0.36, 1] as const, //   ease-out
    standardInOut: [0.4, 0, 0.2, 1] as const, //    symmetric
  },
  // The dominant sheet/card entrance spring (RC-1 Wave-2A §3): the exact
  // { damping, stiffness } pair independently repeated at 5 of the 15
  // withSpring call sites audited (DataBehindThisSheet, ScoreBreakdownSheet,
  // OnboardingOverlay, SocialModeSheet, ScanAICoachCard — all a translateY
  // sheet/card rise-in paired with an opacity ENTER). Springs are more
  // perceptually sensitive than a duration number, so only EXACT-config call
  // sites were migrated onto this token — near matches are left as
  // deliberately-tuned bespoke springs (see PR body for the full holdout
  // list + rationale).
  springs: {
    standard: { damping: 18, stiffness: 220 },
  },
} as const;

/**
 * Dynamic-type clamp for LARGE DISPLAY numerals only (P-C). Body/label text keeps
 * the OS's full Dynamic-Type scaling for accessibility; the oversized display
 * numbers (readiness score, weekly average, metric values) are clamped so extreme
 * text sizes can't blow out the ring / hero layout. Pass as
 * `maxFontSizeMultiplier` on those Text nodes; never apply to body copy.
 */
export const AF_MAX_DISPLAY_FONT_SCALE = 1.35;

/**
 * S2-14b founder ruling — tracked uppercase micro-labels YIELD to
 * readability at accessibility text sizes: past the display ceiling
 * (AF_MAX_DISPLAY_FONT_SCALE — the existing house boundary, not a new
 * threshold) the eyebrow's tracking drops to 0 so short words stop
 * breaking mid-word just to preserve letter-spacing. At or below the
 * ceiling the token's spec tracking is returned unchanged.
 *
 * letterSpacing-ONLY on purpose: the override composes with any
 * per-component customization of the eyebrow fragment (color, margins,
 * even fontSize overrides like AFOfflineBanner's) without undoing it.
 * Consumed via `useAFEyebrowType()`; `afType.eyebrow` itself is never
 * mutated. Owner token: afType.eyebrow.
 */
export function afEyebrowAt(fontScale: number): { letterSpacing: number } {
  return {
    letterSpacing:
      fontScale > AF_MAX_DISPLAY_FONT_SCALE ? 0 : afType.eyebrow.letterSpacing,
  };
}

/**
 * afGutterAt(width) — the D6 gutter rule as a pure function: 32pt standard,
 * 24pt on compact phones (≤ afLayout.compactWidthMax). `hooks/useAFGutter`
 * is the live delivery path; direct `afLayout.screenPaddingX` reads should
 * migrate to it so every screen agrees on SE-class widths.
 */
export function afGutterAt(width: number): number {
  return width <= afLayout.compactWidthMax ? afLayout.screenPaddingXCompact : afLayout.screenPaddingX;
}

export type AfColorToken = keyof typeof af;
export type AfTypeToken = keyof typeof afType;

/**
 * Orb ramps (Master Brief §2). Radial gradients with the light source at
 * 34% x / 28% y. The orb is the only glowing object on any screen.
 */
/**
 * The sky over the Home hero photograph (app prototype "Every tab, one
 * system.", approved 2026-12-13). Values are the prototype's own, read from
 * its source. `tint` is [top colour, clear colour, where it clears (0–1)].
 */
export const afSky = {
  tint: {
    sun: ['rgba(255,150,80,0.22)', 'rgba(255,120,60,0)', 0.45],
    heat: ['rgba(255,190,90,0.2)', 'rgba(255,160,60,0)', 0.55],
    rain: ['rgba(70,100,150,0.28)', 'rgba(40,60,100,0)', 0.6],
    dusk: ['rgba(255,140,70,0.16)', 'rgba(80,40,120,0)', 0.6],
    night: ['rgba(40,60,130,0.3)', 'rgba(20,20,60,0)', 0.6],
    cloud: ['rgba(150,170,200,0.18)', 'rgba(90,110,140,0)', 0.6],
  },
  /** [colour, strongest alpha] for each drawn element. */
  rain: ['#C8DCFF', 0.32],
  star: ['#EBF0FF', 1],
  moteWarm: ['#FFE1BE', 1],
  moteHeat: ['#FFD296', 1],
  glowSun: ['#FFBE8C', 0.34],
  glowHeat: ['#FFC878', 0.3],
  glowDusk: ['#FF965A', 0.22],
  cloud: ['#DCE4F0', 0.1],
} as const;

/**
 * HydroScan "The Drop" (app prototype, approved 2026-12-13): the dark glass
 * core the logged drink falls into. Values are the prototype's own.
 */
export const afDrop = {
  glassTop: '#17171A',
  glassBottom: '#070708',
} as const;

export const afOrb = {
  oneBreath: ['#FFC9C4', '#F0525A', '#E51E2A', '#5C0A0E'],
  oneBreathGlow: 'rgba(229,30,42,0.45)',
  // The approved prototype's One Breath orb (One Breath Final Build Spec,
  // 2026-11-20, "The look: locked to the prototype"). A deeper sphere than the
  // Master Brief ramp above, which is kept unchanged for every other orb.
  // Values are the prototype's own canvas drawing, read from its source.
  oneBreathDeep: ['#FF7A7F', '#EE2C37', '#B5121C', '#33040A'],
  oneBreathDeepStops: [0, 0.35, 0.7, 1],
  oneBreathDeepGlow: 'rgba(229,30,42,0.5)',
  /** Edge shade, soft bloom, specular highlight and rim of that sphere. */
  orbShade: '#1E0103',
  orbBloom: '#FFE1DE',
  orbSpecular: '#FFFFFF',
  orbRimLight: '#FFD6D2',
  orbRimLow: '#FF7878',
  social: ['#CFDBFF', '#5B8BFF', '#2765FF', '#0E2E8C'],
  socialGlow: 'rgba(39,101,255,0.45)',
  /** Gradient stop offsets shared by both ramps. */
  stops: [0, 0.32, 0.62, 1],
  socialStops: [0, 0.32, 0.64, 1],
  light: { cx: '34%', cy: '28%' },
} as const;
