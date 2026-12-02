import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { DialProps } from './ArchPadDial';

const CONTAINER_SIZE = 256;
const RING_RADIUS = 104;
const CENTER = CONTAINER_SIZE / 2;
const CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const BADGE_SIZE = 38;

/**
 * Dial Style 3 — Classic Circular Dial:
 * Circular SVG dial with a clockwise orbiting `%` progress badge starting at 12 o'clock.
 */
export function ClassicCircularDial({
  totalCount,
  beadsInLap,
  lapLimit,
  lapProgressPercent,
  theme,
  isPressed = false,
}: DialProps): React.JSX.Element {
  const ratio = Math.min(1, Math.max(0, beadsInLap / Math.max(1, lapLimit)));
  const dashOffset = CIRCUMFERENCE * (1 - ratio);

  // Orbit angle starts at 12 o'clock (-90 deg = -PI/2) and moves clockwise (+ratio * 2*PI)
  const angleRad = -Math.PI / 2 + ratio * 2 * Math.PI;
  const badgeCenterX = CENTER + RING_RADIUS * Math.cos(angleRad);
  const badgeCenterY = CENTER + RING_RADIUS * Math.sin(angleRad);

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.innerDisc,
          {
            backgroundColor: isPressed ? theme.surfaceElevated : theme.surface,
            borderColor: theme.border,
          },
        ]}
      />

      <Svg
        width={CONTAINER_SIZE}
        height={CONTAINER_SIZE}
        style={StyleSheet.absoluteFill}
      >
        <Circle
          cx={CENTER}
          cy={CENTER}
          r={RING_RADIUS}
          fill="none"
          stroke={theme.border}
          strokeWidth={6}
          opacity={theme.isStealth ? 0.45 : 0.75}
        />
        <Circle
          cx={CENTER}
          cy={CENTER}
          r={RING_RADIUS}
          fill="none"
          stroke={theme.accent}
          strokeWidth={6}
          strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
          opacity={theme.isStealth ? 0.45 : 1}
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
            styles.orbitBadge,
            {
              left: badgeCenterX - BADGE_SIZE / 2,
              top: badgeCenterY - BADGE_SIZE / 2,
              backgroundColor: theme.accent,
              borderColor: theme.background,
            },
          ]}
        >
          <Text
            style={[
              styles.orbitBadgeText,
              { color: theme.accentContrast },
            ]}
          >
            {lapProgressPercent}%
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: CONTAINER_SIZE,
    height: CONTAINER_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerDisc: {
    position: 'absolute',
    width: RING_RADIUS * 2 - 14,
    height: RING_RADIUS * 2 - 14,
    borderRadius: RING_RADIUS,
    borderWidth: 1,
  },
  countText: {
    fontSize: 64,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  orbitBadge: {
    position: 'absolute',
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbitBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
