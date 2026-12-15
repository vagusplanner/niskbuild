/**
 * Launch offer: 30% off the first 3 months, monthly billing only, entry plans only.
 * Ends 31 Jan 2027 (London) or after 200 redemptions — the 200 cap is enforced by Stripe
 * (coupon max_redemptions), the end date by both Stripe (redeem_by) and the check below.
 *
 * Server: only applied when LAUNCH_PROMO_COUPON_ID is set (Stripe coupon created by the owner).
 * Banner: only shown when NEXT_PUBLIC_LAUNCH_PROMO_ACTIVE=1.
 */
export const LAUNCH_PROMO = {
  percentOff: 30,
  months: 3,
  /** First instant AFTER the offer ends: 1 Feb 2027 00:00 London (= UTC in winter). */
  endsAtIso: '2027-02-01T00:00:00Z',
  endLabel: '31 Jan 2027',
  maxRedemptions: 200,
  /** Annual plans already include 2 free months, so the coupon never applies to them. */
  eligibleTiers: ['starter', 'creator', 'basic'] as const,
} as const;

export function isLaunchPromoTier(tier: string): boolean {
  return (LAUNCH_PROMO.eligibleTiers as readonly string[]).includes(tier);
}

export function isLaunchPromoOpen(now: Date = new Date()): boolean {
  return now.getTime() < new Date(LAUNCH_PROMO.endsAtIso).getTime();
}

/** Pure rule used by checkout: monthly, eligible tier, before the end date, never paid before. */
export function launchPromoApplies(args: {
  tier: string;
  interval: 'month' | 'year';
  hasPriorCustomer: boolean;
  hasAdminDiscount: boolean;
  now?: Date;
}): boolean {
  return (
    args.interval === 'month' &&
    isLaunchPromoTier(args.tier) &&
    !args.hasPriorCustomer &&
    !args.hasAdminDiscount &&
    isLaunchPromoOpen(args.now)
  );
}
