import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { captureApiException } from '@/lib/api-error';
import { guardApiRequest } from '@/lib/api-auth';
import { getAuthenticatedProfile } from '@/lib/server-profile';
import { createClient } from '@/lib/supabase/server';
import { getReloadPack, canBuyPack } from '@/lib/reload-packs';
import { isPaidAndActive, resolveProductGatingBypass } from '@/lib/tier-access-server';
import { checkoutBlockedForComplimentaryAccess } from '@/lib/checkout-access-block';
import {
  getPriceId,
  getReloadPriceId,
  getReloadPriceIdByPackId,
  getSovereignSetupPriceId,
  normalizePriceInterval,
  type ReloadBoost,
} from '@/lib/stripe-price-ids';
import { PACK_ID_TO_BOOST } from '@/lib/reload-packs';
import { launchPromoApplies } from '@/lib/launch-promo';

const BOOST_TO_PACK_ID: Record<ReloadBoost, string> = {
  light: 'boost_100',
  mid: 'boost_250',
  sprint: 'boost_500',
  power: 'boost_1000',
  pro: 'pro_topup',
};

const VALID_BOOSTS = new Set<ReloadBoost>(['light', 'mid', 'sprint', 'power', 'pro']);

function resolveBoostType(boostType?: unknown, packId?: unknown): ReloadBoost | null {
  if (typeof packId === 'string' && PACK_ID_TO_BOOST[packId]) {
    return PACK_ID_TO_BOOST[packId];
  }
  if (typeof boostType === 'string' && VALID_BOOSTS.has(boostType as ReloadBoost)) {
    return boostType as ReloadBoost;
  }
  return null;
}

const stripeSecret = process.env.STRIPE_SECRET_KEY?.trim();
const stripe = stripeSecret ? new Stripe(stripeSecret) : null;

// A saved customer id can be stale (for example created in Stripe test mode before go-live,
// or deleted in the dashboard). Reusing it makes Checkout fail with "No such customer",
// so confirm it exists in the current Stripe account and otherwise fall back to the email.
async function resolveStripeCustomerId(
  client: Stripe,
  profile: { stripe_customer_id?: string | null } | null
): Promise<string | null> {
  const customerId = profile?.stripe_customer_id?.trim();
  if (!customerId) return null;
  try {
    const customer = await client.customers.retrieve(customerId);
    return customer.deleted ? null : customerId;
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError && error.code === 'resource_missing') {
      return null;
    }
    throw error;
  }
}

function stripeCustomerFields(
  customerId: string | null,
  email: string
): Pick<Stripe.Checkout.SessionCreateParams, 'customer' | 'customer_email'> {
  if (customerId) {
    return { customer: customerId };
  }
  return { customer_email: email };
}

