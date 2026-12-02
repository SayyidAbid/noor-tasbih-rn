import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { DialProps } from './ArchPadDial';

const SIZE = 240;
const RADIUS = 104;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Dial Style 2 — Minimalist Halo:
 * Frameless dashed SVG halo surrounding the central count.
 */
export function HaloDial({
  totalCount,
  beadsInLap,
  lapLimit,
  lapProgressPercent,
  theme,
}: DialProps): React.JSX.Element {
  const ratio = Math.min(1, Math.max(0, beadsInLap / Math.max(1, lapLimit)));
  const dashOffset = CIRCUMFERENCE * (1 - ratio);

  return (
    <View style={styles.container}>
      <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
        {/* Outer frameless dashed halo */}
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke={theme.border}
          strokeWidth={2.5}
          strokeDasharray="6 8"
          opacity={theme.isStealth ? 0.4 : 0.85}
        />
        {/* Active progress arc starting at 12 o'clock */}
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke={theme.accent}
          strokeWidth={3.5}
          strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          opacity={theme.isStealth ? 0.45 : 0.95}
        />
      </Svg>

      <Text
        style={[
          styles.countText,
          {
            color: theme.accent,
            opacity: theme.stealthDimOpacity,
          },
        ]}
      >
        {totalCount}
      </Text>

      {!theme.isStealth && (
        <Text style={[styles.percentText, { color: theme.textSecondary }]}>
          {lapProgressPercent}%
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontSize: 68,
    fontWeight: '300',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  percentText: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
