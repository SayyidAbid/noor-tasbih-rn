import { AdFreePlan, HardwareUnlockPlan } from '../types/models';

export interface AdFreePlanInfo {
  id: Exclude<AdFreePlan, 'none'>;
  title: string;
  priceLabel: string;
  badge?: string;
  detail: string;
}

export interface HardwarePlanInfo {
  id: Exclude<HardwareUnlockPlan, 'none'>;
  title: string;
  priceLabel: string;
  subLabel: string;
  description: string;
}

// Section A — Ad-Free Subscription (App-Only Users)
export const AD_FREE_PLAN_CARDS: AdFreePlanInfo[] = [
  {
    id: 'monthly_42',
    title: 'Monthly',
    priceLabel: '₹42',
    detail: 'Ad-Free experience billed monthly',
  },
  {
    id: 'yearly_403',
    title: 'Yearly',
    priceLabel: '₹403',
    badge: '20% Off',
    detail: 'Save 20% with annual Ad-Free access',
  },
  {
    id: 'lifetime_999',
    title: 'Lifetime',
    priceLabel: '₹999',
    badge: 'One-Time',
    detail: 'Permanent Ad-Free app access forever',
  },
];

// Section B — Device Purchase (ONLY 2 Plans — Zero Recurring Subscription Ever)
export const HARDWARE_PURCHASE_PLANS: HardwarePlanInfo[] = [
  {
    id: 'ring_plus_126',
    title: 'Plan 1 — Smart Ring',
    priceLabel: 'Ring Price + ₹126',
    subLabel: '3 months price • Zero recurring subscription ever',
    description:
      'Unlocks Smart Ring features + Ad-Free permanently with zero recurring subscription.',
  },
  {
    id: 'biochip_plus_252',
    title: 'Plan 2 — Bio-Chip',
    priceLabel: 'Bio-Chip Price + ₹126 + ₹126',
    subLabel: '3+3 months price • Zero recurring subscription ever',
    description:
      'Unlocks Bio-Chip & Smart Ring features + Ad-Free permanently with zero recurring subscription.',
  },
];
