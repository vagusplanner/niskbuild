'use client';

import { useEffect } from 'react';
import { supabase } from '@/lib/supabaseClient';

const STORAGE_KEY = 'nb:ref';

/**
 * Remembers ?ref=CODE from the landing link, then — once the visitor is signed in
 * (new account) — claims the referral once. The server decides whether it counts.
 */
export default function ReferralCapture() {
  useEffect(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('ref');
      if (fromUrl && /^[A-Za-z0-9_-]{4,40}$/.test(fromUrl)) {
        localStorage.setItem(STORAGE_KEY, fromUrl);
      }
    } catch {
      /* storage unavailable */
    }

    let cancelled = false;
    const claim = async () => {
      let code: string | null = null;
      try {
        code = localStorage.getItem(STORAGE_KEY);
      } catch {
        return;
      }
      if (!code) return;
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session?.user) return;
      try {
        const res = await fetch('/api/referral', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ referrerCode: code }),
        });
        // Done (claimed, already claimed, or rejected for good) → don't retry every page.
        if (res.ok || res.status === 400) localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* retry next page load */
      }
    };
    void claim();
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
