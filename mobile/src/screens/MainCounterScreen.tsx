import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CounterGestureCanvas } from '../components/CounterGestureCanvas';
import { DialRenderer } from '../components/dials/DialRenderer';
import { LapEndLockModal } from '../components/LapEndLockModal';
import { OnboardingTutorialModal } from '../components/OnboardingTutorialModal';
import { QuickEditModal } from '../components/QuickEditModal';
import { SettingsModal } from '../components/SettingsModal';
import { SubscriptionPosterModal } from '../components/SubscriptionPosterModal';
import { TERMINOLOGY_LABELS } from '../constants/defaultPreferences';
import {
  triggerBeadTapFeedback,
  triggerLapCompletionFeedback,
} from '../services/audioHapticsService';
import { subscribeToHidKeyEvents } from '../services/hidKeyListener';
import { ringBleSync } from '../services/ringBleSync';
import {
  getCounterProgressMetrics,
  resolveCurrentCounter,
  selectActiveQueue,
} from '../store/queueSelector';
import { useTasbihStore } from '../store/useTasbihStore';
import { getTheme } from '../theme/themes';
import { BioSensorScreen } from './BioSensorScreen';
import { CounterListScreen } from './CounterListScreen';
import { SmartRingScreen } from './SmartRingScreen';
import { StatisticsScreen } from './StatisticsScreen';

