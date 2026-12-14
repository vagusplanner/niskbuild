import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { apiErrorResponse } from '@/lib/api-error';
import { guardApiRequest } from '@/lib/api-auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { getReferralStats, getRedeemedMonths, isQualifyingReferralTier } from '@/lib/referrals';

/**
 * Turn one earned free month into a Stripe account credit (customer balance) that is
 * applied automatically to the referrer's next invoice. One month per call; idempotent
 * through a unique (user_id, month_number) row written BEFORE the credit is created.
 */
export async function POST(request: NextRequest) {
  const guard = await guardApiRequest(request);
  if (!guard.ok) return guard.response;

  try {
    const userId = guard.user!.id;
    const supabase = createAdminClient();

    const { data: profile } = await supabase
      .from('profiles')
      .select('subscription_tier, subscription_status, subscription_id, stripe_customer_id')
      .eq('id', userId)
      .single();

    if (
      !profile?.stripe_customer_id ||
      !profile.subscription_id ||
      profile.subscription_status !== 'active' ||
      !isQualifyingReferralTier(profile.subscription_tier)
    ) {
      return NextResponse.json(
        { error: 'You need an active Pro (or higher) subscription to redeem a free month.' },
        { status: 400 }
      );
    }

    const stats = await getReferralStats(supabase, userId);
    const redeemed = await getRedeemedMonths(supabase, userId);
    if (stats.monthsEarned - redeemed <= 0) {
      return NextResponse.json({ error: 'No free months available yet.' }, { status: 400 });
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    const subscription = await stripe.subscriptions.retrieve(profile.subscription_id);
    const price = subscription.items.data[0]?.price;
    if (!price?.unit_amount || !price.currency) {
      return NextResponse.json({ error: 'Could not read your plan price.' }, { status: 400 });
    }
    // One month of the current plan (yearly plans: a twelfth of the yearly price).
    const interval = price.recurring?.interval;
    const monthlyAmount =
      interval === 'year' ? Math.round(price.unit_amount / 12) : price.unit_amount;
    const quantity = subscription.items.data[0]?.quantity ?? 1;
    const amount = monthlyAmount * quantity;

    const monthNumber = redeemed + 1;
    const { error: insertError } = await supabase.from('referral_redemptions').insert({
      user_id: userId,
      month_number: monthNumber,
      amount_cents: amount,
      currency: price.currency,
    });
    if (insertError) {
      // Unique violation = a parallel request already took this month.
      return NextResponse.json(
        { error: 'Could not redeem right now. Please try again.' },
        { status: 409 }
      );
    }

    try {
      const txn = await stripe.customers.createBalanceTransaction(
        profile.stripe_customer_id,
        {
          amount: -amount,
          currency: price.currency,
          description: `NiskBuild Refer & Earn — free month ${monthNumber}`,
          metadata: { source: 'referral', userId, monthNumber: String(monthNumber) },
        },
        { idempotencyKey: `referral-${userId}-${monthNumber}` }
      );
      await supabase
        .from('referral_redemptions')
        .update({ stripe_balance_txn_id: txn.id })
        .eq('user_id', userId)
        .eq('month_number', monthNumber);
    } catch (err) {
      // Credit failed → release the month so the user can retry.
      await supabase
        .from('referral_redemptions')
        .delete()
        .eq('user_id', userId)
        .eq('month_number', monthNumber);
      throw err;
    }

    return NextResponse.json({ success: true, creditedCents: amount, currency: price.currency });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to redeem free month');
  }
}
