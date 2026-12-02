import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import {
  LAP_CHIME_PRESETS,
  LAP_VIBRATION_OPTIONS,
  TAP_SOUND_PRESETS,
  TAP_VIBRATION_OPTIONS,
  triggerBeadTapFeedback,
  triggerLapCompletionFeedback,
} from '../services/audioHapticsService';
import { AppTheme } from '../theme/themes';
import { AudioHapticsPreferences } from '../types/models';

export interface SoundVibrationStudioProps {
  audioHaptics: AudioHapticsPreferences;
  theme: AppTheme;
  onChange: (patch: Partial<AudioHapticsPreferences>) => void;
}

export function SoundVibrationStudio({
  audioHaptics,
  theme,
  onChange,
}: SoundVibrationStudioProps): React.JSX.Element {
  const adjustTapVolume = (delta: number) => {
    const next = Math.min(100, Math.max(5, audioHaptics.tapVolume + delta));
    onChange({ tapVolume: next });
  };

  const adjustLapVolume = (delta: number) => {
    const next = Math.min(100, Math.max(10, audioHaptics.lapVolume + delta));
    onChange({ lapVolume: next });
  };

  return (
    <View style={styles.container}>
      {/* Channel 1: Bead Tap Feedback */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.rowHeader}>
          <View style={styles.rowTitleWrap}>
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              ♪ Bead Tap Feedback
            </Text>
            <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]}>
              Plays on every bead tap
            </Text>
          </View>
          <Switch
            value={audioHaptics.tapSoundOn}
            onValueChange={(value) => onChange({ tapSoundOn: value })}
            trackColor={{ false: theme.border, true: theme.accentMuted }}
            thumbColor={
              audioHaptics.tapSoundOn ? theme.accent : theme.textSecondary
            }
          />
        </View>

        <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          Tap Sound Preset
        </Text>
        <View style={styles.chipGrid}>
          {TAP_SOUND_PRESETS.map((preset) => {
            const active = audioHaptics.tapSoundType === preset.id;
            return (
              <Pressable
                key={preset.id}
                onPress={() => onChange({ tapSoundType: preset.id })}
                style={[
                  styles.chip,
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
                    styles.chipText,
                    {
                      color: active ? theme.accentContrast : theme.textPrimary,
                    },
                  ]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Tap Volume (5%–100%) */}
        <View style={styles.sliderHeader}>
          <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
            Tap Volume
          </Text>
          <Text style={[styles.valueBadge, { color: theme.accent }]}>
            {audioHaptics.tapVolume}%
          </Text>
        </View>
        <View style={styles.stepperRow}>
          <Pressable
            onPress={() => adjustTapVolume(-5)}
            style={[
              styles.stepBtn,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.stepBtnText, { color: theme.textPrimary }]}>
              −
            </Text>
          </Pressable>
          <View
            style={[styles.barTrack, { backgroundColor: theme.border }]}
          >
            <View
              style={[
                styles.barFill,
                {
                  width: `${audioHaptics.tapVolume}%`,
                  backgroundColor: theme.accent,
                },
              ]}
            />
          </View>
          <Pressable
            onPress={() => adjustTapVolume(5)}
            style={[
              styles.stepBtn,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.stepBtnText, { color: theme.textPrimary }]}>
              +
            </Text>
          </Pressable>
        </View>

        {/* Tap Vibration */}
        <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          Tap Vibration
        </Text>
        <View style={styles.chipGrid}>
          {TAP_VIBRATION_OPTIONS.map((opt) => {
            const active = audioHaptics.tapVibration === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => onChange({ tapVibration: opt.id })}
                style={[
                  styles.chip,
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
                    styles.chipText,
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

        <Pressable
          onPress={() => triggerBeadTapFeedback(audioHaptics)}
          style={[
            styles.testButton,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.testButtonText, { color: theme.textPrimary }]}>
            Preview Bead Tap
          </Text>
        </Pressable>
      </View>

      {/* Channel 2: Lap Completion Feedback (Independent from Tap Sound Mute) */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.rowHeader}>
          <View style={styles.rowTitleWrap}>
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              🔔 Lap Completion Feedback
            </Text>
            <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]}>
              Independent chime — still plays even if tap sound is muted
            </Text>
          </View>
          <Switch
            value={audioHaptics.lapChimeOn}
            onValueChange={(value) => onChange({ lapChimeOn: value })}
            trackColor={{ false: theme.border, true: theme.accentMuted }}
            thumbColor={
              audioHaptics.lapChimeOn ? theme.accent : theme.textSecondary
            }
          />
        </View>

        <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          Chime Preset
        </Text>
        <View style={styles.chipGrid}>
          {LAP_CHIME_PRESETS.map((preset) => {
            const active = audioHaptics.lapChimeType === preset.id;
            return (
              <Pressable
                key={preset.id}
                onPress={() => onChange({ lapChimeType: preset.id })}
                style={[
                  styles.chip,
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
                    styles.chipText,
                    {
                      color: active ? theme.accentContrast : theme.textPrimary,
                    },
                  ]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Lap Volume (10%–100%) */}
        <View style={styles.sliderHeader}>
          <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
            Chime Volume
          </Text>
          <Text style={[styles.valueBadge, { color: theme.accent }]}>
            {audioHaptics.lapVolume}%
          </Text>
        </View>
        <View style={styles.stepperRow}>
          <Pressable
            onPress={() => adjustLapVolume(-10)}
            style={[
              styles.stepBtn,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.stepBtnText, { color: theme.textPrimary }]}>
              −
            </Text>
          </Pressable>
          <View
            style={[styles.barTrack, { backgroundColor: theme.border }]}
          >
            <View
              style={[
                styles.barFill,
                {
                  width: `${audioHaptics.lapVolume}%`,
                  backgroundColor: theme.accent,
                },
              ]}
            />
          </View>
          <Pressable
            onPress={() => adjustLapVolume(10)}
            style={[
              styles.stepBtn,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.stepBtnText, { color: theme.textPrimary }]}>
              +
            </Text>
          </Pressable>
        </View>

        {/* Lap Vibration Pattern */}
        <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          Lap Vibration Pattern
        </Text>
        <View style={styles.chipGrid}>
          {LAP_VIBRATION_OPTIONS.map((opt) => {
            const active = audioHaptics.lapVibration === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => onChange({ lapVibration: opt.id })}
                style={[
                  styles.chip,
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
                    styles.chipText,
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

        <Pressable
          onPress={() => triggerLapCompletionFeedback(audioHaptics)}
          style={[
            styles.testButton,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.testButtonText, { color: theme.textPrimary }]}>
            Preview Lap Chime
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowTitleWrap: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  cardSubtitle: {
    fontSize: 12,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sliderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  valueBadge: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 18,
    fontWeight: '600',
  },
  barTrack: {
    flex: 1,
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  testButton: {
    marginTop: 4,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  testButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
