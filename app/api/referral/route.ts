import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/api-error';
import { guardApiRequest } from '@/lib/api-auth';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  getReferralStats,
  getRedeemedMonths,
  isValidReferralCode,
  REFERRAL_CLAIM_WINDOW_DAYS,
  REFERRAL_FRIENDS_PER_REWARD,
  REFERRAL_HOLD_DAYS,
  grantFriendSignupBonus,
} from '@/lib/referrals';

// Get the user's referral link code and progress
export async function GET(request: NextRequest) {
  const guard = await guardApiRequest(request);
  if (!guard.ok) return guard.response;

  try {
    const supabase = createAdminClient();
    const { data: profile } = await supabase
      .from('profiles')
      .select('referral_code')
      .eq('id', guard.user!.id)
      .single();

    // Profiles created before referral codes existed have none — mint one on first view.
    let referralCode: string = profile?.referral_code ?? '';
    if (!referralCode) {
      for (let attempt = 0; attempt < 3 && !referralCode; attempt++) {
        const candidate = `nb${randomBytes(5).toString('hex')}`;
        const { data: updated, error: updateError } = await supabase
          .from('profiles')
          .update({ referral_code: candidate })
          .eq('id', guard.user!.id)
          .is('referral_code', null)
          .select('referral_code')
          .maybeSingle();
        if (!updateError && updated?.referral_code) referralCode = updated.referral_code;
        if (updateError) continue;
        if (!updated) {
          // Someone else set it in the meantime — read it back.
          const { data: again } = await supabase
            .from('profiles')
            .select('referral_code')
            .eq('id', guard.user!.id)
            .single();
          referralCode = again?.referral_code ?? '';
          break;
        }
      }
    }

    const stats = await getReferralStats(supabase, guard.user!.id);
    const redeemed = await getRedeemedMonths(supabase, guard.user!.id);
    return NextResponse.json({
      referral_code: referralCode,
      ...stats,
      monthsRedeemed: redeemed,
      monthsAvailable: Math.max(0, stats.monthsEarned - redeemed),
      friendsPerReward: REFERRAL_FRIENDS_PER_REWARD,
      holdDays: REFERRAL_HOLD_DAYS,
    });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to fetch referral data');
  }
}

/**
 * Claim a referral for the signed-in (new) user. Only records a *pending* referral —
 * it only counts once the friend pays for Pro (Stripe webhook) and the hold has passed.
 */
export async function POST(request: NextRequest) {
  const guard = await guardApiRequest(request);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json().catch(() => ({}));
    const referrerCode = (body as { referrerCode?: unknown }).referrerCode;
    if (!isValidReferralCode(referrerCode)) {
      return NextResponse.json({ error: 'Invalid referral code' }, { status: 400 });
    }

    const user = guard.user!;
    const createdAt = user.created_at ? new Date(user.created_at).getTime() : Date.now();
    if (Date.now() - createdAt > REFERRAL_CLAIM_WINDOW_DAYS * 24 * 60 * 60 * 1000) {
      return NextResponse.json(
        { error: 'Referral links only work for new accounts' },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const { data: referrer } = await supabase
      .from('profiles')
      .select('id')
      .eq('referral_code', referrerCode)
      .maybeSingle();

    if (!referrer) {
      return NextResponse.json({ error: 'Invalid referral code' }, { status: 400 });
    }
    if (referrer.id === user.id) {
      return NextResponse.json({ error: 'You cannot refer yourself' }, { status: 400 });
    }

    // One referral per referred account, ever.
    const { data: existing } = await supabase
      .from('referrals')
      .select('id')
      .eq('referred_user_id', user.id)
      .maybeSingle();
    if (existing) {
      return NextResponse.json({ success: true, alreadyClaimed: true });
    }

    const { error } = await supabase.from('referrals').insert({
      referrer_id: referrer.id,
      referred_email: user.email ?? '',
      referral_code: `${referrerCode}:${user.id}`, // column is UNIQUE per row
      referred_user_id: user.id,
      status: 'pending',
    });
    if (error) throw error;

    // One-time friend bonus once email + phone are verified (re-tried after phone verification).
    let bonusGranted = false;
    try {
      bonusGranted = (await grantFriendSignupBonus(supabase, user.id)).granted;
    } catch (e) {
      console.error('[referrals] friend bonus failed:', e);
    }

    return NextResponse.json({ success: true, bonusGranted });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to create referral');
  }
}
