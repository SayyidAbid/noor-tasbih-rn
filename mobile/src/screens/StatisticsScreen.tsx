import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTasbihStore } from '../store/useTasbihStore';
import { AppTheme } from '../theme/themes';
import { StatsPeriod } from '../types/models';
import {
  computeLocalStatsSummary,
  formatDurationCompact,
} from '../utils/statsCalculator';

export interface StatisticsScreenProps {
  theme: AppTheme;
}

const PERIOD_OPTIONS: Array<{ id: StatsPeriod; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: '3m', label: '3M' },
  { id: '6m', label: '6M' },
];

export function StatisticsScreen({
  theme,
}: StatisticsScreenProps): React.JSX.Element {
  const counters = useTasbihStore((s) => s.counters);
  const dailyLogs = useTasbihStore((s) => s.dailyLogs);
  const currentCounterId = useTasbihStore((s) => s.currentCounterId);

  const [scopeMode, setScopeMode] = useState<'common' | 'per_dhikr'>('common');
  const [selectedDhikrId, setSelectedDhikrId] = useState<string>(
    currentCounterId ?? counters[0]?.clientId ?? ''
  );
  const [period, setPeriod] = useState<StatsPeriod>('week');
  const [selectedBarId, setSelectedBarId] = useState<string | null>(null);
  const [selectedHeatmapKey, setSelectedHeatmapKey] = useState<string | null>(
    null
  );

  const effectiveDhikrId =
    scopeMode === 'common'
      ? 'all'
      : selectedDhikrId || counters[0]?.clientId || 'all';

  const summary = useMemo(
    () => computeLocalStatsSummary(dailyLogs, period, effectiveDhikrId),
    [dailyLogs, period, effectiveDhikrId]
  );

  const selectedBar = useMemo(
    () =>
      summary.bars.find((b) => b.id === selectedBarId) ??
      summary.bars[summary.bars.length - 1] ??
      null,
    [selectedBarId, summary.bars]
  );

  const selectedHeatCell = useMemo(
    () =>
      summary.calendar14Days.find((c) => c.dateKey === selectedHeatmapKey) ??
      summary.calendar14Days[summary.calendar14Days.length - 1] ??
      null,
    [selectedHeatmapKey, summary.calendar14Days]
  );

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <Text
        style={[
          styles.screenTitle,
          { color: theme.textPrimary, opacity: theme.stealthDimOpacity },
        ]}
      >
        📈 Statistics
      </Text>

      {/* Common vs Per-Dhikr Toggle */}
      <View
        style={[
          styles.segmentedWrap,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Pressable
          onPress={() => setScopeMode('common')}
          style={[
            styles.segmentBtn,
            scopeMode === 'common' && { backgroundColor: theme.accent },
          ]}
        >
          <Text
            style={[
              styles.segmentText,
              {
                color:
                  scopeMode === 'common'
                    ? theme.accentContrast
                    : theme.textSecondary,
              },
            ]}
          >
            Common (All Dhikr)
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setScopeMode('per_dhikr')}
          style={[
            styles.segmentBtn,
            scopeMode === 'per_dhikr' && { backgroundColor: theme.accent },
          ]}
        >
          <Text
            style={[
              styles.segmentText,
              {
                color:
                  scopeMode === 'per_dhikr'
                    ? theme.accentContrast
                    : theme.textSecondary,
              },
            ]}
          >
            Per-Dhikr
          </Text>
        </Pressable>
      </View>

      {/* Dhikr Selector Pills (when Per-Dhikr is active) */}
      {scopeMode === 'per_dhikr' && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dhikrPickerRow}
        >
          {counters.map((counter) => {
            const active = effectiveDhikrId === counter.clientId;
            return (
              <Pressable
                key={counter.clientId}
                onPress={() => setSelectedDhikrId(counter.clientId)}
                style={[
                  styles.dhikrChip,
                  {
                    backgroundColor: active ? theme.accent : theme.surface,
                    borderColor: active ? theme.accent : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dhikrChipText,
                    {
                      color: active ? theme.accentContrast : theme.textPrimary,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {counter.title}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Summary KPI Cards: Today, Streak 🔥, Lifetime ∞ */}
      <View style={styles.kpiRow}>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>
            Today
          </Text>
          <Text
            style={[
              styles.kpiValue,
              { color: theme.accent, opacity: theme.stealthDimOpacity },
            ]}
          >
            {summary.kpis.today}
          </Text>
        </View>

        <View
          style={[
            styles.kpiCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>
            Streak 🔥
          </Text>
          <Text
            style={[
              styles.kpiValue,
              { color: theme.textPrimary, opacity: theme.stealthDimOpacity },
            ]}
          >
            {summary.kpis.streak}d
          </Text>
        </View>

        <View
          style={[
            styles.kpiCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>
            Lifetime ∞
          </Text>
          <Text
            style={[
              styles.kpiValue,
              { color: theme.textPrimary, opacity: theme.stealthDimOpacity },
            ]}
          >
            {summary.kpis.lifetime}
          </Text>
        </View>
      </View>

      {/* Interactive Period Bar Chart */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.cardHeaderRow}>
          <Text style={[styles.cardHeading, { color: theme.textPrimary }]}>
            Period Activity
          </Text>
          {selectedBar && (
            <Text style={[styles.barTooltip, { color: theme.accent }]}>
              {selectedBar.rangeLabel}: {selectedBar.count}
            </Text>
          )}
        </View>

        <View style={styles.periodPillsRow}>
          {PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => {
                  setPeriod(opt.id);
                  setSelectedBarId(null);
                }}
                style={[
                  styles.periodPill,
                  {
                    backgroundColor: active
                      ? theme.accent
                      : theme.surfaceElevated,
                    borderColor: active ? theme.accent : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.periodPillText,
                    {
                      color: active ? theme.accentContrast : theme.textPrimary,
                    },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Interactive Bars */}
        <View style={styles.chartArea}>
          {summary.bars.map((bar) => {
            const isSelected = selectedBar?.id === bar.id;
            const heightPct =
              summary.maxBarCount > 0
                ? Math.max(6, Math.round((bar.count / summary.maxBarCount) * 100))
                : 6;
            return (
              <Pressable
                key={bar.id}
                onPress={() => setSelectedBarId(bar.id)}
                style={styles.barColumn}
              >
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: `${heightPct}%`,
                        backgroundColor: theme.accent,
                        opacity:
                          bar.count === 0
                            ? 0.14
                            : isSelected
                              ? 1
                              : 0.58,
                      },
                    ]}
                  />
                </View>
                <Text
                  style={[
                    styles.barLabel,
                    {
                      color: isSelected ? theme.accent : theme.textSecondary,
                      fontWeight: isSelected ? '700' : '500',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {bar.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Derived Metrics: Avg/day, Active days, Rounds, Time */}
        <View
          style={[styles.derivedGrid, { borderTopColor: theme.border }]}
        >
          <View style={styles.derivedItem}>
            <Text style={[styles.derivedLabel, { color: theme.textSecondary }]}>
              Avg/day
            </Text>
            <Text style={[styles.derivedValue, { color: theme.textPrimary }]}>
              {summary.derived.avgPerDay}
            </Text>
          </View>

          <View style={styles.derivedItem}>
            <Text style={[styles.derivedLabel, { color: theme.textSecondary }]}>
              Active days
            </Text>
            <Text style={[styles.derivedValue, { color: theme.textPrimary }]}>
              {summary.derived.activeDays}
            </Text>
          </View>

          <View style={styles.derivedItem}>
            <Text style={[styles.derivedLabel, { color: theme.textSecondary }]}>
              Rounds
            </Text>
            <Text style={[styles.derivedValue, { color: theme.textPrimary }]}>
              {summary.derived.rounds}
            </Text>
          </View>

          <View style={styles.derivedItem}>
            <Text style={[styles.derivedLabel, { color: theme.textSecondary }]}>
              Time
            </Text>
            <Text style={[styles.derivedValue, { color: theme.textPrimary }]}>
              {formatDurationCompact(summary.derived.durationSec)}
            </Text>
          </View>
        </View>
      </View>

      {/* Calendar 14-Day Activity Heatmap (Strict Active Theme Accent Opacity Ramp — Zero Green) */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.cardHeaderRow}>
          <Text style={[styles.cardHeading, { color: theme.textPrimary }]}>
            Calendar (14 Days)
          </Text>
          {selectedHeatCell && (
            <Text style={[styles.barTooltip, { color: theme.accent }]}>
              {selectedHeatCell.dateKey}: {selectedHeatCell.count}
            </Text>
          )}
        </View>

        <View style={styles.heatmapGrid}>
          {summary.calendar14Days.map((cell) => {
            const isSelected = selectedHeatCell?.dateKey === cell.dateKey;
            return (
              <Pressable
                key={cell.dateKey}
                onPress={() => setSelectedHeatmapKey(cell.dateKey)}
                style={[
                  styles.heatmapCellWrap,
                  {
                    borderColor: isSelected ? theme.accent : theme.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.heatmapFill,
                    {
                      backgroundColor: theme.accent,
                      opacity: cell.accentOpacity,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.heatmapDayNum,
                    {
                      color:
                        cell.intensityLevel >= 3
                          ? theme.accentContrast
                          : theme.textPrimary,
                    },
                  ]}
                >
                  {cell.dayOfMonth}
                </Text>
                <Text
                  style={[
                    styles.heatmapDow,
                    {
                      color:
                        cell.intensityLevel >= 3
                          ? theme.accentContrast
                          : theme.textSecondary,
                    },
                  ]}
                >
                  {cell.shortDay}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    gap: 12,
    paddingBottom: 60,
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  segmentedWrap: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dhikrPickerRow: {
    gap: 8,
    paddingVertical: 2,
  },
  dhikrChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 180,
  },
  dhikrChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  kpiValue: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardHeading: {
    fontSize: 15,
    fontWeight: '700',
  },
  barTooltip: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  periodPillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  periodPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
  },
  periodPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chartArea: {
    height: 132,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    paddingTop: 8,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    height: '100%',
  },
  barTrack: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: {
    width: '72%',
    maxWidth: 28,
    borderRadius: 6,
    minHeight: 4,
  },
  barLabel: {
    fontSize: 10,
  },
  derivedGrid: {
    flexDirection: 'row',
    paddingTop: 12,
    borderTopWidth: 1,
  },
  derivedItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  derivedLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  derivedValue: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  heatmapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  heatmapCellWrap: {
    width: '13%',
    aspectRatio: 1,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heatmapFill: {
    ...StyleSheet.absoluteFillObject,
  },
  heatmapDayNum: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  heatmapDow: {
    fontSize: 9,
    fontWeight: '600',
  },
});
