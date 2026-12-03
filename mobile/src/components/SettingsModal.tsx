import React, { useState } from 'react';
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
import { useTasbihStore } from '../store/useTasbihStore';
import { AppTheme, THEME_LIST, THEMES } from '../theme/themes';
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

type SettingsSectionKey =
  | 'theme'
  | 'dial'
  | 'terminology'
  | 'gestures'
  | 'audio'
  | 'backup';

const ALL_SECTIONS: SettingsSectionKey[] = [
  'theme',
  'dial',
  'terminology',
  'gestures',
  'audio',
  'backup',
];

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

function createClosedState(): Record<SettingsSectionKey, boolean> {
  return {
    theme: false,
    dial: false,
    terminology: false,
    gestures: false,
    audio: false,
    backup: false,
  };
}

export function SettingsModal({
  visible,
  preferences,
  theme,
  onClose,
  onUpdatePreferences,
  onOpenTutorial,
  onOpenSubscription,
}: SettingsModalProps): React.JSX.Element {
  const authUser = useTasbihStore((s) => s.authUser);

  // Every Settings section starts COLLAPSED by default
  const [expanded, setExpanded] =
    useState<Record<SettingsSectionKey, boolean>>(createClosedState);

  const allExpanded = ALL_SECTIONS.every((key) => expanded[key]);

  const toggleSection = (key: SettingsSectionKey) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleExpandAll = () => {
    const nextValue = !allExpanded;
    setExpanded({
      theme: nextValue,
      dial: nextValue,
      terminology: nextValue,
      gestures: nextValue,
      audio: nextValue,
      backup: nextValue,
    });
  };

  const handleAudioChange = (patch: Partial<AudioHapticsPreferences>) => {
    onUpdatePreferences({
      audioHaptics: {
        ...preferences.audioHaptics,
        ...patch,
      },
    });
  };

  // Compact badges showing the current selection on each collapsed header
  const currentThemeBadge =
    THEMES[preferences.theme]?.name ?? 'Monochrome';
  const currentDialBadge =
    DIAL_OPTIONS.find((d) => d.id === preferences.dialStyle)?.label ??
    'Sculpted Arch Pad';
  const currentTerminologyBadge =
    TERMINOLOGY_OPTIONS.find((t) => t.id === preferences.terminology)?.label ??
    'Beads & Rounds';
  const currentGesturesBadge =
    preferences.resetGestureMode === 'off'
      ? 'Reset Off'
      : `Reset: ${preferences.resetGestureMode.toUpperCase()}`;
  const currentAudioBadge = `${preferences.audioHaptics.tapSoundOn ? 'Tap On' : 'Tap Muted'} • ${preferences.audioHaptics.lapChimeOn ? 'Chime On' : 'Chime Off'}`;
  const currentBackupBadge = authUser ? 'Cloud Ready' : 'Local / Drive';

  const renderAccordionHeader = (
    key: SettingsSectionKey,
    title: string,
    badge: string
  ) => {
    const isOpen = expanded[key];
    return (
      <Pressable
        onPress={() => toggleSection(key)}
        style={styles.accordionHeader}
      >
        <View style={styles.accordionTitleWrap}>
          <Text style={[styles.accordionTitle, { color: theme.textPrimary }]}>
            {isOpen ? '▾' : '▸'} {title}
          </Text>
        </View>
        <View
          style={[
            styles.selectionBadge,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
            },
          ]}
        >
          <Text
            style={[styles.selectionBadgeText, { color: theme.accent }]}
            numberOfLines={1}
          >
            {badge}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent={false}
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[styles.safe, { backgroundColor: theme.background }]}
      >
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
            ⚙ Settings
          </Text>
          <View style={styles.headerActions}>
            <Pressable
              onPress={toggleExpandAll}
              style={[
                styles.headerBtn,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text style={[styles.headerBtnText, { color: theme.accent }]}>
                {allExpanded ? 'Collapse All' : 'Expand All'}
              </Text>
            </Pressable>

            <Pressable
              onPress={onClose}
              style={[
                styles.headerBtn,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                style={[styles.headerBtnText, { color: theme.textPrimary }]}
              >
                Done
              </Text>
            </Pressable>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Color Theme Accordion */}
          <View
            style={[
              styles.accordionCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {renderAccordionHeader('theme', 'Color Theme', currentThemeBadge)}
            {expanded.theme && (
              <View
                style={[
                  styles.accordionBody,
                  { borderTopColor: theme.border },
                ]}
              >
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
                          style={[
                            styles.themeSub,
                            { color: item.textSecondary },
                          ]}
                          numberOfLines={2}
                        >
                          {item.subtitle}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </View>

          {/* 2. Counter Dial Style Accordion */}
          <View
            style={[
              styles.accordionCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {renderAccordionHeader(
              'dial',
              'Counter Dial Style',
              currentDialBadge
            )}
            {expanded.dial && (
              <View
                style={[
                  styles.accordionBody,
                  { borderTopColor: theme.border },
                ]}
              >
                <View style={styles.grid2Col}>
                  {DIAL_OPTIONS.map((dial) => {
                    const selected = preferences.dialStyle === dial.id;
                    return (
                      <Pressable
                        key={dial.id}
                        onPress={() =>
                          onUpdatePreferences({ dialStyle: dial.id })
                        }
                        style={[
                          styles.optionCard,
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
              </View>
            )}
          </View>

          {/* 3. Counter Terminology Accordion */}
          <View
            style={[
              styles.accordionCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {renderAccordionHeader(
              'terminology',
              'Counter Terminology',
              currentTerminologyBadge
            )}
            {expanded.terminology && (
              <View
                style={[
                  styles.accordionBody,
                  { borderTopColor: theme.border },
                ]}
              >
                <View style={styles.chipRow}>
                  {TERMINOLOGY_OPTIONS.map((opt) => {
                    const selected = preferences.terminology === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() =>
                          onUpdatePreferences({ terminology: opt.id })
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
            )}
          </View>

          {/* 4. Controls & Gestures Accordion */}
          <View
            style={[
              styles.accordionCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {renderAccordionHeader(
              'gestures',
              'Controls & Gestures',
              currentGesturesBadge
            )}
            {expanded.gestures && (
              <View
                style={[
                  styles.accordionBody,
                  { borderTopColor: theme.border },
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
                      style={[
                        styles.switchDesc,
                        { color: theme.textSecondary },
                      ]}
                    >
                      Step forward or back through your active Dhikr queue
                    </Text>
                  </View>
                  <Switch
                    value={preferences.showNavButtons}
                    onValueChange={(value) =>
                      onUpdatePreferences({ showNavButtons: value })
                    }
                    trackColor={{
                      false: theme.border,
                      true: theme.accentMuted,
                    }}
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
                      style={[
                        styles.switchDesc,
                        { color: theme.textSecondary },
                      ]}
                    >
                      Pause at lap completion to pick next Dhikr, continue, or
                      reset
                    </Text>
                  </View>
                  <Switch
                    value={preferences.lapEndLock}
                    onValueChange={(value) =>
                      onUpdatePreferences({ lapEndLock: value })
                    }
                    trackColor={{
                      false: theme.border,
                      true: theme.accentMuted,
                    }}
                    thumbColor={
                      preferences.lapEndLock
                        ? theme.accent
                        : theme.textSecondary
                    }
                  />
                </View>

                <View
                  style={[styles.divider, { backgroundColor: theme.border }]}
                />

                <Text
                  style={[styles.subLabel, { color: theme.textSecondary }]}
                >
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
            )}
          </View>

          {/* 5. Sound & Vibration Studio Accordion */}
          <View
            style={[
              styles.accordionCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {renderAccordionHeader(
              'audio',
              'Sound & Vibration Studio',
              currentAudioBadge
            )}
            {expanded.audio && (
              <View
                style={[
                  styles.accordionBody,
                  { borderTopColor: theme.border },
                ]}
              >
                <SoundVibrationStudio
                  audioHaptics={preferences.audioHaptics}
                  theme={theme}
                  onChange={handleAudioChange}
                />
              </View>
            )}
          </View>

          {/* 6. Backup & Sync Hub Accordion */}
          <View
            style={[
              styles.accordionCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {renderAccordionHeader(
              'backup',
              'Backup & Sync Hub',
              currentBackupBadge
            )}
            {expanded.backup && (
              <View
                style={[
                  styles.accordionBody,
                  { borderTopColor: theme.border },
                ]}
              >
                <BackupSyncHub theme={theme} />
              </View>
            )}
          </View>

          {/* Plans & Tutorial Shortcuts */}
          <Pressable
            onPress={() => {
              onClose();
              onOpenSubscription();
            }}
            style={[
              styles.footerActionBtn,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.accent,
              },
            ]}
          >
            <Text style={[styles.footerActionText, { color: theme.accent }]}>
              ★ Ad-Free & Hardware Plans
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              onClose();
              onOpenTutorial();
            }}
            style={[
              styles.footerActionBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text
              style={[styles.footerActionText, { color: theme.textPrimary }]}
            >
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
    width: '100%',
    height: '100%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  headerBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    gap: 10,
    paddingBottom: 44,
  },
  accordionCard: {
    borderRadius: 15,
    borderWidth: 1,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 10,
  },
  accordionTitleWrap: {
    flexShrink: 1,
  },
  accordionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  selectionBadge: {
    maxWidth: '48%',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  selectionBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  accordionBody: {
    borderTopWidth: 1,
    padding: 13,
    gap: 12,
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
  footerActionBtn: {
    marginTop: 4,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  footerActionText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
