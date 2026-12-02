import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { AppTheme } from '../../theme/themes';

export interface DialProps {
  totalCount: number;
  beadsInLap: number;
  lapLimit: number;
  lapProgressPercent: number;
  theme: AppTheme;
  isPressed?: boolean;
}

const PAD_SIZE = 232;
const STROKE_WIDTH = 4;
const CORNER_RADIUS = 38;

/**
 * Dial Style 1 — Sculpted Arch Pad (Default):
 * Soft-cornered squircle (borderRadius: 38) tap pad with subtle elevation and SVG progress ring.
 */
export function ArchPadDial({
  totalCount,
  beadsInLap,
  lapLimit,
  lapProgressPercent,
  theme,
  isPressed = false,
}: DialProps): React.JSX.Element {
  const innerSize = PAD_SIZE - STROKE_WIDTH;
  // Approximate rounded-rect perimeter: 4 * (s - 2r) + 2 * pi * r
  const straight = innerSize - 2 * CORNER_RADIUS;
  const perimeter = 4 * straight + 2 * Math.PI * CORNER_RADIUS;
  const ratio = Math.min(1, Math.max(0, beadsInLap / Math.max(1, lapLimit)));
  const dashOffset = perimeter * (1 - ratio);

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: isPressed ? theme.surfaceElevated : theme.surface,
          borderColor: theme.border,
          shadowColor: theme.isStealth ? 'transparent' : '#000000',
          elevation: theme.isStealth ? 0 : 8,
        },
      ]}
    >
      <Svg
        width={PAD_SIZE}
        height={PAD_SIZE}
        style={StyleSheet.absoluteFill}
      >
        <Rect
          x={STROKE_WIDTH / 2}
          y={STROKE_WIDTH / 2}
          width={innerSize}
          height={innerSize}
          rx={CORNER_RADIUS}
          ry={CORNER_RADIUS}
          fill="none"
          stroke={theme.border}
          strokeWidth={STROKE_WIDTH}
          opacity={theme.isStealth ? 0.45 : 0.7}
        />
        <Rect
          x={STROKE_WIDTH / 2}
          y={STROKE_WIDTH / 2}
          width={innerSize}
          height={innerSize}
          rx={CORNER_RADIUS}
          ry={CORNER_RADIUS}
          fill="none"
          stroke={theme.accent}
          strokeWidth={STROKE_WIDTH}
          strokeDasharray={`${perimeter} ${perimeter}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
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
        <View
          style={[
            styles.percentPill,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
            },
          ]}
        >
          <Text style={[styles.percentText, { color: theme.textSecondary }]}>
            {lapProgressPercent}%
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: PAD_SIZE,
    height: PAD_SIZE,
    borderRadius: CORNER_RADIUS,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
  },
  countText: {
    fontSize: 66,
    fontWeight: '700',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  percentPill: {
    position: 'absolute',
    bottom: 20,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  percentText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
