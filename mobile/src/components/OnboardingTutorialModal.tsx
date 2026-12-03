import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppTheme } from '../theme/themes';

export interface OnboardingTutorialModalProps {
  visible: boolean;
  theme: AppTheme;
  onComplete: () => void;
}

const TUTORIAL_STEPS = [
  {
    icon: '📿',
    title: 'Zero-Lag Continuous Counting',
    body: 'Tap the center dial to count smoothly past your round target. Rounds appear on the lower-left and per-round progress on the lower-right.',
  },
  {
    icon: '‹ ›',
    title: 'Swipe or Tap Through Your Queue',
    body: 'Swipe horizontally across the dial or use the ‹ / › buttons to move through your active Dhikr list in your chosen order.',
  },
  {
    icon: '◯ ✕',
    title: 'Draw a Circle or Cross to Reset',
    body: 'Draw a circle (◯) or cross (✕) over the dial—or tap ↻—to reset the current count to 0. A 3.5-second Undo button protects against accidental resets, and your daily history is always preserved.',
  },
  {
    icon: '♪ 🔔',
    title: 'Independent Tap & Lap Audio',
    body: 'Customize bead tap sounds and lap completion chimes separately in Settings. Muting bead tap clicks will never silence your lap completion chime.',
  },
  {
    icon: '⋮',
    title: 'Themes, Dials & Menu',
    body: 'Tap ⋮ in the top corner to open Counter List, Statistics, Smart Ring, Bio-Sensor, and Settings—including 6 themes, Stealth AMOLED mode, and 4 dial styles.',
  },
];

export function OnboardingTutorialModal({
  visible,
  theme,
  onComplete,
}: OnboardingTutorialModalProps): React.JSX.Element {
  const [stepIndex, setStepIndex] = useState(0);
  const step = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;

  const handleFinish = () => {
    setStepIndex(0);
    onComplete();
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={handleFinish}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.topRow}>
            <Text style={[styles.stepCounter, { color: theme.textSecondary }]}>
              Step {stepIndex + 1} of {TUTORIAL_STEPS.length}
            </Text>
            <Pressable onPress={handleFinish}>
              <Text style={[styles.skipText, { color: theme.textSecondary }]}>
                Skip
              </Text>
            </Pressable>
          </View>

          <View
            style={[
              styles.iconBubble,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.iconText, { color: theme.accent }]}>
              {step.icon}
            </Text>
          </View>

          <Text style={[styles.title, { color: theme.textPrimary }]}>
            {step.title}
          </Text>
          <Text style={[styles.body, { color: theme.textSecondary }]}>
            {step.body}
          </Text>

          {/* Progress Dots */}
          <View style={styles.dotsRow}>
            {TUTORIAL_STEPS.map((_, idx) => (
              <View
                key={idx}
                style={[
                  styles.dot,
                  {
                    backgroundColor:
                      idx === stepIndex ? theme.accent : theme.border,
                    width: idx === stepIndex ? 20 : 7,
                  },
                ]}
              />
            ))}
          </View>

          <View style={styles.footerBtns}>
            {stepIndex > 0 ? (
              <Pressable
                onPress={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                style={[
                  styles.navBtn,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text
                  style={[styles.navBtnText, { color: theme.textPrimary }]}
                >
                  Back
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => {
                if (isLast) {
                  handleFinish();
                } else {
                  setStepIndex((prev) => prev + 1);
                }
              }}
              style={[
                styles.navBtn,
                {
                  backgroundColor: theme.accent,
                  borderColor: theme.accent,
                },
              ]}
            >
              <Text
                style={[styles.navBtnText, { color: theme.accentContrast }]}
              >
                {isLast ? 'Start Counting' : 'Next'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '92%',
    maxWidth: 440,
    borderRadius: 22,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  topRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepCounter: {
    fontSize: 12,
    fontWeight: '600',
  },
  skipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  iconBubble: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  iconText: {
    fontSize: 28,
    fontWeight: '700',
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginVertical: 4,
  },
  dot: {
    height: 7,
    borderRadius: 4,
  },
  footerBtns: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  navBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
  },
  navBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
