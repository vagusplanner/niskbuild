import type { SupabaseClient } from '@supabase/supabase-js';

/** Refer & Earn rules: 1 free month per 3 friends who become paying Pro (or above) customers. */
export const REFERRAL_HOLD_DAYS = 30;
export const REFERRAL_FRIENDS_PER_REWARD = 3;
export const REFERRAL_MAX_FREE_MONTHS_PER_YEAR = 12;
/** A referral can only be claimed within this many days of the friend creating their account. */
export const REFERRAL_CLAIM_WINDOW_DAYS = 3;

const QUALIFYING_TIERS = new Set([
  'pro',
  'agency',
  'scale',
  'white_label',
  'team_enterprise',
  'sovereign',
]);

export function isQualifyingReferralTier(tier: string | null | undefined): boolean {
  return QUALIFYING_TIERS.has((tier || '').toLowerCase());
}

export function isValidReferralCode(code: unknown): code is string {
  return typeof code === 'string' && /^[A-Za-z0-9_-]{4,40}$/.test(code);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Called from the Stripe webhook when a real (amount > 0) invoice for a Pro+ plan is paid.
 * Moves the friend's pending referral to "qualified"; the 30-day hold is evaluated on read.
 */
export async function qualifyReferralForUser(
  supabase: SupabaseClient,
  referredUserId: string
): Promise<void> {
  await supabase
    .from('referrals')
    .update({ status: 'qualified', completed_at: new Date().toISOString() })
    .eq('referred_user_id', referredUserId)
    .eq('status', 'pending');
}

/** Friend cancelled / stopped paying inside the hold window → the referral no longer counts. */
export async function cancelHeldReferralForUser(
  supabase: SupabaseClient,
  referredUserId: string
): Promise<void> {
  const cutoff = new Date(Date.now() - REFERRAL_HOLD_DAYS * DAY_MS).toISOString();
  await supabase
    .from('referrals')
    .update({ status: 'cancelled' })
    .eq('referred_user_id', referredUserId)
    .eq('status', 'qualified')
    .gt('completed_at', cutoff);
}

export type ReferralStats = {
  signedUp: number;
  inHold: number;
  confirmed: number;
  monthsEarned: number;
};

export async function getReferralStats(
  supabase: SupabaseClient,
  referrerId: string
): Promise<ReferralStats> {
  const { data } = await supabase
    .from('referrals')
    .select('status, completed_at')
    .eq('referrer_id', referrerId);

  const cutoff = Date.now() - REFERRAL_HOLD_DAYS * DAY_MS;
  let signedUp = 0;
  let inHold = 0;
  let confirmed = 0;
  for (const row of data ?? []) {
    if (row.status === 'pending') signedUp += 1;
    else if (row.status === 'qualified') {
      const at = row.completed_at ? new Date(row.completed_at).getTime() : Date.now();
      if (at > cutoff) inHold += 1;
      else confirmed += 1;
    }
  }
  const monthsEarned = Math.min(
    REFERRAL_MAX_FREE_MONTHS_PER_YEAR,
    Math.floor(confirmed / REFERRAL_FRIENDS_PER_REWARD)
  );
  return { signedUp, inHold, confirmed, monthsEarned };
}

/** Free months already credited to the referrer (table is created by the referrals migration). */
export async function getRedeemedMonths(
  supabase: SupabaseClient,
  userId: string
): Promise<number> {
  const { data, error } = await supabase
    .from('referral_redemptions')
    .select('month_number')
    .eq('user_id', userId);
  if (error || !data) return 0;
  return data.length;
}
