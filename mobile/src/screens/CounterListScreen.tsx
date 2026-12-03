import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import DraggableFlatList, {
  RenderItemParams,
} from 'react-native-draggable-flatlist';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddCustomDhikrModal } from '../components/AddCustomDhikrModal';
import { BackupSyncHub } from '../components/BackupSyncHub';
import {
  selectActiveQueue,
  selectLifetimeTotalsByCounter,
} from '../store/queueSelector';
import { useTasbihStore } from '../store/useTasbihStore';
import { AppTheme } from '../theme/themes';
import { DhikrCounter, ListSortMode } from '../types/models';
import {
  COUNTER_FILTER_OPTIONS,
  CounterFilterId,
  filterAndSortCounters,
  moveItemInList,
  SORT_MODE_OPTIONS,
} from '../utils/counterListFilter';

export interface CounterListScreenProps {
  theme: AppTheme;
  onSelectCounterAndGoHome: () => void;
}

export function CounterListScreen({
  theme,
  onSelectCounterAndGoHome,
}: CounterListScreenProps): React.JSX.Element {
  const counters = useTasbihStore((s) => s.counters);
  const dailyLogs = useTasbihStore((s) => s.dailyLogs);
  const preferences = useTasbihStore((s) => s.preferences);
  const currentCounterId = useTasbihStore((s) => s.currentCounterId);
  const queueVersion = useTasbihStore((s) => s.queueVersion);
  const ringSyncPending = useTasbihStore((s) => s.ringSyncPending);

  const selectCounter = useTasbihStore((s) => s.selectCounter);
  const setListSortMode = useTasbihStore((s) => s.setListSortMode);
  const reorderActiveCounters = useTasbihStore((s) => s.reorderActiveCounters);
  const toggleCounterActive = useTasbihStore((s) => s.toggleCounterActive);
  const startAutoChain = useTasbihStore((s) => s.startAutoChain);
  const resetAllCounters = useTasbihStore((s) => s.resetAllCounters);
  const addCounter = useTasbihStore((s) => s.addCounter);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterId, setFilterId] = useState<CounterFilterId>('all');
  const [sortDropdownOpen, setSortDropdownOpen] = useState(false);
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [backupModalVisible, setBackupModalVisible] = useState(false);
  const [noticeText, setNoticeText] = useState<string | null>(null);

  const lifetimeTotals = useMemo(
    () => selectLifetimeTotalsByCounter(dailyLogs),
    [dailyLogs]
  );

  const fullActiveQueue = useMemo(
    () => selectActiveQueue(counters, preferences.listSortMode, dailyLogs),
    [counters, preferences.listSortMode, dailyLogs, queueVersion]
  );

  const sections = useMemo(
    () =>
      filterAndSortCounters(
        counters,
        dailyLogs,
        preferences.listSortMode,
        filterId,
        searchQuery
      ),
    [counters, dailyLogs, preferences.listSortMode, filterId, searchQuery, queueVersion]
  );

  const currentSortLabel =
    SORT_MODE_OPTIONS.find((opt) => opt.id === preferences.listSortMode)
      ?.label ?? 'Custom Order (Drag & Drop)';

  const showTransientNotice = (msg: string) => {
    setNoticeText(msg);
    setTimeout(() => {
      setNoticeText((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  const handleToggleActive = (counter: DhikrCounter) => {
    const changed = toggleCounterActive(counter.clientId);
    if (!changed) {
      showTransientNotice('At least 1 counter must remain Active.');
    }
  };

  const handleMoveActiveArrow = (clientId: string, direction: -1 | 1) => {
    const activeIds = fullActiveQueue.map((c) => c.clientId);
    const idx = activeIds.indexOf(clientId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= activeIds.length) {
      return;
    }
    const reordered = moveItemInList(activeIds, idx, targetIdx);
    reorderActiveCounters(reordered);
  };

  const handleStartAutoChain = () => {
    const first = startAutoChain();
    if (!first) {
      showTransientNotice('Enable at least 1 Daily Routine counter first.');
      return;
    }
    onSelectCounterAndGoHome();
  };

  const handleResetAllConfirm = () => {
    Alert.alert(
      'Reset All Counters to 0?',
      'This sets every active session count to 0. Your daily statistics history is never deleted, and you can undo right away.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset All',
          style: 'destructive',
          onPress: () => {
            resetAllCounters();
          },
        },
      ]
    );
  };

  const renderCounterRow = (
    item: DhikrCounter,
    indexInActive: number | undefined,
    drag?: () => void,
    isBeingDragged: boolean = false
  ) => {
    const isSelected = item.clientId === currentCounterId;
    const isDone = item.currentCount >= item.lapLimit;
    const totalLifetime = lifetimeTotals[item.clientId] ?? 0;
    const showDragControls =
      item.isActive && preferences.listSortMode === 'custom';

    return (
      <View
        style={[
          styles.rowCard,
          {
            backgroundColor: isBeingDragged
              ? theme.surfaceElevated
              : theme.surface,
            borderColor: isSelected
              ? theme.accent
              : isBeingDragged
                ? theme.accent
                : theme.border,
            opacity: item.isActive ? theme.stealthDimOpacity : 0.55,
          },
        ]}
      >
        {/* Drag Handle + Accessibility Up/Down arrows in Custom Order */}
        {showDragControls && (
          <View style={styles.reorderColumn}>
            {sections.canDragReorder && drag ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Reorder ${item.title}`}
                onLongPress={drag}
                onPressIn={drag}
                style={styles.dragHandleBtn}
              >
                <Text
                  style={[styles.dragHandleText, { color: theme.accent }]}
                >
                  ≡
                </Text>
              </Pressable>
            ) : (
              <Text
                style={[styles.dragHandleText, { color: theme.textSecondary }]}
              >
                ≡
              </Text>
            )}

            <View style={styles.arrowPair}>
              <Pressable
                accessibilityLabel={`Move ${item.title} up`}
                onPress={() => handleMoveActiveArrow(item.clientId, -1)}
                disabled={indexInActive === 0}
                style={styles.arrowBtn}
              >
                <Text
                  style={[
                    styles.arrowText,
                    {
                      color:
                        indexInActive === 0
                          ? theme.border
                          : theme.textSecondary,
                    },
                  ]}
                >
                  ▲
                </Text>
              </Pressable>
              <Pressable
                accessibilityLabel={`Move ${item.title} down`}
                onPress={() => handleMoveActiveArrow(item.clientId, 1)}
                disabled={indexInActive === fullActiveQueue.length - 1}
                style={styles.arrowBtn}
              >
                <Text
                  style={[
                    styles.arrowText,
                    {
                      color:
                        indexInActive === fullActiveQueue.length - 1
                          ? theme.border
                          : theme.textSecondary,
                    },
                  ]}
                >
                  ▼
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Main Counter Info (tap to jump to counter) */}
        <Pressable
          style={styles.rowBody}
          onPress={() => {
            if (!item.isActive) {
              showTransientNotice('Enable this counter to count on it.');
              return;
            }
            selectCounter(item.clientId);
            onSelectCounterAndGoHome();
          }}
        >
          <View style={styles.rowTitleLine}>
            {item.isActive && typeof indexInActive === 'number' && (
              <Text style={[styles.queueBadge, { color: theme.accent }]}>
                #{indexInActive + 1}
              </Text>
            )}
            <Text
              style={[styles.rowTitle, { color: theme.textPrimary }]}
              numberOfLines={1}
            >
              {item.title}
            </Text>
            {isDone && (
              <Text style={[styles.doneTag, { color: theme.accent }]}>✔</Text>
            )}
          </View>

          {!theme.isStealth && Boolean(item.arabicText) && (
            <Text
              style={[styles.rowArabic, { color: theme.textSecondary }]}
              numberOfLines={1}
            >
              {item.arabicText}
            </Text>
          )}

          <View style={styles.metaLine}>
            <Text style={[styles.metaText, { color: theme.textSecondary }]}>
              {item.currentCount} / {item.lapLimit}
            </Text>
            {item.isDailyRoutine && (
              <Text
                style={[
                  styles.pillMini,
                  {
                    backgroundColor: theme.surfaceElevated,
                    color: theme.textSecondary,
                    borderColor: theme.border,
                  },
                ]}
              >
                Daily
              </Text>
            )}
            {totalLifetime > 0 && (
              <Text style={[styles.metaText, { color: theme.textSecondary }]}>
                ∞ {totalLifetime}
              </Text>
            )}
            {!item.isActive && (
              <Text style={[styles.metaText, { color: theme.textSecondary }]}>
                Disabled
              </Text>
            )}
          </View>
        </Pressable>

        {/* Active / Disabled Toggle Switch */}
        <Switch
          accessibilityLabel={`Toggle ${item.title} active`}
          value={item.isActive}
          onValueChange={() => handleToggleActive(item)}
          trackColor={{ false: theme.border, true: theme.accentMuted }}
          thumbColor={item.isActive ? theme.accent : theme.textSecondary}
        />
      </View>
    );
  };

  const renderDraggableItem = ({
    item,
    drag,
    isActive: isDragging,
    getIndex,
  }: RenderItemParams<DhikrCounter>) => {
    const idx = getIndex();
    return renderCounterRow(item, idx, drag, isDragging);
  };

  const ListHeader = (
    <View style={styles.controlsBlock}>
      {/* Header Title & Backup Hub Shortcut */}
      <View style={styles.titleRow}>
        <View>
          <Text
            style={[
              styles.screenTitle,
              { color: theme.textPrimary, opacity: theme.stealthDimOpacity },
            ]}
          >
            📋 Counter List
          </Text>
          <Text style={[styles.screenSub, { color: theme.textSecondary }]}>
            {fullActiveQueue.length} active in rotation
            {ringSyncPending ? ' • Ring sync ready' : ''}
          </Text>
        </View>
        <Pressable
          onPress={() => setBackupModalVisible(true)}
          style={[
            styles.backupBtn,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.backupBtnText, { color: theme.textPrimary }]}>
            ☁ Backup
          </Text>
        </Pressable>
      </View>

      {/* Search Bar (Matches English & Arabic) */}
      <TextInput
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search English or Arabic Dhikr..."
        placeholderTextColor={theme.textSecondary}
        style={[
          styles.searchInput,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            color: theme.textPrimary,
          },
        ]}
      />

      {/* Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pillsRow}
      >
        {COUNTER_FILTER_OPTIONS.map((pill) => {
          const active = filterId === pill.id;
          return (
            <Pressable
              key={pill.id}
              onPress={() => setFilterId(pill.id)}
              style={[
                styles.filterPill,
                {
                  backgroundColor: active ? theme.accent : theme.surface,
                  borderColor: active ? theme.accent : theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterPillText,
                  {
                    color: active ? theme.accentContrast : theme.textPrimary,
                  },
                ]}
              >
                {pill.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Sort Dropdown (Directly controls Next-Counter queue order) */}
      <Pressable
        onPress={() => setSortDropdownOpen((prev) => !prev)}
        style={[
          styles.sortTrigger,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.sortTriggerLabel, { color: theme.textSecondary }]}>
          Queue Order:
        </Text>
        <Text
          style={[styles.sortTriggerValue, { color: theme.accent }]}
          numberOfLines={1}
        >
          {currentSortLabel} {sortDropdownOpen ? '▴' : '▾'}
        </Text>
      </Pressable>

      {sortDropdownOpen && (
        <View
          style={[
            styles.sortMenu,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {SORT_MODE_OPTIONS.map((opt) => {
            const selected = preferences.listSortMode === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => {
                  setListSortMode(opt.id as ListSortMode);
                  setSortDropdownOpen(false);
                }}
                style={[
                  styles.sortOptionRow,
                  {
                    backgroundColor: selected
                      ? theme.surfaceElevated
                      : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.sortOptionText,
                    {
                      color: selected ? theme.accent : theme.textPrimary,
                      fontWeight: selected ? '700' : '500',
                    },
                  ]}
                >
                  {selected ? '● ' : '○ '}
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Action Buttons Row */}
      <View style={styles.actionsBar}>
        <Pressable
          onPress={handleStartAutoChain}
          style={[
            styles.primaryActionBtn,
            { backgroundColor: theme.accent, borderColor: theme.accent },
          ]}
        >
          <Text
            style={[styles.primaryActionText, { color: theme.accentContrast }]}
          >
            ▶ Start Auto-Chain Routine
          </Text>
        </Pressable>

        <View style={styles.secondaryActionsRow}>
          <Pressable
            onPress={() => setAddModalVisible(true)}
            style={[
              styles.secondaryActionBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text
              style={[
                styles.secondaryActionText,
                { color: theme.textPrimary },
              ]}
            >
              + Add Custom Dhikr
            </Text>
          </Pressable>

          <Pressable
            onPress={handleResetAllConfirm}
            style={[
              styles.secondaryActionBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text
              style={[
                styles.secondaryActionText,
                { color: theme.textSecondary },
              ]}
            >
              ↻ Reset All to 0
            </Text>
          </Pressable>
        </View>
      </View>

      {noticeText && (
        <View
          style={[
            styles.noticeBanner,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
            },
          ]}
        >
          <Text style={[styles.noticeText, { color: theme.accent }]}>
            {noticeText}
          </Text>
        </View>
      )}

      {sections.canDragReorder && sections.activeItems.length > 1 && (
        <Text style={[styles.dragHint, { color: theme.textSecondary }]}>
          Drag ≡ handles or tap ▲ / ▼ to set your exact Next-Counter & Ring
          queue order.
        </Text>
      )}
    </View>
  );

  const ListFooter = (
    <View style={styles.footerBlock}>
      {sections.disabledItems.length > 0 && (
        <View style={styles.disabledSection}>
          <Text
            style={[styles.sectionHeaderText, { color: theme.textSecondary }]}
          >
            DISABLED COUNTERS (HISTORY PRESERVED)
          </Text>
          {sections.disabledItems.map((item) => (
            <View key={item.clientId}>
              {renderCounterRow(item, undefined)}
            </View>
          ))}
        </View>
      )}

      {sections.allVisible.length === 0 && (
        <View style={styles.emptyBox}>
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
            No counters match your current search or filter.
          </Text>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      {sections.canDragReorder ? (
        <DraggableFlatList
          data={sections.activeItems}
          extraData={queueVersion}
          keyExtractor={(item) => item.clientId}
          renderItem={renderDraggableItem}
          onDragEnd={({ data }) => {
            reorderActiveCounters(data.map((item) => item.clientId));
          }}
          ListHeaderComponent={ListHeader}
          ListFooterComponent={ListFooter}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {ListHeader}
          {sections.activeItems.map((item) => {
            const idx = fullActiveQueue.findIndex(
              (c) => c.clientId === item.clientId
            );
            return (
              <View key={item.clientId}>
                {renderCounterRow(item, idx >= 0 ? idx : undefined)}
              </View>
            );
          })}
          {ListFooter}
        </ScrollView>
      )}

      <AddCustomDhikrModal
        visible={addModalVisible}
        theme={theme}
        onClose={() => setAddModalVisible(false)}
        onAdd={(input) => {
          addCounter(input);
        }}
      />

      <Modal
        visible={backupModalVisible}
        animationType="slide"
        presentationStyle="fullScreen"
        statusBarTranslucent={false}
        onRequestClose={() => setBackupModalVisible(false)}
      >
        <SafeAreaView
          style={[styles.modalSafe, { backgroundColor: theme.background }]}
        >
          <View
            style={[styles.modalHeader, { borderBottomColor: theme.border }]}
          >
            <Text
              style={[styles.modalTitle, { color: theme.textPrimary }]}
            >
              ☁ Backup & Sync Hub
            </Text>
            <Pressable
              onPress={() => setBackupModalVisible(false)}
              style={[
                styles.modalCloseBtn,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text
                style={[styles.modalCloseText, { color: theme.textPrimary }]}
              >
                Done
              </Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <BackupSyncHub theme={theme} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 80,
  },
  controlsBlock: {
    gap: 10,
    marginBottom: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  screenSub: {
    fontSize: 12,
    marginTop: 2,
  },
  backupBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  backupBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  searchInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  pillsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sortTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  sortTriggerLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  sortTriggerValue: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'right',
  },
  sortMenu: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sortOptionRow: {
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  sortOptionText: {
    fontSize: 13,
  },
  actionsBar: {
    gap: 8,
  },
  primaryActionBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  primaryActionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryActionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondaryActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  noticeBanner: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  noticeText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  dragHint: {
    fontSize: 11,
    textAlign: 'center',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 11,
    marginBottom: 8,
    gap: 10,
  },
  reorderColumn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dragHandleBtn: {
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  dragHandleText: {
    fontSize: 20,
    fontWeight: '700',
  },
  arrowPair: {
    gap: 2,
  },
  arrowBtn: {
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  arrowText: {
    fontSize: 10,
  },
  rowBody: {
    flex: 1,
    gap: 3,
  },
  rowTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  queueBadge: {
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  doneTag: {
    fontSize: 13,
    fontWeight: '800',
  },
  rowArabic: {
    fontSize: 14,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  pillMini: {
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
    overflow: 'hidden',
  },
  footerBlock: {
    marginTop: 8,
  },
  disabledSection: {
    gap: 6,
    marginTop: 8,
  },
  sectionHeaderText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 4,
  },
  emptyBox: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
  },
  modalSafe: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  modalCloseBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  modalCloseText: {
    fontSize: 13,
    fontWeight: '700',
  },
  modalScroll: {
    padding: 16,
    paddingBottom: 40,
  },
});
