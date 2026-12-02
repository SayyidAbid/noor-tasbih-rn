import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppTheme, THEME_LIST } from '../theme/themes';
import {
  AudioHapticsPreferences,
  DialStyle,
  ResetGestureMode,
  TerminologyMode,
  ThemeId,
  UserPreferences,
} from '../types/models';
import { BackupSyncHub } from './BackupSyncHub';
import { SoundVibrationStudio } from './SoundVibrationStudio';

export interface SettingsModalProps {
  visible: boolean;
  preferences: UserPreferences;
  theme: AppTheme;
  onClose: () => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onOpenTutorial: () => void;
  onOpenSubscription: () => void;
}

const DIAL_OPTIONS: Array<{ id: DialStyle; label: string; desc: string }> = [
  { id: 'arch_pad', label: 'Sculpted Arch Pad', desc: 'Soft squircle pad' },
  { id: 'halo', label: 'Minimalist Halo', desc: 'Frameless dashed ring' },
  {
    id: 'classic_circular',
    label: 'Classic Circular',
    desc: 'Orbiting % badge',
  },
  {
    id: 'bead_string',
    label: 'Numbered Bead String',
    desc: 'Slanted gliding beads',
  },
];

const TERMINOLOGY_OPTIONS: Array<{ id: TerminologyMode; label: string }> = [
  { id: 'beads_rounds', label: 'Beads & Rounds' },
  { id: 'count_laps', label: 'Count & Laps' },
  { id: 'dhikr_cycles', label: 'Dhikr & Cycles' },
];

const RESET_GESTURE_OPTIONS: Array<{ id: ResetGestureMode; label: string }> = [
  { id: 'both', label: 'Both (◯ & ✕)' },
  { id: 'circle', label: 'Circle Only (◯)' },
  { id: 'cross', label: 'Cross Only (✕)' },
  { id: 'off', label: 'Off' },
];

