import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { DialProps } from './ArchPadDial';

const BEAD_SIZE = 54;
const BEAD_GAP = 10;
const BEAD_PITCH = BEAD_SIZE + BEAD_GAP;
const VISIBLE_OFFSETS = [-3, -2, -1, 0, 1, 2, 3];

/**
 * Dial Style 4 — Numbered Tasbih Bead String:
 * - Completely hides the circular dial, SVG ring, and `%` badge.
 * - Renders ONLY numbered 3D-shaded beads gliding smoothly along a slanted cord locked at -20°.
 *
 * CRITICAL Reanimated Rule:
 * - Apply `transform: [{ rotate: '-20deg' }]` STRICTLY to the outer static wrapper `View`.
 * - Animate ONLY `translateX` on the inner `Animated.View` bead track.
 * - Never combine rotation and translation on the same animated node.
 */
export function BeadStringDial({
  totalCount,
  theme,
}: DialProps): React.JSX.Element {
  const prevCountRef = useRef<number>(totalCount);
  const trackX = useSharedValue(0);

  useEffect(() => {
    const prev = prevCountRef.current;
    prevCountRef.current = totalCount;

    if (totalCount === prev) {
      return;
    }

    // Slide the track by one bead pitch along the cord axis, then smoothly settle to 0
    const direction = totalCount > prev ? 1 : -1;
    trackX.value = direction * BEAD_PITCH;
    trackX.value = withTiming(0, {
      duration: 210,
      easing: Easing.out(Easing.cubic),
    });
  }, [totalCount, trackX]);

  // Animate ONLY translateX on the inner Animated.View
  const animatedTrackStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: trackX.value }],
  }));

  return (
    <View style={styles.viewport}>
      {/* Static outer wrapper strictly locked at -20deg */}
      <View style={styles.slantedCordWrapper}>
        {/* Cord line running behind the beads */}
        <View
          style={[
            styles.cordLine,
            {
              backgroundColor: theme.cordColor,
              opacity: theme.isStealth ? 0.35 : 0.75,
            },
          ]}
        />

        {/* Animated inner bead track: ONLY translateX is animated here */}
        <Animated.View style={[styles.beadTrack, animatedTrackStyle]}>
          {VISIBLE_OFFSETS.map((offset) => {
            const beadNumber = totalCount + offset;
            const isCenter = offset === 0;
            const isVisible = beadNumber >= 0;

            return (
              <View
                key={offset}
                style={[
                  styles.beadSlot,
                  { opacity: isVisible ? 1 : 0 },
                ]}
              >
                <View
                  style={[
                    styles.beadBody,
                    isCenter && styles.centerBeadBody,
                    {
                      backgroundColor: isCenter
                        ? theme.accent
                        : theme.beadBase,
                      borderColor: isCenter
                        ? theme.beadHighlight
                        : theme.border,
                      shadowColor: theme.beadShadow,
                      opacity: theme.isStealth
                        ? isCenter
                          ? 0.45
                          : 0.25
                        : isCenter
                          ? 1
                          : 0.88,
                    },
                  ]}
                >
                  {/* 3D specular highlight */}
                  {!theme.isStealth && (
                    <View
                      style={[
                        styles.specularHighlight,
                        {
                          backgroundColor: isCenter
                            ? '#ffffff'
                            : theme.beadHighlight,
                          opacity: isCenter ? 0.35 : 0.22,
                        },
                      ]}
                    />
                  )}
                  <Text
                    style={[
                      styles.beadNumber,
                      isCenter && styles.centerBeadNumber,
                      {
                        color: isCenter
                          ? theme.accentContrast
                          : theme.textPrimary,
                        opacity: theme.stealthDimOpacity,
                      },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {beadNumber >= 0 ? beadNumber : ''}
                  </Text>
                </View>
              </View>
            );
          })}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    width: 260,
    height: 232,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  slantedCordWrapper: {
    width: 460,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-20deg' }],
  },
  cordLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 3,
    borderRadius: 2,
  },
  beadTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  beadSlot: {
    width: BEAD_PITCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  beadBody: {
    width: BEAD_SIZE,
    height: BEAD_SIZE,
    borderRadius: BEAD_SIZE / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 6,
  },
  centerBeadBody: {
    width: BEAD_SIZE + 14,
    height: BEAD_SIZE + 14,
    borderRadius: (BEAD_SIZE + 14) / 2,
    borderWidth: 2,
  },
  specularHighlight: {
    position: 'absolute',
    top: 7,
    left: 11,
    width: 18,
    height: 10,
    borderRadius: 9,
  },
  beadNumber: {
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    paddingHorizontal: 4,
  },
  centerBeadNumber: {
    fontSize: 22,
    fontWeight: '800',
  },
});
