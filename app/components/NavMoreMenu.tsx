"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { NavItem } from '@/lib/nav-config';

interface NavMoreMenuProps {
  items: NavItem[];
  isNavActive: (href: string) => boolean;
}

/**
 * "More" dropdown that sits with the main links (replaces the small chevron
 * that used to hang off the logo). Keeps the logo clean and puts every
 * secondary page one click away, on landing and in the app alike.
 */
export default function NavMoreMenu({ items, isNavActive }: NavMoreMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (items.length === 0) return null;
  const active = items.some((i) => isNavActive(i.href));

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex items-center gap-1 px-3.5 py-1.5 text-sm font-medium rounded-full transition-colors ${
          active || open
            ? 'bg-white/12 text-white'
            : 'text-[var(--muted)] hover:text-white hover:bg-white/10'
        }`}
      >
        More
        <svg
          className={`h-3 w-3 opacity-70 transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-1/2 top-full z-[70] mt-3 w-[min(92vw,420px)] -translate-x-1/2 rounded-2xl border border-[rgba(212,154,92,0.3)] bg-[#17120d] p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)]"
        >
          <div className="grid grid-cols-2 gap-1">
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                role="menuitem"
                onClick={() => setOpen(false)}
                className={`flex items-start gap-2.5 rounded-xl px-3 py-2.5 transition-colors ${
                  isNavActive(item.href)
                    ? 'bg-[var(--copper-primary)]/20 text-[#f7ecd9]'
                    : 'text-[#cdbba2] hover:bg-white/8 hover:text-[#f7ecd9]'
                }`}
              >
                <span className="mt-0.5 text-base leading-none" aria-hidden>
                  {item.icon}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold leading-tight">{item.label}</span>
                  {item.description && (
                    <span className="mt-0.5 block text-[11px] leading-snug text-[#9d8d76]">
                      {item.description}
                    </span>
                  )}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
