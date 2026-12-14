"use client";

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabaseClient';

type Stats = {
  referral_code: string;
  signedUp: number;
  inHold: number;
  confirmed: number;
  monthsEarned: number;
  friendsPerReward: number;
  holdDays: number;
};

export default function ReferralCard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const load = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        try {
          const response = await fetch('/api/referral', { credentials: 'include' });
          if (response.ok) setStats(await response.json());
        } catch {
          /* keep empty state */
        }
      }
      setLoading(false);
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="bg-nisk-card rounded-xl border border-nisk p-6 text-center text-nisk-muted text-sm">
        Loading referral...
      </div>
    );
  }

  const code = stats?.referral_code || '';
  const perReward = stats?.friendsPerReward ?? 3;
  const holdDays = stats?.holdDays ?? 30;
  const confirmed = stats?.confirmed ?? 0;
  const inHold = stats?.inHold ?? 0;
  const signedUp = stats?.signedUp ?? 0;
  const months = stats?.monthsEarned ?? 0;
  const progress = confirmed % perReward;
  const progressPercent = (progress / perReward) * 100;
  const referralLink =
    typeof window !== 'undefined' && code ? `${window.location.origin}/?ref=${code}` : '';

  const copyToClipboard = () => {
    if (!referralLink) return;
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-nisk-card rounded-xl border border-nisk p-6">
      <h3 className="text-lg font-semibold text-white mb-2">Refer & Earn</h3>
      <p className="text-nisk-muted text-sm mb-4">
        Get <span className="text-[var(--success)] font-bold">1 free month</span> for every {perReward} friends who
        upgrade to Pro and stay {holdDays} days.
      </p>

      <div className="mb-6">
        <div className="flex justify-between text-sm text-nisk-muted mb-1">
          <span>
            Progress: {progress}/{perReward} confirmed
          </span>
          <span>
            Free months earned: {months}
          </span>
        </div>
        <div className="w-full bg-nisk-surface rounded-full h-2">
          <div
            className="bg-gradient-brand h-2 rounded-full transition-all"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <p className="text-xs text-nisk-muted mt-2">
          {signedUp} signed up · {inHold} on Pro in the {holdDays}-day check · {confirmed} confirmed
        </p>
        {months > 0 && (
          <p className="text-xs text-nisk-muted mt-1">
            Contact support to have your free month applied to your next invoice.
          </p>
        )}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          readOnly
          value={referralLink}
          placeholder="Your link will appear here"
          className="flex-1 bg-nisk border border-nisk rounded-lg p-2 text-sm text-white"
        />
        <button
          onClick={copyToClipboard}
          disabled={!referralLink}
          className="px-4 py-2 bg-gradient-brand rounded-lg text-sm font-medium text-white disabled:opacity-50"
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
    </div>
  );
}
