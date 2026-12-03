import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AddCounterInput } from '../store/useTasbihStore';
import { AppTheme } from '../theme/themes';

export interface AddCustomDhikrModalProps {
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
  onAdd: (input: AddCounterInput) => void;
}

const PRESET_LIMITS = [33, 99, 100];

export function AddCustomDhikrModal({
  visible,
  theme,
  onClose,
  onAdd,
}: AddCustomDhikrModalProps): React.JSX.Element {
  const [title, setTitle] = useState('');
  const [arabicText, setArabicText] = useState('');
  const [lapLimitText, setLapLimitText] = useState('33');
  const [isActive, setIsActive] = useState(true);
  const [isDailyRoutine, setIsDailyRoutine] = useState(false);

  const resetForm = () => {
    setTitle('');
    setArabicText('');
    setLapLimitText('33');
    setIsActive(true);
    setIsDailyRoutine(false);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = () => {
    const trimmed = title.trim();
    if (!trimmed) {
      return;
    }
    const lapLimit = Math.max(1, parseInt(lapLimitText, 10) || 33);
    onAdd({
      title: trimmed,
      arabicText: arabicText.trim(),
      lapLimit,
      isActive,
      isDailyRoutine,
    });
    resetForm();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.heading, { color: theme.textPrimary }]}>
            + Add Custom Dhikr
          </Text>

          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Dhikr Name
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Hasbunallahu wa ni'mal wakeel"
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
            placeholder="حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ"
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
              const selected = parseInt(lapLimitText, 10) === preset;
              return (
                <Pressable
                  key={preset}
                  onPress={() => setLapLimitText(String(preset))}
                  style={[
                    styles.presetBtn,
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
                      styles.presetText,
                      {
                        color: selected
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
            <View style={styles.toggleTextWrap}>
              <Text style={[styles.toggleTitle, { color: theme.textPrimary }]}>
                Active in Queue
              </Text>
              <Text style={[styles.toggleSub, { color: theme.textSecondary }]}>
                Include in Next/Previous rotation & Smart Ring
              </Text>
            </View>
            <Switch
              value={isActive}
              onValueChange={setIsActive}
              trackColor={{ false: theme.border, true: theme.accentMuted }}
              thumbColor={isActive ? theme.accent : theme.textSecondary}
            />
          </View>

          <View style={styles.toggleRow}>
            <View style={styles.toggleTextWrap}>
              <Text style={[styles.toggleTitle, { color: theme.textPrimary }]}>
                Daily Routine
              </Text>
              <Text style={[styles.toggleSub, { color: theme.textSecondary }]}>
                Include in Auto-Chain Routine playback
              </Text>
            </View>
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
              onPress={handleClose}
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
              onPress={handleSubmit}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: theme.accent,
                  borderColor: theme.accent,
                  opacity: title.trim().length > 0 ? 1 : 0.45,
                },
              ]}
            >
              <Text
                style={[styles.actionText, { color: theme.accentContrast }]}
              >
                Add Dhikr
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
    backgroundColor: 'rgba(0,0,0,0.74)',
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
    gap: 10,
    marginTop: 2,
  },
  toggleTextWrap: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  toggleSub: {
    fontSize: 11,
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
