import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { bytesToBase64 } from '../services/ringBleSync';
import {
  resolveCurrentCounter,
  selectActiveQueue,
} from '../store/queueSelector';
import { useTasbihStore } from '../store/useTasbihStore';
import { AppTheme } from '../theme/themes';
import { BioSensorType, BioSignatureTemplate } from '../types/models';

export interface BioSensorScreenProps {
  theme: AppTheme;
}

/**
 * Generates a normalized 128-byte DTW signature vector template for a trained Dhikr sample.
 */
function buildSample128ByteDtwBase64(seedOffset: number): string {
  const bytes = new Uint8Array(128);
  for (let i = 0; i < 128; i += 1) {
    const envelope = Math.sin((i / 127) * Math.PI);
    const wave = 0.5 + 0.5 * Math.sin(((i + seedOffset) / 14) * Math.PI);
    bytes[i] = Math.min(255, Math.max(0, Math.round(envelope * wave * 220)));
  }
  return bytesToBase64(bytes);
}

export function BioSensorScreen({
  theme,
}: BioSensorScreenProps): React.JSX.Element {
  const counters = useTasbihStore((s) => s.counters);
  const dailyLogs = useTasbihStore((s) => s.dailyLogs);
  const preferences = useTasbihStore((s) => s.preferences);
  const currentCounterId = useTasbihStore((s) => s.currentCounterId);
  const bioConnected = useTasbihStore((s) => s.bioConnected);
  const bioSignatures = useTasbihStore((s) => s.bioSignatures);
  const setHardwareConnection = useTasbihStore((s) => s.setHardwareConnection);

  const [sensorType, setSensorType] = useState<BioSensorType>('piezo');
  const [samplesCaptured, setSamplesCaptured] = useState(0);
  const [trainingStatus, setTrainingStatus] = useState<string | null>(null);

  // All raw sensor drawers & wiring diagrams stay COLLAPSED by default
  const [rawDrawerOpen, setRawDrawerOpen] = useState(false);
  const [wiringDrawerOpen, setWiringDrawerOpen] = useState(false);

  const activeQueue = useMemo(
    () => selectActiveQueue(counters, preferences.listSortMode, dailyLogs),
    [counters, preferences.listSortMode, dailyLogs]
  );

  const currentCounter = useMemo(
    () => resolveCurrentCounter(activeQueue, currentCounterId),
    [activeQueue, currentCounterId]
  );

  const existingSignature = useMemo(
    () =>
      bioSignatures.find(
        (sig) =>
          sig.dhikrClientId === currentCounter?.clientId &&
          sig.sensorType === sensorType
      ) ?? null,
    [bioSignatures, currentCounter?.clientId, sensorType]
  );

  const handleCaptureSample = () => {
    if (!currentCounter) return;
    const nextSamples = samplesCaptured + 1;
    if (nextSamples < 3) {
      setSamplesCaptured(nextSamples);
      setTrainingStatus(
        `Sample ${nextSamples} of 3 captured for ${currentCounter.title}.`
      );
      return;
    }

    const template: BioSignatureTemplate = {
      dhikrClientId: currentCounter.clientId,
      sensorType,
      dtwVectorBase64: buildSample128ByteDtwBase64(
        currentCounter.title.length * 7
      ),
      sampleCount: 3,
      trainedAt: new Date().toISOString(),
    };

    const state = useTasbihStore.getState();
    const filtered = state.bioSignatures.filter(
      (s) =>
        !(
          s.dhikrClientId === template.dhikrClientId &&
          s.sensorType === template.sensorType
        )
    );
    const sigKey = `${template.dhikrClientId}:${template.sensorType}`;
    const dirtyKeys = state.pendingSync.dirtyBioSignatureKeys.includes(sigKey)
      ? state.pendingSync.dirtyBioSignatureKeys
      : [...state.pendingSync.dirtyBioSignatureKeys, sigKey];

    useTasbihStore.setState({
      bioSignatures: [...filtered, template],
      pendingSync: {
        ...state.pendingSync,
        dirtyBioSignatureKeys: dirtyKeys,
      },
    });

    setSamplesCaptured(0);
    setTrainingStatus(
      `Saved 3-sample 128-byte signature for ${currentCounter.title}.`
    );
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <Text
          style={[
            styles.screenTitle,
            { color: theme.textPrimary, opacity: theme.stealthDimOpacity },
          ]}
        >
          ⚡ Bio-Sensor
        </Text>
        <Text style={[styles.statusBadge, { color: theme.accent }]}>
          {bioConnected ? '● Connected' : '○ Disconnected'}
        </Text>
      </View>

      {/* Sensor Front-End Mode Card */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
          Neck Bio-Sensor Front-End
        </Text>
        <Text style={[styles.cardDesc, { color: theme.textSecondary }]}>
          Detects silent or whispered Dhikr throat vibrations at 1000 Hz and
          counts hands-free via Bluetooth.
        </Text>

        <View style={styles.modeRow}>
          <Pressable
            onPress={() => setSensorType('piezo')}
            style={[
              styles.modeBtn,
              {
                backgroundColor:
                  sensorType === 'piezo'
                    ? theme.accent
                    : theme.surfaceElevated,
                borderColor:
                  sensorType === 'piezo' ? theme.accent : theme.border,
              },
            ]}
          >
            <Text
              style={[
                styles.modeBtnTitle,
                {
                  color:
                    sensorType === 'piezo'
                      ? theme.accentContrast
                      : theme.textPrimary,
                },
              ]}
            >
              Dry Piezo Sticker
            </Text>
            <Text
              style={[
                styles.modeBtnSub,
                {
                  color:
                    sensorType === 'piezo'
                      ? theme.accentContrast
                      : theme.textSecondary,
                },
              ]}
            >
              Bandpass 50–1200 Hz
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setSensorType('emg')}
            style={[
              styles.modeBtn,
              {
                backgroundColor:
                  sensorType === 'emg' ? theme.accent : theme.surfaceElevated,
                borderColor:
                  sensorType === 'emg' ? theme.accent : theme.border,
              },
            ]}
          >
            <Text
              style={[
                styles.modeBtnTitle,
                {
                  color:
                    sensorType === 'emg'
                      ? theme.accentContrast
                      : theme.textPrimary,
                },
              ]}
            >
              Surface EMG
            </Text>
            <Text
              style={[
                styles.modeBtnSub,
                {
                  color:
                    sensorType === 'emg'
                      ? theme.accentContrast
                      : theme.textSecondary,
                },
              ]}
            >
              MyoWare • 20–450 Hz
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => setHardwareConnection('bio', !bioConnected)}
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
            },
          ]}
        >
          <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
            {bioConnected ? 'Disconnect Bio-Sensor' : 'Pair Bio-Sensor'}
          </Text>
        </Pressable>
      </View>

      {/* 3-Sample On-Chip Signature Training */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
          3-Sample Dhikr Calibration
        </Text>
        <Text style={[styles.cardDesc, { color: theme.textSecondary }]}>
          Active Dhikr: {currentCounter?.title ?? 'SubhanAllah'} •{' '}
          {existingSignature
            ? `Trained (${existingSignature.sampleCount} samples, 128B)`
            : 'Not calibrated yet'}
        </Text>

        {trainingStatus && (
          <Text style={[styles.statusLine, { color: theme.accent }]}>
            {trainingStatus}
          </Text>
        )}

        <Pressable
          onPress={handleCaptureSample}
          style={[
            styles.primaryBtn,
            { backgroundColor: theme.accent, borderColor: theme.accent },
          ]}
        >
          <Text
            style={[styles.primaryBtnText, { color: theme.accentContrast }]}
          >
            Record Sample {samplesCaptured + 1} / 3
          </Text>
        </Pressable>
      </View>

      {/* Accordion 1 (Collapsed by default): Raw Sensor & Signature Data Drawer */}
      <View
        style={[
          styles.accordionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Pressable
          onPress={() => setRawDrawerOpen((prev) => !prev)}
          style={styles.accordionHeader}
        >
          <Text style={[styles.accordionTitle, { color: theme.textPrimary }]}>
            {rawDrawerOpen ? '▾' : '▸'} Raw Sensor & Signature Data Drawer
          </Text>
        </Pressable>

        {rawDrawerOpen && (
          <View
            style={[styles.accordionBody, { borderTopColor: theme.border }]}
          >
            <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
              Stored templates: {bioSignatures.length} • Signature size: 128
              bytes per Dhikr
            </Text>
            <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
              Sampling rate: 1000 Hz on GPIO 2 • Matcher: On-Chip DTW
            </Text>
            {existingSignature ? (
              <Text
                style={[styles.metaLine, { color: theme.textPrimary }]}
                numberOfLines={2}
              >
                Vector preview: {existingSignature.dtwVectorBase64.slice(0, 48)}
                ...
              </Text>
            ) : null}
          </View>
        )}
      </View>

      {/* Accordion 2 (Collapsed by default): Wiring & Front-End Hardware Guide */}
      <View
        style={[
          styles.accordionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Pressable
          onPress={() => setWiringDrawerOpen((prev) => !prev)}
          style={styles.accordionHeader}
        >
          <Text style={[styles.accordionTitle, { color: theme.textPrimary }]}>
            {wiringDrawerOpen ? '▾' : '▸'} Bio-Sensor Wiring & Hardware Guide
          </Text>
        </Pressable>

        {wiringDrawerOpen && (
          <View
            style={[styles.accordionBody, { borderTopColor: theme.border }]}
          >
            <Text style={[styles.metaLine, { color: theme.textPrimary }]}>
              • Board: Seeed Studio XIAO ESP32S3
            </Text>
            <Text style={[styles.metaLine, { color: theme.textPrimary }]}>
              • ADC Input: GPIO 2 (1000 Hz sampling)
            </Text>
            <Text style={[styles.metaLine, { color: theme.textPrimary }]}>
              • Piezo Front-End: 1MΩ bias resistor + 3.3V Zener protection clamp
            </Text>
            <Text style={[styles.metaLine, { color: theme.textPrimary }]}>
              • Surface EMG: MyoWare 2.0 envelope/raw output to GPIO 2
            </Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    gap: 12,
    paddingBottom: 60,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  statusBadge: {
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 15,
    gap: 10,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  cardDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeBtn: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    gap: 3,
  },
  modeBtnTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  modeBtnSub: {
    fontSize: 11,
  },
  statusLine: {
    fontSize: 12,
    fontWeight: '600',
  },
  primaryBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  accordionCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  accordionHeader: {
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  accordionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  accordionBody: {
    borderTopWidth: 1,
    padding: 14,
    gap: 8,
  },
  metaLine: {
    fontSize: 12,
    lineHeight: 18,
  },
});
