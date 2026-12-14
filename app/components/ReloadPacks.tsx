"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { packsForTier, PACK_ID_TO_BOOST } from '@/lib/reload-packs';
import { redirectToStripe } from '@/lib/checkout-redirect';

export default function ReloadPacks({ tier: tierProp }: { tier?: string }) {
  const [tier, setTier] = useState<string | null>(tierProp ?? null);
  const [loading, setLoading] = useState<string | null>(null);

  useEffect(() => {
    if (tierProp) {
      setTier(tierProp);
      return;
    }
    fetch('/api/billing/summary', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setTier(d?.tier || 'free'))
      .catch(() => setTier('free'));
  }, [tierProp]);

  const inFlightRef = useRef(false);

  const buyPack = async (packId: string) => {
    if (inFlightRef.current || loading) return;
    inFlightRef.current = true;
    setLoading(packId);
    try {
      const boostType = PACK_ID_TO_BOOST[packId];
      const res = await fetch('/api/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ isReload: true, boostType, packId }),
      });
      const data = await res.json();
      if (data.url) {
        redirectToStripe(data.url);
        return;
      }
      alert(data.error || 'Checkout failed');
    } catch {
      alert('Checkout failed');
    } finally {
      inFlightRef.current = false;
      setLoading(null);
    }
  };

  if (tier === null) return null;
  const packs = packsForTier(tier);
  const isPro = tier === 'pro';

  if (packs.length === 0) {
    return (
      <div className="mt-16 max-w-2xl mx-auto text-center bg-nisk-card border border-nisk rounded-xl p-6">
        <h2 className="text-xl font-bold text-[var(--foreground)] mb-2">Need more credits?</h2>
        <p className="text-nisk-muted text-sm mb-4">
          Move up a plan for a bigger monthly credit allowance and more features. Top-up packs are available on Pro Worker and Agency plans and above.
        </p>
        <Link href="/pricing" className="btn-primary inline-block px-5 py-2 rounded-lg text-sm font-medium">
          See plans
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-16">
      <h2 className="text-2xl font-bold text-white text-center mb-2">Credit reload packs</h2>
      <p className="text-nisk-muted text-center text-sm mb-8 max-w-xl mx-auto">
        {isPro
          ? 'Just need a few more credits to finish a project? Add a one-off top-up without changing plan.'
          : 'Top up anytime with a one-off pack. Credits are added instantly.'}
      </p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 max-w-5xl mx-auto justify-center">
        {packs.map((pack) => (
          <div
            key={pack.id}
            className="bg-nisk-card border border-nisk rounded-xl p-5 flex flex-col hover:border-[var(--accent-cyan)]/50 transition-all"
          >
            <h3 className="font-semibold text-white">{pack.name}</h3>
            <p className="text-2xl font-bold text-white mt-2">
              ${pack.priceUsd}
              <span className="text-xs text-nisk-muted font-normal ml-1">
                / {pack.credits} credits
              </span>
            </p>
            <p className="text-xs text-nisk-muted mt-2 flex-1">
              {pack.pricePerCredit}/credit — {pack.description}
            </p>
            <button
              type="button"
              onClick={() => buyPack(pack.id)}
              disabled={loading !== null}
              className="btn-secondary mt-4 w-full py-2 rounded-lg text-sm font-medium disabled:opacity-50"
            >
              {loading === pack.id ? 'Redirecting...' : 'Buy pack'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
