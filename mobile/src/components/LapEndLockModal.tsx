import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppTheme } from '../theme/themes';

export interface LapEndLockModalProps {
  visible: boolean;
  counterTitle: string;
  lapLimit: number;
  completedRounds: number;
  theme: AppTheme;
  onNextDhikr: () => void;
  onContinueNextRound: () => void;
  onResetToZero: () => void;
}

/**
 * Shown when Lap End Lock is enabled in Settings and the user completes a lap.
 * Pauses counting and offers: Go to Next Dhikr, Continue Next Round, or Reset to 0.
 */
export function LapEndLockModal({
  visible,
  counterTitle,
  lapLimit,
  completedRounds,
  theme,
  onNextDhikr,
  onContinueNextRound,
  onResetToZero,
}: LapEndLockModalProps): React.JSX.Element {
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onContinueNextRound}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.eyebrow, { color: theme.accent }]}>
            ROUND {completedRounds} COMPLETE
          </Text>
          <Text style={[styles.title, { color: theme.textPrimary }]}>
            {counterTitle}
          </Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            You reached {lapLimit} counts. Choose how you would like to
            continue.
          </Text>

          <View style={styles.buttonsStack}>
            <Pressable
              onPress={onNextDhikr}
              style={[
                styles.primaryBtn,
                { backgroundColor: theme.accent, borderColor: theme.accent },
              ]}
            >
              <Text
                style={[styles.primaryBtnText, { color: theme.accentContrast }]}
              >
                Go to Next Dhikr ›
              </Text>
            </Pressable>

            <Pressable
              onPress={onContinueNextRound}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                style={[styles.secondaryBtnText, { color: theme.textPrimary }]}
              >
                Continue Next Round
              </Text>
            </Pressable>

            <Pressable
              onPress={onResetToZero}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: theme.background,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.secondaryBtnText,
                  { color: theme.textSecondary },
                ]}
              >
                ↻ Reset to 0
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
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '92%',
    maxWidth: 420,
    borderRadius: 22,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 8,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 8,
    lineHeight: 19,
  },
  buttonsStack: {
    width: '100%',
    gap: 10,
  },
  primaryBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