export function SettingsModal({
  visible,
  preferences,
  theme,
  onClose,
  onUpdatePreferences,
  onOpenTutorial,
  onOpenSubscription,
}: SettingsModalProps): React.JSX.Element {
  const handleAudioChange = (patch: Partial<AudioHapticsPreferences>) => {
    onUpdatePreferences({
      audioHaptics: {
        ...preferences.audioHaptics,
        ...patch,
      },
    });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[styles.safe, { backgroundColor: theme.background }]}
      >
        <View
          style={[styles.header, { borderBottomColor: theme.border }]}
        >
          <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
            ⚙ Settings
          </Text>
          <Pressable
            onPress={onClose}
            style={[
              styles.closeBtn,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.closeBtnText, { color: theme.textPrimary }]}>
              Done
            </Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Six Color Themes */}
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            COLOR THEME
          </Text>
          <View style={styles.themeGrid}>
            {THEME_LIST.map((item) => {
              const selected = preferences.theme === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() =>
                    onUpdatePreferences({ theme: item.id as ThemeId })
                  }
                  style={[
                    styles.themeCard,
                    {
                      backgroundColor: item.surface,
                      borderColor: selected ? theme.accent : item.border,
                      borderWidth: selected ? 2 : 1,
                    },
                  ]}
                >
                  <View style={styles.swatchRow}>
                    <View
                      style={[
                        styles.swatchDot,
                        {
                          backgroundColor: item.background,
                          borderColor: item.border,
                        },
                      ]}
                    />
                    <View
                      style={[
                        styles.swatchDot,
                        {
                          backgroundColor: item.accent,
                          borderColor: item.border,
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[styles.themeName, { color: item.textPrimary }]}
                    numberOfLines={2}
                  >
                    {item.name}
                  </Text>
                  <Text
                    style={[styles.themeSub, { color: item.textSecondary }]}
                    numberOfLines={2}
                  >
                    {item.subtitle}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 2. Four Counter Dial Styles */}
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            COUNTER DIAL STYLE
          </Text>
          <View style={styles.grid2Col}>
            {DIAL_OPTIONS.map((dial) => {
              const selected = preferences.dialStyle === dial.id;
              return (
                <Pressable
                  key={dial.id}
                  onPress={() => onUpdatePreferences({ dialStyle: dial.id })}
                  style={[
                    styles.optionCard,
                    {
                      backgroundColor: selected
                        ? theme.accent
                        : theme.surface,
                      borderColor: selected ? theme.accent : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.optionTitle,
                      {
                        color: selected
                          ? theme.accentContrast
                          : theme.textPrimary,
                      },
                    ]}
                  >
                    {dial.label}
                  </Text>
                  <Text
                    style={[
                      styles.optionDesc,
                      {
                        color: selected
                          ? theme.accentContrast
                          : theme.textSecondary,
                      },
                    ]}
                  >
                    {dial.desc}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 3. Terminology */}
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            COUNTER TERMINOLOGY
          </Text>
          <View style={styles.chipRow}>
            {TERMINOLOGY_OPTIONS.map((opt) => {
              const selected = preferences.terminology === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => onUpdatePreferences({ terminology: opt.id })}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? theme.accent
                        : theme.surface,
                      borderColor: selected ? theme.accent : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: selected
                          ? theme.accentContrast
                          : theme.textPrimary,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 4. Counter Controls & Reset Gestures */}
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            CONTROLS & GESTURES
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.switchRow}>
              <View style={styles.switchLabelWrap}>
                <Text
                  style={[styles.switchTitle, { color: theme.textPrimary }]}
                >
                  Show ‹ / › Navigation Buttons
                </Text>
                <Text
                  style={[styles.switchDesc, { color: theme.textSecondary }]}
                >
                  Step forward or back through your active Dhikr queue
                </Text>
              </View>
              <Switch
                value={preferences.showNavButtons}
                onValueChange={(value) =>
                  onUpdatePreferences({ showNavButtons: value })
                }
                trackColor={{ false: theme.border, true: theme.accentMuted }}
                thumbColor={
                  preferences.showNavButtons
                    ? theme.accent
                    : theme.textSecondary
                }
              />
            </View>

            <View
              style={[styles.divider, { backgroundColor: theme.border }]}
            />

            <View style={styles.switchRow}>
              <View style={styles.switchLabelWrap}>
                <Text
                  style={[styles.switchTitle, { color: theme.textPrimary }]}
                >
                  Lap End Lock
                </Text>
                <Text
                  style={[styles.switchDesc, { color: theme.textSecondary }]}
                >
                  Pause at lap completion to pick next Dhikr, continue, or reset
                </Text>
              </View>
              <Switch
                value={preferences.lapEndLock}
                onValueChange={(value) =>
                  onUpdatePreferences({ lapEndLock: value })
                }
                trackColor={{ false: theme.border, true: theme.accentMuted }}
                thumbColor={
                  preferences.lapEndLock ? theme.accent : theme.textSecondary
                }
              />
            </View>

            <View
              style={[styles.divider, { backgroundColor: theme.border }]}
            />

            <Text style={[styles.subLabel, { color: theme.textSecondary }]}>
              Drawn Reset Gesture Over Dial
            </Text>
            <View style={styles.chipRow}>
              {RESET_GESTURE_OPTIONS.map((opt) => {
                const selected = preferences.resetGestureMode === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() =>
                      onUpdatePreferences({ resetGestureMode: opt.id })
                    }
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected
                          ? theme.accent
                          : theme.surfaceElevated,
                        borderColor: selected ? theme.accent : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color: selected
                            ? theme.accentContrast
                            : theme.textPrimary,
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 5. Independent Sound & Vibration Studio */}
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            SOUND & VIBRATION STUDIO
          </Text>
          <SoundVibrationStudio
            audioHaptics={preferences.audioHaptics}
            theme={theme}
            onChange={handleAudioChange}
          />

          {/* 6. Backup & Sync Hub */}
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            BACKUP & SYNC HUB
          </Text>
          <BackupSyncHub theme={theme} />

          {/* 7. Plans & Hardware Unlock Poster */}
          <Pressable
            onPress={() => {
              onClose();
              onOpenSubscription();
            }}
            style={[
              styles.tutorialBtn,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.accent },
            ]}
          >
            <Text style={[styles.tutorialText, { color: theme.accent }]}>
              ★ Ad-Free & Hardware Plans
            </Text>
          </Pressable>

          {/* 8. Re-open Interactive Tutorial */}
          <Pressable
            onPress={() => {
              onClose();
              onOpenTutorial();
            }}
            style={[
              styles.tutorialBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.tutorialText, { color: theme.textPrimary }]}>
              ? Replay Interactive Tutorial
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  closeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  closeBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 42,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: 8,
  },
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  themeCard: {
    width: '48%',
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 6,
  },
  swatchDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  themeName: {
    fontSize: 13,
    fontWeight: '700',
  },
  themeSub: {
    fontSize: 11,
  },
  grid2Col: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  optionCard: {
    width: '48%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  optionTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  optionDesc: {
    fontSize: 11,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchLabelWrap: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  switchDesc: {
    fontSize: 12,
  },
  divider: {
    height: 1,
  },
  subLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  tutorialBtn: {
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  tutorialText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
