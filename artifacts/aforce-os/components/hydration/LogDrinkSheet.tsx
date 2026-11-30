/**
 * LogDrinkSheet — "What did you have?" (Founder demo v7.1, slice S2).
 *
 * Four tiles (Water · AFORCE · Coffee · Other), 8 / 12 / 16 oz pills with the
 * ±2 oz stepper kept (4–64 oz), one "Confirm N oz <drink>" and "Not now".
 *
 * The sheet itself writes nothing. `onConfirm` is the only way out that
 * saves, and the caller routes it: plain water to the scored intake, every
 * other drink to the private drink log (founder decision C1). The selection is
 * kept in refs as well as state, so a confirm that arrives before React has
 * re-rendered still submits what the member chose last.
 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { AFModal } from '@/components/ui/AFModal';
import { Icon } from '@/components/Icon';
import { hapticImpact, hapticSelection } from '@/services/haptics';
import { af, afLayout, withAlpha } from '@/theme';
import {
  DRINK_DEFAULT_OZ,
  DRINK_PRESETS,
  DRINK_STEP_OZ,
  DRINK_TILES,
  clampDrinkOz,
  confirmLabel,
  drinkSheetNote,
  type DrinkTileKey,
} from './hydrationV71Logic';

const AFORCE_CAN = require('../../assets/images/products/can_watermelon.png');

export interface LogDrinkSheetProps {
  visible: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (choice: { tile: DrinkTileKey; oz: number }) => void;
}

export function LogDrinkSheet({ visible, busy = false, onCancel, onConfirm }: LogDrinkSheetProps) {
  const [tile, setTile] = React.useState<DrinkTileKey>('water');
  const [oz, setOz] = React.useState<number>(DRINK_DEFAULT_OZ);
  const tileRef = React.useRef<DrinkTileKey>('water');
  const ozRef = React.useRef<number>(DRINK_DEFAULT_OZ);

  // Every opening starts fresh, so a previous choice never leaks into the next log.
  React.useLayoutEffect(() => {
    if (!visible) return;
    tileRef.current = 'water';
    ozRef.current = DRINK_DEFAULT_OZ;
    setTile('water');
    setOz(DRINK_DEFAULT_OZ);
  }, [visible]);

  const chooseTile = (key: DrinkTileKey) => {
    hapticSelection();
    tileRef.current = key;
    setTile(key);
  };
  const chooseOz = (value: number) => {
    hapticSelection();
    ozRef.current = clampDrinkOz(value);
    setOz(ozRef.current);
  };
  const confirm = () => {
    if (busy) return;
    hapticImpact('medium');
    onConfirm({ tile: tileRef.current, oz: ozRef.current });
  };

  return (
    <AFModal visible={visible} animationType="fade" transparent onRequestClose={onCancel} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onCancel} testID="drink-sheet-backdrop">
        <Pressable style={styles.sheet} onPress={() => {}} testID="drink-sheet">
          <Text style={styles.eyebrow}>LOG A DRINK</Text>
          <Text style={styles.title} accessibilityRole="header">
            What did you have?
          </Text>

          <View style={styles.tiles} accessibilityRole="radiogroup">
            {DRINK_TILES.map((t) => {
              const on = t.key === tile;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => chooseTile(t.key)}
                  style={[styles.tile, on && styles.tileOn]}
                  accessibilityRole="radio"
                  accessibilityLabel={t.label}
                  accessibilityState={{ selected: on, checked: on }}
                  aria-checked={on}
                  testID={`drink-tile-${t.key}`}
                >
                  <View style={styles.tileArt}>
                    {t.key === 'aforce' ? (
                      <Image source={AFORCE_CAN} style={styles.can} resizeMode="contain" accessibilityIgnoresInvertColors />
                    ) : (
                      <Icon name={t.key === 'water' ? 'droplet' : t.key === 'coffee' ? 'coffee' : 'plus'} size={24} color={af.textSecondary} />
                    )}
                  </View>
                  <Text style={styles.tileLabel}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.amounts}>
            {DRINK_PRESETS.map((p) => {
              const on = p === oz;
              return (
                <Pressable
                  key={p}
                  onPress={() => chooseOz(p)}
                  style={[styles.amount, on && styles.amountOn]}
                  accessibilityRole="button"
                  accessibilityLabel={`${p} ounces`}
                  accessibilityState={{ selected: on }}
                  aria-selected={on}
                  testID={`drink-oz-${p}`}
                >
                  <Text style={[styles.amountText, on && styles.amountTextOn]}>{p} oz</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.stepper}>
            <Pressable
              onPress={() => chooseOz(ozRef.current - DRINK_STEP_OZ)}
              style={styles.stepBtn}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Two ounces less"
              testID="drink-oz-less"
            >
              <Text style={styles.stepGlyph}>−</Text>
            </Pressable>
            <Text style={styles.stepValue} testID="drink-oz-value" accessibilityLiveRegion="polite">
              {oz} oz
            </Text>
            <Pressable
              onPress={() => chooseOz(ozRef.current + DRINK_STEP_OZ)}
              style={styles.stepBtn}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Two ounces more"
              testID="drink-oz-more"
            >
              <Text style={styles.stepGlyph}>+</Text>
            </Pressable>
          </View>

          <Text style={styles.note} testID="drink-sheet-note">
            {drinkSheetNote(tile)}
          </Text>

          <Pressable
            onPress={confirm}
            disabled={busy}
            style={({ pressed }) => [styles.cta, (pressed || busy) && styles.ctaPressed]}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy, busy }}
            testID="drink-confirm"
          >
            <Text style={styles.ctaText}>{busy ? 'Saving…' : confirmLabel(tile, oz)}</Text>
          </Pressable>
          <Pressable onPress={onCancel} style={styles.notNow} accessibilityRole="button" testID="drink-not-now">
            <Text style={styles.notNowText}>Not now</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </AFModal>
  );
}

const MONO = 'IBMPlexMono_400Regular';

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: withAlpha(af.canvas, 0.6), justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: af.surface,
    borderTopLeftRadius: afLayout.radiusSheet,
    borderTopRightRadius: afLayout.radiusSheet,
    borderTopWidth: afLayout.hairline,
    borderTopColor: af.border,
    paddingTop: 26,
    paddingHorizontal: 22,
    paddingBottom: 34,
  },
  eyebrow: { fontFamily: MONO, fontSize: 11, letterSpacing: 2, color: af.textSecondary },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 26, lineHeight: 32, letterSpacing: -0.8, color: af.textPrimary, marginTop: 6 },
  tiles: { flexDirection: 'row', gap: 8, marginTop: 14 },
  tile: {
    flex: 1,
    minHeight: 104,
    borderRadius: afLayout.radiusTile,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    backgroundColor: withAlpha(af.textPrimary, 0.03),
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingBottom: 8,
    paddingHorizontal: 6,
  },
  tileOn: { borderColor: af.textPrimary, borderWidth: 2 },
  tileArt: {
    alignSelf: 'stretch',
    height: 66,
    borderRadius: 12,
    backgroundColor: withAlpha(af.textPrimary, 0.05),
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // The product photo is a square with the can in its middle third; the art
  // box clips it, as the HydroScan card does.
  can: { position: 'absolute', width: 124, height: 124, top: -16, left: '50%', marginLeft: -62 },
  tileLabel: { fontFamily: 'Inter_400Regular', fontSize: 14, color: af.textPrimary },
  amounts: { flexDirection: 'row', gap: 8, marginTop: 12 },
  amount: {
    flex: 1,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: withAlpha(af.textPrimary, 0.06),
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountOn: { backgroundColor: af.primaryFill },
  amountText: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: af.textPrimary },
  amountTextOn: { color: af.onPrimaryFill },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, marginTop: 10 },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepGlyph: { fontFamily: 'Inter_400Regular', fontSize: 18, lineHeight: 22, color: af.textPrimary },
  stepValue: { fontFamily: MONO, fontSize: 13, color: af.textSecondary, minWidth: 56, textAlign: 'center' },
  note: { fontFamily: 'Inter_400Regular', fontSize: 12.5, lineHeight: 18, color: af.textSecondary, marginTop: 12 },
  cta: {
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: af.primaryFill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  ctaPressed: { opacity: 0.85 },
  ctaText: { fontFamily: 'Inter_600SemiBold', fontSize: 16, color: af.onPrimaryFill },
  notNow: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  notNowText: { fontFamily: 'Inter_400Regular', fontSize: 14, color: af.textSecondary, textDecorationLine: 'underline' },
});