export type ActiveTab =
  | 'counter'
  | 'list'
  | 'stats'
  | 'ring'
  | 'bio';

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function MainCounterScreen(): React.JSX.Element {
  const counters = useTasbihStore((s) => s.counters);
  const dailyLogs = useTasbihStore((s) => s.dailyLogs);
  const preferences = useTasbihStore((s) => s.preferences);
  const subscription = useTasbihStore((s) => s.subscription);
  const currentCounterId = useTasbihStore((s) => s.currentCounterId);
  const queueVersion = useTasbihStore((s) => s.queueVersion);
  const groupModeEnabled = useTasbihStore((s) => s.groupModeEnabled);
  const groupSize = useTasbihStore((s) => s.groupSize);
  const proDemoEnabled = useTasbihStore((s) => s.proDemoEnabled);
  const ringConnected = useTasbihStore((s) => s.ringConnected);
  const bioConnected = useTasbihStore((s) => s.bioConnected);
  const ringSyncPending = useTasbihStore((s) => s.ringSyncPending);
  const lastResetSnapshot = useTasbihStore((s) => s.lastResetSnapshot);

  const incrementCounter = useTasbihStore((s) => s.incrementCounter);
  const nextCounter = useTasbihStore((s) => s.nextCounter);
  const prevCounter = useTasbihStore((s) => s.prevCounter);
  const resetCounter = useTasbihStore((s) => s.resetCounter);
  const undoLastReset = useTasbihStore((s) => s.undoLastReset);
  const clearResetUndo = useTasbihStore((s) => s.clearResetUndo);
  const updateCounter = useTasbihStore((s) => s.updateCounter);
  const updatePreferences = useTasbihStore((s) => s.updatePreferences);
  const setGroupMode = useTasbihStore((s) => s.setGroupMode);
  const setGroupSize = useTasbihStore((s) => s.setGroupSize);
  const setHardwareConnection = useTasbihStore((s) => s.setHardwareConnection);

  const theme = getTheme(preferences.theme);
  const labels = TERMINOLOGY_LABELS[preferences.terminology];

  const [activeTab, setActiveTab] = useState<ActiveTab>('counter');
  const [menuExpanded, setMenuExpanded] = useState(false);
  const [quickEditVisible, setQuickEditVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [subscriptionVisible, setSubscriptionVisible] = useState(false);
  const [tutorialVisible, setTutorialVisible] = useState(
    !preferences.tutorialCompleted
  );
  const [lapLockVisible, setLapLockVisible] = useState(false);
  const [dialPressed, setDialPressed] = useState(false);

  // Session timer state
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Two-stage Android BackHandler exit toast
  const [exitToastVisible, setExitToastVisible] = useState(false);
  const lastBackPressRef = useRef<number>(0);

  // Hardware unlock status
  const ringUnlocked =
    proDemoEnabled ||
    subscription.hardwareUnlockPlan === 'ring_plus_126' ||
    subscription.hardwareUnlockPlan === 'biochip_plus_252';
  const bioUnlocked =
    proDemoEnabled || subscription.hardwareUnlockPlan === 'biochip_plus_252';

  const activeQueue = useMemo(
    () => selectActiveQueue(counters, preferences.listSortMode, dailyLogs),
    [counters, preferences.listSortMode, dailyLogs, queueVersion]
  );

  const currentCounter = useMemo(
    () => resolveCurrentCounter(activeQueue, currentCounterId),
    [activeQueue, currentCounterId]
  );

  const metrics = useMemo(
    () =>
      getCounterProgressMetrics(
        currentCounter?.currentCount ?? 0,
        currentCounter?.lapLimit ?? 33
      ),
    [currentCounter]
  );

  // Session timer tick
  useEffect(() => {
    if (!timerRunning) {
      return;
    }
    const interval = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning]);

  // Auto-dismiss Undo reset toast after 3.5 seconds
  useEffect(() => {
    if (!lastResetSnapshot) {
      return;
    }
    const remainingMs = Math.max(0, lastResetSnapshot.expiresAt - Date.now());
    const timer = setTimeout(() => {
      clearResetUndo();
    }, remainingMs);
    return () => clearTimeout(timer);
  }, [lastResetSnapshot, clearResetUndo]);

  // Show onboarding automatically on first install if not completed
  useEffect(() => {
    if (!preferences.tutorialCompleted) {
      setTutorialVisible(true);
    }
  }, [preferences.tutorialCompleted]);

  // Two-stage Android BackHandler:
  // 1) Any modal, expanded menu, or sub-screen returns to Main Counter first.
  // 2) Pressing Back twice within 2.5s on Main Counter exits the app.
  useEffect(() => {
    const subscriptionBack = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (tutorialVisible) {
          setTutorialVisible(false);
          if (!preferences.tutorialCompleted) {
            updatePreferences({ tutorialCompleted: true });
          }
          return true;
        }
        if (lapLockVisible) {
          setLapLockVisible(false);
          return true;
        }
        if (quickEditVisible) {
          setQuickEditVisible(false);
          return true;
        }
        if (settingsVisible) {
          setSettingsVisible(false);
          return true;
        }
        if (subscriptionVisible) {
          setSubscriptionVisible(false);
          return true;
        }
        if (menuExpanded) {
          setMenuExpanded(false);
          return true;
        }
        if (activeTab !== 'counter') {
          setActiveTab('counter');
          return true;
        }

        const now = Date.now();
        if (now - lastBackPressRef.current <= 2500) {
          BackHandler.exitApp();
          return true;
        }

        lastBackPressRef.current = now;
        setExitToastVisible(true);
        setTimeout(() => {
          setExitToastVisible(false);
        }, 2500);
        return true;
      }
    );

    return () => subscriptionBack.remove();
  }, [
    activeTab,
    lapLockVisible,
    menuExpanded,
    preferences.tutorialCompleted,
    quickEditVisible,
    settingsVisible,
    subscriptionVisible,
    tutorialVisible,
    updatePreferences,
  ]);

  const handleCountTap = useCallback(() => {
    if (lapLockVisible) {
      return;
    }

    const result = incrementCounter(1, 0);
    // Independent audio & vibration channels:
    // Tap feedback always runs per tap channel; Lap feedback runs independently on lap completion.
    triggerBeadTapFeedback(preferences.audioHaptics);
    if (result.lapCompleted) {
      triggerLapCompletionFeedback(preferences.audioHaptics);
    }
    if (result.lockedAtLapEnd) {
      setLapLockVisible(true);
    }
  }, [incrementCounter, lapLockVisible, preferences.audioHaptics]);

  const handleReset = useCallback(() => {
    resetCounter();
  }, [resetCounter]);

  // Global BLE HID Key Listener (Bio-Sensor / keyboard fallback)
  useEffect(() => {
    const unsubscribe = subscribeToHidKeyEvents((event) => {
      const targetDevice = event.deviceName.toLowerCase().includes('bio')
        ? 'bio'
        : 'ring';
      setHardwareConnection(targetDevice, true);

      if (event.action === 'increment') {
        handleCountTap();
      } else if (event.action === 'next_dhikr') {
        nextCounter();
      } else if (event.action === 'reset') {
        handleReset();
      }
    });
    return unsubscribe;
  }, [handleCountTap, handleReset, nextCounter, setHardwareConnection]);

  // Sandboxed Pure Custom BLE GATT Live Button Listener for "Noor Ring" (SYNC_TX 0x20/0x21/0x22)
  useEffect(() => {
    const unsubscribe = ringBleSync.subscribeLiveButtonEvents((event) => {
      if (event.action === 'increment') {
        handleCountTap();
      } else if (event.action === 'next_dhikr') {
        nextCounter();
      } else if (event.action === 'reset') {
        handleReset();
      }
    });
    return unsubscribe;
  }, [handleCountTap, handleReset, nextCounter]);

  // Auto-push updated activeQueue to "Noor Ring" over BLE GATT whenever connected & pending
  useEffect(() => {
    if (ringConnected && ringSyncPending) {
      void ringBleSync.syncIfConnectedAndPending();
    }
  }, [ringConnected, ringSyncPending, queueVersion]);

  const handleToggleTapSound = useCallback(() => {
    updatePreferences({
      audioHaptics: {
        ...preferences.audioHaptics,
        tapSoundOn: !preferences.audioHaptics.tapSoundOn,
      },
    });
  }, [preferences.audioHaptics, updatePreferences]);

  const getHardwareBadgeText = (unlocked: boolean, connected: boolean) => {
    if (!unlocked) return '🔒 PRO';
    return connected ? '● Connected' : '○ Disconnected';
  };

  const navItems: Array<{
    id: ActiveTab;
    icon: string;
    label: string;
    badge?: string;
    iconColor: string;
  }> = [
    {
      id: 'counter',
      icon: '📿',
      label: 'Counter',
      iconColor: theme.iconColors.counter,
    },
    {
      id: 'list',
      icon: '📋',
      label: 'List',
      iconColor: theme.iconColors.list,
    },
    {
      id: 'stats',
      icon: '📈',
      label: 'Stats',
      iconColor: theme.iconColors.stats,
    },
    {
      id: 'ring',
      icon: '💍',
      label: 'Ring',
      badge: getHardwareBadgeText(ringUnlocked, ringConnected),
      iconColor: theme.iconColors.ring,
    },
    {
      id: 'bio',
      icon: '⚡',
      label: 'Bio',
      badge: getHardwareBadgeText(bioUnlocked, bioConnected),
      iconColor: theme.iconColors.bio,
    },
  ];

  const groupTotal = (currentCounter?.currentCount ?? 0) * groupSize;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <SafeAreaView
        style={[styles.safe, { backgroundColor: theme.background }]}
      >
      {/* STRICT UNCLUTTERED TOP BAR: ONLY 3 controls — Quick Edit (✎), Timer Pill, Menu (⋮) */}
      <View style={styles.topBar}>
        {!theme.isStealth ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quick Edit Dhikr"
            onPress={() => setQuickEditVisible(true)}
            style={[
              styles.topIconBtn,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.topIconText, { color: theme.textPrimary }]}>
              ✎
            </Text>
          </Pressable>
        ) : (
          <View style={styles.topIconSpacer} />
        )}

        {/* Session Timer Pill (▶ 00:00 ↻) */}
        <View
          style={[
            styles.timerPill,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={timerRunning ? 'Pause timer' : 'Start timer'}
            onPress={() => setTimerRunning((prev) => !prev)}
            style={styles.timerPart}
          >
            <Text
              style={[
                styles.timerText,
                {
                  color: theme.textPrimary,
                  opacity: theme.stealthDimOpacity,
                },
              ]}
            >
              {timerRunning ? '⏸' : '▶'} {formatTimer(elapsedSec)}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset timer"
            onPress={() => {
              setTimerRunning(false);
              setElapsedSec(0);
            }}
            style={styles.timerResetBtn}
          >
            <Text
              style={[
                styles.timerResetText,
                {
                  color: theme.textSecondary,
                  opacity: theme.stealthDimOpacity,
                },
              ]}
            >
              ↻
            </Text>
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle navigation menu"
          onPress={() => setMenuExpanded((prev) => !prev)}
          style={[
            styles.topIconBtn,
            {
              backgroundColor: menuExpanded
                ? theme.surfaceElevated
                : theme.surface,
              borderColor: menuExpanded ? theme.accent : theme.border,
            },
          ]}
        >
          <Text
            style={[
              styles.topIconText,
              {
                color: theme.textPrimary,
                opacity: theme.stealthDimOpacity,
              },
            ]}
          >
            ⋮
          </Text>
        </Pressable>
      </View>

      {/* Collapsible 5-Icon Navigation Bar + Settings & Tutorial (revealed only via ⋮) */}
      {menuExpanded && (
        <View
          style={[
            styles.menuDrawer,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
          ]}
        >
          <View style={styles.navGrid}>
            {navItems.map((item) => {
              const selected = activeTab === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    setMenuExpanded(false);
                    if (
                      (item.id === 'ring' && !ringUnlocked) ||
                      (item.id === 'bio' && !bioUnlocked)
                    ) {
                      setSubscriptionVisible(true);
                      return;
                    }
                    setActiveTab(item.id);
                  }}
                  style={[
                    styles.navTile,
                    {
                      backgroundColor: selected
                        ? theme.surfaceElevated
                        : 'transparent',
                      borderColor: selected ? theme.accent : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.navTileIcon,
                      {
                        color: theme.monochromeIcons
                          ? theme.textPrimary
                          : item.iconColor,
                        opacity: theme.stealthDimOpacity,
                      },
                    ]}
                  >
                    {item.icon}
                  </Text>
                  <Text
                    style={[
                      styles.navTileLabel,
                      {
                        color: theme.textPrimary,
                        opacity: theme.stealthDimOpacity,
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                  {item.badge ? (
                    <Text
                      style={[
                        styles.navTileBadge,
                        {
                          color: theme.accent,
                          opacity: theme.stealthDimOpacity,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {item.badge}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          <View
            style={[styles.menuFooterRow, { borderTopColor: theme.border }]}
          >
            <Pressable
              onPress={() => {
                setMenuExpanded(false);
                setSettingsVisible(true);
              }}
              style={[
                styles.menuFooterBtn,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.menuFooterBtnText,
                  {
                    color: theme.textPrimary,
                    opacity: theme.stealthDimOpacity,
                  },
                ]}
              >
                ⚙ Settings
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setMenuExpanded(false);
                setTutorialVisible(true);
              }}
              style={[
                styles.menuFooterBtn,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.menuFooterBtnText,
                  {
                    color: theme.textPrimary,
                    opacity: theme.stealthDimOpacity,
                  },
                ]}
              >
                ? Tutorial
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {activeTab === 'counter' ? (
        <View style={styles.counterBody}>
          {/* Mode Icon Row (Hidden automatically in Stealth AMOLED mode) */}
          {!theme.isStealth && (
            <View style={styles.modeRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Toggle bead tap sound"
                onPress={handleToggleTapSound}
                style={[
                  styles.modeChip,
                  {
                    backgroundColor: preferences.audioHaptics.tapSoundOn
                      ? theme.surfaceElevated
                      : theme.surface,
                    borderColor: preferences.audioHaptics.tapSoundOn
                      ? theme.accent
                      : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.modeChipText,
                    {
                      color: preferences.audioHaptics.tapSoundOn
                        ? theme.monochromeIcons
                          ? theme.textPrimary
                          : theme.iconColors.sound
                        : theme.textSecondary,
                    },
                  ]}
                >
                  {preferences.audioHaptics.tapSoundOn
                    ? '♪ Tap Sound'
                    : '♪ Muted'}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Toggle group counter mode"
                onPress={() => setGroupMode(!groupModeEnabled)}
                style={[
                  styles.modeChip,
                  {
                    backgroundColor: groupModeEnabled
                      ? theme.surfaceElevated
                      : theme.surface,
                    borderColor: groupModeEnabled ? theme.accent : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.modeChipText,
                    {
                      color: groupModeEnabled
                        ? theme.monochromeIcons
                          ? theme.textPrimary
                          : theme.iconColors.group
                        : theme.textSecondary,
                    },
                  ]}
                >
                  👥 {groupModeEnabled ? `Group ${groupSize}×` : 'Solo'}
                </Text>
              </Pressable>
            </View>
          )}

          {/* Group Counter Panel — Hidden in Solo mode (1x) */}
          {groupModeEnabled && (
            <View
              style={[
                styles.groupCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}
            >
              <View style={styles.groupStepper}>
                <Pressable
                  onPress={() => setGroupSize(groupSize - 1)}
                  style={[
                    styles.groupStepBtn,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.groupStepText,
                      {
                        color: theme.textPrimary,
                        opacity: theme.stealthDimOpacity,
                      },
                    ]}
                  >
                    −
                  </Text>
                </Pressable>
                <Text
                  style={[
                    styles.groupCountLabel,
                    {
                      color: theme.textPrimary,
                      opacity: theme.stealthDimOpacity,
                    },
                  ]}
                >
                  {groupSize} People
                </Text>
                <Pressable
                  onPress={() => setGroupSize(groupSize + 1)}
                  style={[
                    styles.groupStepBtn,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.groupStepText,
                      {
                        color: theme.textPrimary,
                        opacity: theme.stealthDimOpacity,
                      },
                    ]}
                  >
                    +
                  </Text>
                </Pressable>
              </View>

              <View style={styles.groupStatsRow}>
                <View style={styles.groupStatBox}>
                  <Text
                    style={[
                      styles.groupStatTitle,
                      {
                        color: theme.textSecondary,
                        opacity: theme.stealthDimOpacity,
                      },
                    ]}
                  >
                    Individual (+1)
                  </Text>
                  <Text
                    style={[
                      styles.groupStatValue,
                      {
                        color: theme.textPrimary,
                        opacity: theme.stealthDimOpacity,
                      },
                    ]}
                  >
                    {currentCounter?.currentCount ?? 0}
                  </Text>
                </View>

                <View
                  style={[
                    styles.groupDivider,
                    { backgroundColor: theme.border },
                  ]}
                />

                <View style={styles.groupStatBox}>
                  <Text
                    style={[
                      styles.groupStatTitle,
                      {
                        color: theme.textSecondary,
                        opacity: theme.stealthDimOpacity,
                      },
                    ]}
                  >
                    Group Total (+{groupSize})
                  </Text>
                  <Text
                    style={[
                      styles.groupStatValue,
                      {
                        color: theme.accent,
                        opacity: theme.stealthDimOpacity,
                      },
                    ]}
                  >
                    {groupTotal}
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* Active Dhikr Title & Optional Arabic Subtitle */}
          <View style={styles.dhikrHeader}>
            <Text
              style={[
                styles.dhikrTitle,
                {
                  color: theme.textPrimary,
                  opacity: theme.stealthDimOpacity,
                },
              ]}
              numberOfLines={2}
            >
              {currentCounter?.title ?? 'SubhanAllah'}
            </Text>
            {!theme.isStealth && Boolean(currentCounter?.arabicText) && (
              <Text
                style={[styles.dhikrArabic, { color: theme.textSecondary }]}
              >
                {currentCounter?.arabicText}
              </Text>
            )}
          </View>

          {/* Center Dial + Gestures + Prev/Next Buttons */}
          <View style={styles.dialStage}>
            {preferences.showNavButtons ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous Dhikr"
                onPress={() => useTasbihStore.getState().prevCounter()}
                style={[
                  styles.navArrowBtn,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.navArrowText,
                    {
                      color: theme.textPrimary,
                      opacity: theme.stealthDimOpacity,
                    },
                  ]}
                >
                  ‹
                </Text>
              </Pressable>
            ) : null}

            <CounterGestureCanvas
              theme={theme}
              resetGestureMode={preferences.resetGestureMode}
              disabled={lapLockVisible}
              onTap={handleCountTap}
              onSwipeNext={() => useTasbihStore.getState().nextCounter()}
              onSwipePrev={() => useTasbihStore.getState().prevCounter()}
              onResetGesture={() => handleReset()}
              onPressStateChange={setDialPressed}
            >
              <DialRenderer
                dialStyle={preferences.dialStyle}
                totalCount={metrics.totalCount}
                beadsInLap={metrics.beadsInLap}
                lapLimit={currentCounter?.lapLimit ?? 33}
                lapProgressPercent={metrics.lapProgressPercent}
                theme={theme}
                isPressed={dialPressed}
              />
            </CounterGestureCanvas>

            {preferences.showNavButtons ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next Dhikr"
                onPress={() => useTasbihStore.getState().nextCounter()}
                style={[
                  styles.navArrowBtn,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.navArrowText,
                    {
                      color: theme.textPrimary,
                      opacity: theme.stealthDimOpacity,
                    },
                  ]}
                >
                  ›
                </Text>
              </Pressable>
            ) : null}
          </View>

          {/* Footer: Lower-Left Rounds | Center Reset | Lower-Right Per-Lap Progress */}
          <View style={styles.footerRow}>
            <View style={styles.footerMetricLeft}>
              <Text
                style={[
                  styles.metricLabel,
                  {
                    color: theme.textSecondary,
                    opacity: theme.stealthDimOpacity,
                  },
                ]}
              >
                {labels.round}:{' '}
                <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>
                  {metrics.completedRounds}
                </Text>
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset current counter"
              onPress={handleReset}
              style={[
                styles.resetBtn,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.resetBtnText,
                  {
                    color: theme.textPrimary,
                    opacity: theme.stealthDimOpacity,
                  },
                ]}
              >
                ↻
              </Text>
            </Pressable>

            <View style={styles.footerMetricRight}>
              <Text
                style={[
                  styles.metricLabel,
                  {
                    color: theme.textSecondary,
                    opacity: theme.stealthDimOpacity,
                  },
                ]}
              >
                {labels.unit}:{' '}
                <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>
                  {metrics.beadsInLap} / {currentCounter?.lapLimit ?? 33}
                </Text>
              </Text>
            </View>
          </View>
        </View>
      ) : activeTab === 'list' ? (
        <CounterListScreen
          theme={theme}
          onSelectCounterAndGoHome={() => setActiveTab('counter')}
        />
      ) : activeTab === 'stats' ? (
        <StatisticsScreen theme={theme} />
      ) : activeTab === 'ring' ? (
        <SmartRingScreen theme={theme} />
      ) : (
        <BioSensorScreen theme={theme} />
      )}

      {/* 3.5-Second Reset Undo Toast */}
      {lastResetSnapshot && (
        <View
          style={[
            styles.toastBar,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
            },
          ]}
        >
          <Text style={[styles.toastText, { color: theme.textPrimary }]}>
            Counter reset to 0
          </Text>
          <Pressable
            onPress={() => undoLastReset()}
            style={[
              styles.undoBtn,
              { backgroundColor: theme.accent },
            ]}
          >
            <Text style={[styles.undoBtnText, { color: theme.accentContrast }]}>
              Undo
            </Text>
          </Pressable>
        </View>
      )}

      {/* Two-Stage Android Back Press Toast */}
      {exitToastVisible && !lastResetSnapshot && (
        <View
          style={[
            styles.toastBar,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
            },
          ]}
        >
          <Text style={[styles.toastText, { color: theme.textPrimary }]}>
            Press back again to exit
          </Text>
        </View>
      )}

      </SafeAreaView>

      {/* Root-Level Modals (rendered outside SafeAreaView and header rows for RN New Architecture) */}
      <QuickEditModal
        visible={quickEditVisible}
        counter={currentCounter}
        theme={theme}
        onClose={() => setQuickEditVisible(false)}
        onSave={(patch) => {
          if (currentCounter) {
            updateCounter(currentCounter.clientId, patch);
          }
        }}
      />

      <LapEndLockModal
        visible={lapLockVisible}
        counterTitle={currentCounter?.title ?? 'Dhikr'}
        lapLimit={currentCounter?.lapLimit ?? 33}
        completedRounds={metrics.completedRounds}
        theme={theme}
        onNextDhikr={() => {
          setLapLockVisible(false);
          useTasbihStore.getState().nextCounter();
        }}
        onContinueNextRound={() => {
          setLapLockVisible(false);
        }}
        onResetToZero={() => {
          setLapLockVisible(false);
          resetCounter();
        }}
      />

      <SettingsModal
        visible={settingsVisible}
        preferences={preferences}
        theme={theme}
        onClose={() => setSettingsVisible(false)}
        onUpdatePreferences={(patch) => updatePreferences(patch)}
        onOpenTutorial={() => setTutorialVisible(true)}
        onOpenSubscription={() => setSubscriptionVisible(true)}
      />

      <SubscriptionPosterModal
        visible={subscriptionVisible}
        theme={theme}
        onClose={() => setSubscriptionVisible(false)}
      />

      <OnboardingTutorialModal
        visible={tutorialVisible}
        theme={theme}
        onComplete={() => {
          setTutorialVisible(false);
          if (!preferences.tutorialCompleted) {
            updatePreferences({ tutorialCompleted: true });
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  safe: {
    flex: 1,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  topIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topIconSpacer: {
    width: 42,
    height: 42,
  },
  topIconText: {
    fontSize: 18,
    fontWeight: '600',
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 10,
  },
  timerPart: {
    paddingHorizontal: 2,
  },
  timerText: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  timerResetBtn: {
    paddingHorizontal: 4,
  },
  timerResetText: {
    fontSize: 15,
    fontWeight: '600',
  },
  menuDrawer: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 10,
    marginBottom: 10,
    gap: 10,
  },
  navGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  navTile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderRadius: 12,
    borderWidth: 1,
    gap: 3,
  },
  navTileIcon: {
    fontSize: 18,
  },
  navTileLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  navTileBadge: {
    fontSize: 8.5,
    fontWeight: '700',
  },
  menuFooterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  menuFooterBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  menuFooterBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  counterBody: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  modeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  modeChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  modeChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  groupCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  groupStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  groupStepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupStepText: {
    fontSize: 18,
    fontWeight: '700',
  },
  groupCountLabel: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  groupStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  groupStatBox: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  groupDivider: {
    width: 1,
    height: 28,
  },
  groupStatTitle: {
    fontSize: 11,
    fontWeight: '600',
  },
  groupStatValue: {
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dhikrHeader: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  dhikrTitle: {
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  dhikrArabic: {
    fontSize: 21,
    textAlign: 'center',
  },
  dialStage: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  navArrowBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navArrowText: {
    fontSize: 24,
    lineHeight: 26,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 6,
  },
  footerMetricLeft: {
    flex: 1,
    alignItems: 'flex-start',
  },
  footerMetricRight: {
    flex: 1,
    alignItems: 'flex-end',
  },
  metricLabel: {
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  resetBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 10,
  },
  resetBtnText: {
    fontSize: 19,
  },
  toastBar: {
    position: 'absolute',
    bottom: 24,
    left: 20,
    right: 20,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toastText: {
    fontSize: 14,
    fontWeight: '600',
  },
  undoBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  undoBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  subScreenPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 24,
  },
  subScreenTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  subScreenHint: {
    fontSize: 14,
    textAlign: 'center',
  },
  returnBtn: {
    marginTop: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  returnBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