export async function POST(request: NextRequest) {
  const guard = await guardApiRequest(request);
  if (!guard.ok) return guard.response;

  if (!stripe) {
    return NextResponse.json(
      { error: 'Stripe is not configured. Set STRIPE_SECRET_KEY.' },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const {
      tier,
      interval: rawInterval,
      isReload = false,
      boostType,
      packId,
      successUrl,
      cancelUrl,
    } = body;

    const interval = normalizePriceInterval(rawInterval);
    const { user, profile } = await getAuthenticatedProfile();
    if (!user) {
      return NextResponse.json({ error: 'Please sign in first' }, { status: 401 });
    }

    const userId = user.id;
    const email = user.email;
    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const ownerBypass = await resolveProductGatingBypass(userId);
    const customerId = await resolveStripeCustomerId(stripe, profile);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    // ── Subscription checkout (Steps 2 & 5) ──────────────────────────────
    if (!isReload) {
      const blocked = await checkoutBlockedForComplimentaryAccess(userId);
      if (blocked) return blocked;
    }

    // ── Reload pack checkout (Step 6) ──────────────────────────────────────
    if (isReload) {
      const boost = resolveBoostType(boostType, packId);
      if (!boost) {
        return NextResponse.json({ error: 'Invalid reload pack' }, { status: 400 });
      }

      const resolvedPackId =
        typeof packId === 'string' ? packId : BOOST_TO_PACK_ID[boost];
      const pack = getReloadPack(resolvedPackId);
      const priceId =
        getReloadPriceId(boost) ||
        (resolvedPackId ? getReloadPriceIdByPackId(resolvedPackId) : null);

      if (!pack) {
        return NextResponse.json({ error: 'Invalid reload pack' }, { status: 400 });
      }

      const supabase = await createClient();
      const { data: subProfile } = await supabase
        .from('profiles')
        .select('subscription_tier, subscription_status')
        .eq('id', userId)
        .single();

      if (!isPaidAndActive(subProfile?.subscription_tier, subProfile?.subscription_status, ownerBypass)) {
        return NextResponse.json(
          { error: 'Active paid subscription required to purchase reload packs' },
          { status: 403 }
        );
      }

      if (!ownerBypass && !canBuyPack(subProfile?.subscription_tier, pack.id)) {
        return NextResponse.json(
          { error: 'This top-up pack is not available on your plan. Upgrade your plan for more credits.' },
          { status: 403 }
        );
      }

      const credits = pack?.credits ?? 0;
      const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = priceId
        ? { price: priceId, quantity: 1 }
        : {
            price_data: {
              currency: 'usd',
              unit_amount: pack.priceUsd * 100,
              product_data: {
                name: `NiskBuild Reload: ${pack.name}`,
                description: pack.description.slice(0, 200),
              },
            },
            quantity: 1,
          };

      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        payment_intent_data: { statement_descriptor: 'NISKBUILD' },
        ...stripeCustomerFields(customerId, email),
        line_items: [lineItem],
        success_url: `${appUrl}/dashboard/settings?reload=success&credits=${credits}`,
        cancel_url: `${appUrl}/pricing?reload_canceled=true`,
        metadata: {
          type: 'reload',
          packId: pack?.id || packId || boost,
          credits: String(credits),
          userId,
          boostType: boost,
          isReload: 'true',
        },
      });

      return NextResponse.json({ url: session.url });
    }

    // ── Subscription checkout (Steps 2 & 5) ──────────────────────────────
    if (!tier || typeof tier !== 'string') {
      return NextResponse.json({ error: 'Subscription tier is required' }, { status: 400 });
    }

    const priceId = getPriceId(tier, interval);
    if (!priceId) {
      return NextResponse.json({ error: 'Invalid price configuration' }, { status: 400 });
    }

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
      { price: priceId, quantity: 1 },
    ];

    if (tier === 'sovereign') {
      const setupPriceId = getSovereignSetupPriceId();
      if (setupPriceId) {
        lineItems.push({ price: setupPriceId, quantity: 1 });
      }
    }

    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      mode: 'subscription',
      payment_method_types: ['card'],
      ...stripeCustomerFields(customerId, email),
      subscription_data: {
        metadata: { tier, userId, interval },
      },
      line_items: lineItems,
      success_url: successUrl || `${appUrl}/dashboard?checkout=success`,
      cancel_url: cancelUrl || `${appUrl}/pricing?checkout=cancel`,
      metadata: {
        userId,
        tier,
        interval,
        isReload: 'false',
      },
    };

    const discountPercent = profile?.admin_discount_percent ?? 0;

    // Launch offer: Stripe coupon (30% off, 3 months, max 200 uses, redeem-by 31 Jan 2027).
    // Never stacks with an admin support discount, never on annual, first-time customers only.
    const launchCouponId = process.env.LAUNCH_PROMO_COUPON_ID?.trim();
    if (
      launchCouponId &&
      launchPromoApplies({
        tier,
        interval,
        hasPriorCustomer: Boolean(customerId),
        hasAdminDiscount: discountPercent > 0,
      })
    ) {
      sessionParams.discounts = [{ coupon: launchCouponId }];
    }

    // VAT: switch on only after Stripe Tax is set up and prices are tax-exclusive.
    if (process.env.STRIPE_AUTOMATIC_TAX === '1') {
      sessionParams.automatic_tax = { enabled: true };
      sessionParams.billing_address_collection = 'required';
      if (sessionParams.customer) {
        sessionParams.customer_update = { address: 'auto', name: 'auto' };
      }
    }

    if (discountPercent > 0 && discountPercent <= 100) {
      const coupon = await stripe.coupons.create({
        percent_off: discountPercent,
        duration: 'once',
        name: `NiskBuild support discount ${discountPercent}%`,
        metadata: { userId, source: 'admin_support' },
      });
      sessionParams.discounts = [{ coupon: coupon.id }];
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    return NextResponse.json({ sessionId: session.id, url: session.url });
  } catch (error) {
    captureApiException(error);
    console.error('Checkout error:', error);
    const stripeMessage =
      error instanceof Stripe.errors.StripeError ? error.message : null;
    const message =
      process.env.NODE_ENV === 'development' && stripeMessage
        ? stripeMessage
        : 'Failed to create checkout session';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
