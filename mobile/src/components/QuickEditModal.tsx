import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppTheme } from '../theme/themes';
import { DhikrCounter } from '../types/models';

export interface QuickEditModalProps {
  visible: boolean;
  counter: DhikrCounter | null;
  theme: AppTheme;
  onClose: () => void;
  onSave: (patch: {
    title: string;
    arabicText: string;
    lapLimit: number;
    isDailyRoutine: boolean;
  }) => void;
}

const PRESET_LIMITS = [33, 99, 100];

export function QuickEditModal({
  visible,
  counter,
  theme,
  onClose,
  onSave,
}: QuickEditModalProps): React.JSX.Element {
  const [title, setTitle] = useState('');
  const [arabicText, setArabicText] = useState('');
  const [lapLimitText, setLapLimitText] = useState('33');
  const [isDailyRoutine, setIsDailyRoutine] = useState(false);

  useEffect(() => {
    if (counter && visible) {
      setTitle(counter.title);
      setArabicText(counter.arabicText);
      setLapLimitText(String(counter.lapLimit));
      setIsDailyRoutine(counter.isDailyRoutine);
    }
  }, [counter, visible]);

  const handleSave = () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      return;
    }
    const parsedLimit = Math.max(1, parseInt(lapLimitText, 10) || 33);
    onSave({
      title: trimmedTitle,
      arabicText: arabicText.trim(),
      lapLimit: parsedLimit,
      isDailyRoutine,
    });
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.heading, { color: theme.textPrimary }]}>
            Quick Edit Dhikr
          </Text>

          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Title
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Dhikr name"
            placeholderTextColor={theme.textSecondary}
            style={[
              styles.input,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                color: theme.textPrimary,
              },
            ]}
          />

          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Arabic Text (Optional)
          </Text>
          <TextInput
            value={arabicText}
            onChangeText={setArabicText}
            placeholder="سُبْحَانَ اللَّهِ"
            placeholderTextColor={theme.textSecondary}
            style={[
              styles.input,
              styles.arabicInput,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                color: theme.textPrimary,
              },
            ]}
          />

          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Target Per Round
          </Text>
          <View style={styles.limitRow}>
            <TextInput
              value={lapLimitText}
              onChangeText={setLapLimitText}
              keyboardType="number-pad"
              style={[
                styles.limitInput,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                },
              ]}
            />
            {PRESET_LIMITS.map((preset) => {
              const active = parseInt(lapLimitText, 10) === preset;
              return (
                <Pressable
                  key={preset}
                  onPress={() => setLapLimitText(String(preset))}
                  style={[
                    styles.presetBtn,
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
                      styles.presetText,
                      {
                        color: active
                          ? theme.accentContrast
                          : theme.textPrimary,
                      },
                    ]}
                  >
                    {preset}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.toggleRow}>
            <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>
              Include in Daily Routine
            </Text>
            <Switch
              value={isDailyRoutine}
              onValueChange={setIsDailyRoutine}
              trackColor={{ false: theme.border, true: theme.accentMuted }}
              thumbColor={
                isDailyRoutine ? theme.accent : theme.textSecondary
              }
            />
          </View>

          <View style={styles.actionsRow}>
            <Pressable
              onPress={onClose}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text style={[styles.actionText, { color: theme.textSecondary }]}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: theme.accent,
                  borderColor: theme.accent,
                },
              ]}
            >
              <Text
                style={[styles.actionText, { color: theme.accentContrast }]}
              >
                Save Changes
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
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '92%',
    maxWidth: 440,
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  arabicInput: {
    textAlign: 'right',
    fontSize: 17,
  },
  limitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  limitInput: {
    width: 78,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  presetBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  presetText: {
    fontSize: 13,
    fontWeight: '700',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  toggleLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  actionText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
