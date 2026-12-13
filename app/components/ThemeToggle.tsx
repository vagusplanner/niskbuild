"use client";

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { isParchmentPath } from '@/lib/theme';

const KEY = 'nb:appearance';

/** Switches the app between the dark forge look and the off-white (parchment) look. */
export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [parchment, setParchment] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setParchment(document.documentElement.getAttribute('data-appearance') === 'parchment');
  }, [pathname]);

  if (!isParchmentPath(pathname || '/')) return null;

  const toggle = () => {
    const next = !parchment;
    setParchment(next);
    try {
      if (next) {
        document.documentElement.setAttribute('data-appearance', 'parchment');
        localStorage.setItem(KEY, 'parchment');
      } else {
        document.documentElement.removeAttribute('data-appearance');
        localStorage.setItem(KEY, 'dark');
      }
    } catch {
      /* storage blocked: the switch still works for this visit */
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={parchment}
      aria-label={parchment ? 'Switch to dark mode' : 'Switch to off-white mode'}
      title={parchment ? 'Dark mode' : 'Off-white mode'}
      className={`flex items-center justify-center rounded-lg border border-nisk text-nisk-muted hover:text-[var(--foreground)] hover:border-[var(--copper-primary)]/50 hover:bg-[var(--surface-elevated)] transition-colors ${
        compact ? 'h-9 w-9' : 'px-3 py-2 gap-2 text-sm'
      }`}
    >
      <span aria-hidden className="text-base leading-none">
        {parchment ? '🌙' : '☀️'}
      </span>
      {!compact && <span>{parchment ? 'Dark' : 'Off-white'}</span>}
    </button>
  );
}
