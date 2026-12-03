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
import {
  AD_FREE_PLAN_CARDS,
  HARDWARE_PURCHASE_PLANS,
} from '../constants/monetization';
import { useTasbihStore } from '../store/useTasbihStore';
import { AppTheme } from '../theme/themes';

export { AD_FREE_PLAN_CARDS, HARDWARE_PURCHASE_PLANS };
export type {
  AdFreePlanInfo,
  HardwarePlanInfo,
} from '../constants/monetization';

export interface SubscriptionPosterModalProps {
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
}

/**
 * Subscription Poster Modal:
 * - Section A: Ad-Free Subscription (₹42 Monthly, ₹403 Yearly 20% Off, ₹999 Lifetime)
 * - Section B: Device Purchase (ONLY 2 Plans: Smart Ring + ₹126, Bio-Chip + ₹126 + ₹126 — zero recurring subscription ever)
 * - Pro Mode Demo toggle lives strictly inside this modal ONLY (never on the front Counter screen).
 */
export function SubscriptionPosterModal({
  visible,
  theme,
  onClose,
}: SubscriptionPosterModalProps): React.JSX.Element {
  const proDemoEnabled = useTasbihStore((s) => s.proDemoEnabled);
  const setProDemoEnabled = useTasbihStore((s) => s.setProDemoEnabled);
  const subscription = useTasbihStore((s) => s.subscription);

  const [selectedPlanNotice, setSelectedPlanNotice] = useState<string | null>(
    null
  );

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
          <View>
            <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
              Noor Tasbih Plans
            </Text>
            <Text style={[styles.headerSub, { color: theme.textSecondary }]}>
              Ad-Free & Permanent Hardware Unlocks
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={[
              styles.closeBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.closeBtnText, { color: theme.textPrimary }]}>
              Close
            </Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {selectedPlanNotice && (
            <View
              style={[
                styles.noticeBox,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.accent,
                },
              ]}
            >
              <Text style={[styles.noticeText, { color: theme.accent }]}>
                {selectedPlanNotice}
              </Text>
            </View>
          )}

          {/* Section A — Ad-Free Subscription (App-Only Users) */}
          <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
            AD-FREE SUBSCRIPTION (APP-ONLY USERS)
          </Text>

          <View style={styles.adFreeGrid}>
            {AD_FREE_PLAN_CARDS.map((plan) => {
              const isCurrent = subscription.adFreePlan === plan.id;
              return (
                <Pressable
                  key={plan.id}
                  onPress={() =>
                    setSelectedPlanNotice(
                      `Selected ${plan.title} (${plan.priceLabel}). Complete checkout in your store account when live.`
                    )
                  }
                  style={[
                    styles.adFreeCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: isCurrent ? theme.accent : theme.border,
                      borderWidth: isCurrent ? 2 : 1,
                    },
                  ]}
                >
                  {plan.badge ? (
                    <View
                      style={[
                        styles.planBadge,
                        { backgroundColor: theme.accent },
                      ]}
                    >
                      <Text
                        style={[
                          styles.planBadgeText,
                          { color: theme.accentContrast },
                        ]}
                      >
                        {plan.badge}
                      </Text>
                    </View>
                  ) : null}
                  <Text
                    style={[styles.planTitle, { color: theme.textPrimary }]}
                  >
                    {plan.title}
                  </Text>
                  <Text style={[styles.planPrice, { color: theme.accent }]}>
                    {plan.priceLabel}
                  </Text>
                  <Text
                    style={[styles.planDetail, { color: theme.textSecondary }]}
                  >
                    {plan.detail}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Section B — Device Purchase (ONLY 2 Plans — Zero Recurring Subscription Ever) */}
          <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
            DEVICE PURCHASE — ZERO RECURRING SUBSCRIPTION EVER
          </Text>

          <View style={styles.hardwareList}>
            {HARDWARE_PURCHASE_PLANS.map((plan) => {
              const isCurrent = subscription.hardwareUnlockPlan === plan.id;
              return (
                <Pressable
                  key={plan.id}
                  onPress={() =>
                    setSelectedPlanNotice(
                      `${plan.title} (${plan.priceLabel}) permanently unlocks hardware features + Ad-Free with zero recurring subscription.`
                    )
                  }
                  style={[
                    styles.hardwareCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: isCurrent ? theme.accent : theme.border,
                      borderWidth: isCurrent ? 2 : 1,
                    },
                  ]}
                >
                  <View style={styles.hardwareTopRow}>
                    <Text
                      style={[
                        styles.hardwareTitle,
                        { color: theme.textPrimary },
                      ]}
                    >
                      {plan.id === 'ring_plus_126' ? '💍 ' : '⚡ '}
                      {plan.title}
                    </Text>
                  </View>

                  <Text
                    style={[styles.hardwarePrice, { color: theme.accent }]}
                  >
                    {plan.priceLabel}
                  </Text>
                  <Text
                    style={[
                      styles.hardwareSubLabel,
                      { color: theme.textSecondary },
                    ]}
                  >
                    {plan.subLabel}
                  </Text>
                  <Text
                    style={[
                      styles.hardwareDesc,
                      { color: theme.textPrimary },
                    ]}
                  >
                    {plan.description}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Pro Mode Demo Toggle — Lives INSIDE Subscription Poster Modal ONLY */}
          <View
            style={[
              styles.demoCard,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: proDemoEnabled ? theme.accent : theme.border,
              },
            ]}
          >
            <View style={styles.demoTextWrap}>
              <Text style={[styles.demoTitle, { color: theme.textPrimary }]}>
                Pro Mode Demo
              </Text>
              <Text style={[styles.demoDesc, { color: theme.textSecondary }]}>
                Preview Smart Ring (💍) and Bio-Sensor (⚡) screens on this
                device without a hardware license.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Toggle Pro Mode Demo"
              value={proDemoEnabled}
              onValueChange={(value) => setProDemoEnabled(value)}
              trackColor={{ false: theme.border, true: theme.accentMuted }}
              thumbColor={
                proDemoEnabled ? theme.accent : theme.textSecondary
              }
            />
          </View>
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
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 12,
    marginTop: 2,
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
  noticeBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  noticeText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginTop: 6,
  },
  adFreeGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  adFreeCard: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    gap: 6,
  },
  planBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  planBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  planTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  planPrice: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  planDetail: {
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 15,
  },
  hardwareList: {
    gap: 10,
  },
  hardwareCard: {
    borderRadius: 16,
    padding: 15,
    gap: 6,
  },
  hardwareTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hardwareTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  hardwarePrice: {
    fontSize: 18,
    fontWeight: '800',
  },
  hardwareSubLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  hardwareDesc: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
  },
  demoCard: {
    marginTop: 8,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  demoTextWrap: {
    flex: 1,
    gap: 3,
  },
  demoTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  demoDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
});
