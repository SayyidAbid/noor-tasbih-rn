import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TERMINOLOGY_LABELS } from '../constants/defaultPreferences';
import {
  getCounterProgressMetrics,
  resolveCurrentCounter,
  selectActiveQueue,
} from '../store/queueSelector';
import { useTasbihStore } from '../store/useTasbihStore';
import { BASE_PALETTES } from '../theme/palette';

export function CounterPlaceholderScreen(): React.JSX.Element {
  const counters = useTasbihStore((s) => s.counters);
  const dailyLogs = useTasbihStore((s) => s.dailyLogs);
  const preferences = useTasbihStore((s) => s.preferences);
  const currentCounterId = useTasbihStore((s) => s.currentCounterId);
  const incrementCounter = useTasbihStore((s) => s.incrementCounter);
  const nextCounter = useTasbihStore((s) => s.nextCounter);
  const prevCounter = useTasbihStore((s) => s.prevCounter);
  const resetCounter = useTasbihStore((s) => s.resetCounter);

  const palette = BASE_PALETTES[preferences.theme] ?? BASE_PALETTES.mono_color;
  const labels = TERMINOLOGY_LABELS[preferences.terminology];

  const activeQueue = useMemo(
    () => selectActiveQueue(counters, preferences.listSortMode, dailyLogs),
    [counters, preferences.listSortMode, dailyLogs]
  );

  const currentCounter = useMemo(
    () => resolveCurrentCounter(activeQueue, currentCounterId),
    [activeQueue, currentCounterId]
  );

  const metrics = useMemo(
    () =>
      getCounterProgressMetrics(
        currentCounter?.currentCount ?? 0,
        currentCounter?.lapLimit ?? 33
      ),
    [currentCounter]
  );

  const isStealth = preferences.theme === 'stealth_amoled';

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: palette.background }]}
    >
      {/* Uncluttered top bar: Quick Edit, Session Timer Pill, Menu only */}
      <View style={styles.topBar}>
        {!isStealth ? (
          <View
            style={[
              styles.iconButton,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[styles.iconText, { color: palette.textPrimary }]}>
              ✎
            </Text>
          </View>
        ) : (
          <View style={styles.iconSpacer} />
        )}

        <View
          style={[
            styles.timerPill,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <Text
            style={[
              styles.timerText,
              {
                color: palette.textPrimary,
                opacity: palette.stealthDimOpacity,
              },
            ]}
          >
            ▶ 00:00 ↻
          </Text>
        </View>

        <View
          style={[
            styles.iconButton,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <Text
            style={[
              styles.iconText,
              {
                color: palette.textPrimary,
                opacity: palette.stealthDimOpacity,
              },
            ]}
          >
            ⋮
          </Text>
        </View>
      </View>

      {/* Active Dhikr Header */}
      <View style={styles.headerBlock}>
        <Text
          style={[
            styles.title,
            {
              color: palette.textPrimary,
              opacity: palette.stealthDimOpacity,
            },
          ]}
          numberOfLines={2}
        >
          {currentCounter?.title ?? 'SubhanAllah'}
        </Text>
        {!isStealth && Boolean(currentCounter?.arabicText) && (
          <Text style={[styles.arabic, { color: palette.textSecondary }]}>
            {currentCounter?.arabicText}
          </Text>
        )}
      </View>

      {/* Center Tap Pad + Prev/Next Queue Controls */}
      <View style={styles.dialRow}>
        {preferences.showNavButtons ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous Dhikr"
            onPress={() => prevCounter()}
            style={[
              styles.navButton,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.navText,
                {
                  color: palette.textPrimary,
                  opacity: palette.stealthDimOpacity,
                },
              ]}
            >
              ‹
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Increment Dhikr counter"
          onPress={() => incrementCounter()}
          style={({ pressed }) => [
            styles.archPad,
            {
              backgroundColor: pressed
                ? palette.surfaceElevated
                : palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <Text
            style={[
              styles.countNumber,
              {
                color: palette.accent,
                opacity: palette.stealthDimOpacity,
              },
            ]}
          >
            {metrics.totalCount}
          </Text>
        </Pressable>

        {preferences.showNavButtons ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next Dhikr"
            onPress={() => nextCounter()}
            style={[
              styles.navButton,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.navText,
                {
                  color: palette.textPrimary,
                  opacity: palette.stealthDimOpacity,
                },
              ]}
            >
              ›
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* Footer Metrics & Reset */}
      <View style={styles.footerRow}>
        <Text
          style={[
            styles.metricText,
            {
              color: palette.textSecondary,
              opacity: palette.stealthDimOpacity,
            },
          ]}
        >
          {labels.round}: {metrics.completedRounds}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset counter"
          onPress={() => resetCounter()}
          style={[
            styles.resetButton,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <Text
            style={[
              styles.resetText,
              {
                color: palette.textPrimary,
                opacity: palette.stealthDimOpacity,
              },
            ]}
          >
            ↻
          </Text>
        </Pressable>

        <Text
          style={[
            styles.metricText,
            {
              color: palette.textSecondary,
              opacity: palette.stealthDimOpacity,
            },
          ]}
        >
          {labels.unit}: {metrics.beadsInLap} / {currentCounter?.lapLimit ?? 33}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'space-between',
    paddingVertical: 16,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSpacer: {
    width: 42,
    height: 42,
  },
  iconText: {
    fontSize: 18,
  },
  timerPill: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  timerText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  headerBlock: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    textAlign: 'center',
  },
  arabic: {
    fontSize: 20,
    textAlign: 'center',
  },
  dialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  navButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navText: {
    fontSize: 24,
    lineHeight: 26,
  },
  archPad: {
    width: 228,
    height: 228,
    borderRadius: 38,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countNumber: {
    fontSize: 64,
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
  },
  metricText: {
    fontSize: 14,
    fontWeight: '500',
  },
  resetButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: {
    fontSize: 18,
  },
});
