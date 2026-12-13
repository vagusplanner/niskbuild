"use client";

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getSafeSession } from '@/lib/supabaseSession';
import Layout from '@/app/components/Layout';
import NiskBuildLogo from '@/app/components/NiskBuildLogo';
import PricingCards from '@/app/components/PricingCards';
import ReloadPacks from '@/app/components/ReloadPacks';
import { PRICING_FAQ, type BillingInterval } from '@/lib/pricing-tiers';
import { LAUNCH_PROMO, isLaunchPromoOpen } from '@/lib/launch-promo';
import { redirectToStripe } from '@/lib/checkout-redirect';

function PricingContent() {
  const [loading, setLoading] = useState<string | null>(null);
  const [canceled, setCanceled] = useState(false);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>('month');
  const searchParams = useSearchParams();

  const [needsUpgrade, setNeedsUpgrade] = useState(false);
  const [isWelcome, setIsWelcome] = useState(false);

  useEffect(() => {
    if (searchParams.get('canceled') === 'true' || searchParams.get('checkout') === 'cancel') {
      setCanceled(true);
    }
    if (searchParams.get('upgrade') === '1') setNeedsUpgrade(true);
    if (searchParams.get('welcome') === '1') setIsWelcome(true);
  }, [searchParams]);

  const handleSubscribe = async (tier: string, interval: BillingInterval) => {
    setLoading(tier);

    const session = await getSafeSession();
    const user = session?.user;

    if (!user) {
      window.location.href = `/login?next=/pricing`;
      return;
    }

    try {
      const response = await fetch('/api/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          tier,
          interval,
          successUrl: `${window.location.origin}/dashboard?success=true`,
          cancelUrl: `${window.location.origin}/pricing?canceled=true`,
        }),
      });

      const data = await response.json();
      const { url, error } = data;

      if (!response.ok || error) {
        throw new Error(error || 'Checkout failed');
      }
      if (url) redirectToStripe(url);
    } catch (error) {
      console.error('Checkout error:', error);
      const message = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
      alert(message);
    } finally {
      setLoading(null);
    }
  };

  const promoOn = process.env.NEXT_PUBLIC_LAUNCH_PROMO_ACTIVE === '1' && isLaunchPromoOpen();

  return (
    <Layout theme="parchment">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-center mb-8">
          <NiskBuildLogo href="/landing-v2" variant="lockup" size="md" />
        </div>

        {/* Hero */}
        <div className="text-center mb-14 relative">
          <div
            className="absolute inset-0 -z-10 opacity-30 blur-3xl"
            style={{
              background: 'radial-gradient(ellipse at center, var(--primary) 0%, transparent 70%)',
            }}
          />
          <p className="text-[var(--primary)] text-sm font-medium uppercase tracking-wider mb-3">Pricing</p>
          <h1 className="text-4xl md:text-5xl font-bold text-[var(--foreground)] mb-4">
            Simple, transparent pricing
          </h1>
          <p className="text-nisk-muted max-w-2xl mx-auto text-lg">
            Start free. Scale when your client work grows. No hidden fees — cancel anytime.
          </p>
        </div>

        {promoOn && (
          <div className="theme-forge forge-grid relative mb-8 overflow-hidden rounded-2xl border border-[rgba(230,176,110,0.45)] px-5 py-6 sm:px-8 text-center shadow-[0_24px_60px_-28px_rgba(214,134,58,0.7)]">
            <span className="inline-flex items-center gap-2 rounded-full border border-[rgba(230,176,110,0.5)] bg-[rgba(230,176,110,0.12)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#f0c58a]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#f0c58a]" />
              Limited launch offer
            </span>
            <p className="mt-3 text-2xl sm:text-4xl font-extrabold tracking-tight text-[#f7ecd9]">
              <span className="text-gradient-forge">{LAUNCH_PROMO.percentOff}% off</span> your first {LAUNCH_PROMO.months} months
            </p>
            <p className="mx-auto mt-2 max-w-2xl text-sm sm:text-base text-[#cdbba2]">
              Starter, Creator and Basic on <b className="text-[#f7ecd9]">monthly billing</b>. Applied automatically at checkout
              for new customers. Ends {LAUNCH_PROMO.endLabel} or when the first {LAUNCH_PROMO.maxRedemptions} offers are taken.
            </p>
            {billingInterval === 'year' && (
              <button
                type="button"
                onClick={() => setBillingInterval('month')}
                className="mt-4 rounded-full bg-[var(--primary)] px-5 py-2 text-sm font-semibold text-white shadow-lg hover:opacity-90"
              >
                Switch to monthly to get {LAUNCH_PROMO.percentOff}% off →
              </button>
            )}
          </div>
        )}

        {(needsUpgrade || isWelcome) && (
          <div className="mb-6 p-4 rounded-xl bg-[var(--primary)]/10 border border-[var(--primary)]/30 text-sm text-center">
            <p className="text-[var(--foreground)] font-medium mb-1">Choose a plan to unlock the full app</p>
            <p className="text-nisk-muted">
              Your account is created. Pick a plan below — after payment you&apos;ll land on your dashboard with Builder, Marketplace, and exports.
            </p>
          </div>
        )}

        {canceled && (
          <div className="mb-8 p-4 rounded-xl bg-[var(--copper-primary)]/10 border border-[var(--copper-primary)]/30 text-[var(--copper-melt)] text-sm text-center">
            Checkout was canceled. Pick a plan below when you&apos;re ready.
          </div>
        )}

        <div className="flex justify-center mb-8">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-nisk-card border border-nisk">
            <button
              type="button"
              onClick={() => setBillingInterval('month')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                billingInterval === 'month'
                  ? 'bg-[var(--primary)] text-white'
                  : 'text-nisk-muted hover:text-[var(--foreground)]'
              }`}
            >
              Monthly
              {promoOn && (
                <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  billingInterval === 'month' ? 'bg-white/90 text-[#8a4a12]' : 'bg-[#e6b06e] text-[#3a2412]'
                }`}>
                  -{LAUNCH_PROMO.percentOff}%
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setBillingInterval('year')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                billingInterval === 'year'
                  ? 'bg-[var(--primary)] text-white'
                  : 'text-nisk-muted hover:text-[var(--foreground)]'
              }`}
            >
              Annual
              <span className="ml-1.5 text-xs opacity-80">Save 2 months</span>
            </button>
          </div>
        </div>

        <PricingCards
          variant="page"
          billingInterval={billingInterval}
          loadingTier={loading}
          onSubscribe={handleSubscribe}
          initialContactTier={searchParams.get('contact')}
        />

        <p className="text-center mt-8">
          <Link
            href="/pricing/compare"
            className="text-[var(--primary)] hover:underline font-medium text-sm"
          >
            See the full plan comparison →
          </Link>
        </p>

        {/* Trust row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-12">
          {[
            { icon: '📦', title: 'Own your code', desc: 'Export clean ZIP files. Host anywhere.' },
            { icon: '⚡', title: 'Live preview', desc: 'See every change instantly as you build.' },
            { icon: '🔒', title: 'No lock-in', desc: 'Cancel anytime. Your projects stay yours.' },
          ].map((item) => (
            <div key={item.title} className="bg-nisk-card border border-nisk rounded-xl p-5 text-center">
              <div className="text-2xl mb-2">{item.icon}</div>
              <h3 className="font-semibold text-[var(--foreground)] text-sm mb-1">{item.title}</h3>
              <p className="text-nisk-muted text-xs">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* FAQ */}
        <ReloadPacks />

        <div className="mt-16 pt-12 border-t border-nisk">
          <h2 className="text-2xl font-bold text-[var(--foreground)] text-center mb-8">Frequently asked questions</h2>
          <div className="max-w-3xl mx-auto space-y-3">
            {PRICING_FAQ.map((faq) => (
              <details key={faq.q} className="bg-nisk-card rounded-xl border border-nisk group">
                <summary className="cursor-pointer p-4 font-medium text-[var(--foreground)] hover:text-[var(--primary)] transition-colors list-none flex justify-between items-center">
                  {faq.q}
                  <span className="text-nisk-muted group-open:rotate-180 transition-transform">▾</span>
                </summary>
                <p className="px-4 pb-4 text-nisk-muted text-sm leading-relaxed">{faq.a}</p>
              </details>
            ))}
          </div>
        </div>

        <div className="text-center mt-12 pt-8 border-t border-nisk">
          <p className="text-nisk-muted text-sm mb-4">
            Not signed in yet?{' '}
            <Link href="/login?next=/pricing" className="text-[var(--primary)] hover:underline">
              Create a free account →
            </Link>
          </p>
          <p className="text-nisk-muted text-sm">
            Need a custom plan?{' '}
            <Link href="/landing-v2#contact" className="text-[var(--primary)] hover:underline">
              Contact us →
            </Link>
          </p>
        </div>
      </div>
    </Layout>
  );
}

export default function PricingPage() {
  return (
    <Suspense fallback={
      <Layout theme="parchment">
        <div className="flex items-center justify-center min-h-[40vh]">
          <div className="w-8 h-8 border-4 border-[var(--primary)] border-t-transparent rounded-full animate-spin" />
        </div>
      </Layout>
    }>
      <PricingContent />
    </Suspense>
  );
}
