"use client";

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { usePlatformOwner } from '@/lib/use-platform-owner';
import { getSafeSession } from '@/lib/supabaseSession';
import { openCommandPalette } from '@/lib/command-palette-events';
import { openDocsPanel } from '@/lib/docs-panel-events';
import { modKey } from '@/lib/keyboard';
import NiskBuildLogo from './NiskBuildLogo';
import NavMoreMenu from './NavMoreMenu';
import UserAccountMenu from './UserAccountMenu';
import ThemeToggle from './ThemeToggle';
import { PRIMARY_NAV, type NavItem } from '@/lib/nav-config';
import { overflowNavForAccount } from '@/lib/nav-access';
import { MARKETING_NAV } from '@/lib/landing-nav';

/** Platform-owner admin — 3-layer architecture control */
const PLATFORM_ADMIN_NAV: NavItem[] = [
  {
    href: '/admin/layer-overview',
    label: '3-Layer Dashboard',
    icon: '📊',
    description: 'Public · Firstparty · Marketplace overview',
  },
  { href: '/admin/tenants', label: 'Tenants', icon: '👥', description: 'Subscriber layer' },
  {
    href: '/admin/apps',
    label: 'Apps',
    icon: '📱',
    description: 'Vagus Planner, SuperEduc8, and app registry',
  },
  {
    href: '/admin/marketplace',
    label: 'Listings',
    icon: '🏪',
    description: 'Marketplace moderation',
  },
  {
    href: '/admin/apps/import',
    label: 'Import app',
    icon: '📥',
    description: 'Register first-party apps from manifests',
  },
  {
    href: '/admin/insights',
    label: 'Privacy & Analytics',
    icon: '📈',
    description: 'Macro demand trends — verticals, demographics, regions',
  },
  {
    href: '/admin/analytics',
    label: 'Demand Analytics',
    icon: '📊',
    description: 'Aggregate demand by category and region',
  },
  {
    href: '/admin/demand-analytics',
    label: 'Prompt categories',
    icon: '🏷️',
    description: 'Internal prompt category trends (k-anonymized)',
  },
  {
    href: '/admin/docs-manager',
    label: 'Docs manager',
    icon: '📝',
    description: 'Draft and publish in-app documentation',
  },
  {
    href: '/admin/status',
    label: 'System status',
    icon: '🟢',
    description: 'Manual Operational / Degraded / Down + incident updates',
  },
  {
    href: '/admin/custom-domains',
    label: 'Custom domains',
    icon: '🌐',
    description: 'Pending vs active customer hostnames',
  },
  {
    href: '/admin',
    label: 'Platform stats',
    icon: '📋',
    description: 'Legacy platform totals — users, builds, tiers',
  },
  {
    href: '/admin/revenue',
    label: 'Revenue',
    icon: '💰',
    description: 'MRR, churn, ARPU, feature adoption',
  },
  {
    href: '/admin/emails',
    label: 'Email hub',
    icon: '✉️',
    description: 'Lifecycle send log, templates, resend',
  },
  {
    href: '/admin/social/company',
    label: 'Company social',
    icon: '📣',
    description: 'Post as NiskBuild via Buffer personal API key',
  },
  {
    href: '/admin/churn',
    label: 'Churn risk',
    icon: '⚠️',
    description: 'Paid users inactive 14+ days — re-engagement',
  },
];

/** Logged-out visitors on app pages */
const GUEST_NAV: NavItem[] = [
  { href: '/landing-v2', label: 'Home', icon: '🏠' },
  { href: '/pricing', label: 'Pricing', icon: '💳' },
];

export interface NavBarProps {
  variant?: 'marketing' | 'app' | 'builder';
}

export default function NavBar({ variant = 'app' }: NavBarProps) {
  const pathname = usePathname();
  const [user, setUser] = useState<{ id?: string; email?: string } | null>(null);
  const [subscriptionTier, setSubscriptionTier] = useState('free');
  const [subscriptionStatus, setSubscriptionStatus] = useState('inactive');
  const [fullNavAccess, setFullNavAccess] = useState<boolean | null>(null);
  const [platformOwnerBypass, setPlatformOwnerBypass] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [profileFullName, setProfileFullName] = useState('');
  const [profileAvatarUrl, setProfileAvatarUrl] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [churnCount, setChurnCount] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    getSafeSession().then((s) => {
      setUser(s?.user ?? null);
      if (s?.user) {
        fetch('/api/subscription/status', { credentials: 'include' })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.tier) setSubscriptionTier(d.tier);
            if (d?.status) setSubscriptionStatus(d.status);
            setPhoneVerified(d?.phoneVerified === true);
            setPlatformOwnerBypass(d?.platformOwnerBypass === true);
            setFullNavAccess(d?.fullNavAccess === true);
          })
          .catch(() => {});
        fetch('/api/settings/profile', { credentials: 'include' })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            const name =
              typeof d?.profile?.full_name === 'string' ? d.profile.full_name.trim() : '';
            if (name) setProfileFullName(name);
            const av =
              typeof d?.profile?.avatar_url === 'string' ? d.profile.avatar_url.trim() : '';
            if (av) setProfileAvatarUrl(av);
          })
          .catch(() => {});
      }
    });
  }, []);

  const isPlatformOwnerNav = usePlatformOwner(user?.id ? { id: user.id } : null);

  useEffect(() => {
    if (!isPlatformOwnerNav || !user) return;
    fetch('/api/admin/churn/count', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (typeof d?.count === 'number') setChurnCount(d.count);
      })
      .catch(() => {});
  }, [isPlatformOwnerNav, user]);

  /**
   * Full nav when the subscription API says so (includes server platform-owner bypass),
   * or when the client platform-owner check already succeeded (same source as Admin menu).
   */
  const effectiveFullNav =
    fullNavAccess === true || platformOwnerBypass || isPlatformOwnerNav;

  const nav = useMemo(() => {
    if (variant === 'marketing') {
      return MARKETING_NAV.map((item) => ({
        ...item,
        icon: '',
        description: undefined,
      }));
    }

    if (!user) {
      return GUEST_NAV;
    }

    if (!effectiveFullNav) {
      return [];
    }

    return [...PRIMARY_NAV];
  }, [variant, user, effectiveFullNav]);

  const navRestricted = !!user && !effectiveFullNav;
  const homeHref = user ? (effectiveFullNav ? '/dashboard' : '/pricing') : '/landing-v2';
  const overflowNav = user
    ? overflowNavForAccount(
        {
          subscription_tier: subscriptionTier,
          subscription_status: subscriptionStatus,
          phone_verified: phoneVerified,
        },
        effectiveFullNav
      )
    : [];

  const isNavActive = (href: string) => {
    const path = href.split('#')[0];
    if (path === '/dashboard') return pathname === '/dashboard';
    if (path === '/admin/layer-overview') return pathname.startsWith('/admin');
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  const adminLinkClass = (href: string) => {
    const active = isNavActive(href);
    return `block px-4 py-2.5 text-sm transition-colors ${
      active
        ? 'text-[var(--copper-melt)] bg-[var(--copper-primary)]/10 font-semibold'
        : 'text-nisk-muted hover:text-[var(--copper-melt)] hover:bg-[var(--surface)]'
    }`;
  };

  const linkClass = (href: string) => {
    if (floating) {
      const flBase =
        'px-3.5 py-1.5 text-sm font-medium rounded-full transition-colors text-[var(--muted)] hover:text-white hover:bg-white/10';
      return mounted && !href.includes('#') && isNavActive(href)
        ? 'px-3.5 py-1.5 text-sm font-medium rounded-full bg-white/12 text-white'
        : flBase;
    }
    const base =
      'px-3 py-2 text-sm font-semibold transition-all border-2 border-transparent text-nisk-muted hover:text-[var(--copper-melt)] hover:border-[var(--copper-primary)]/40 hover:bg-[var(--surface)]';
    if (!mounted) return base;
    return isNavActive(href)
      ? 'px-3 py-2 text-sm font-semibold transition-all border-2 border-[var(--copper-primary)] bg-[var(--copper-primary)]/15 text-[var(--copper-melt)] shadow-[3px_3px_0_var(--copper-glow)]'
      : base;
  };

  /** Mobile drawer: full-width stacked rows — never reuse desktop tab borders (they wrap as overlapping chips). */
  const mobileLinkClass = (href: string) => {
    const active = mounted && isNavActive(href);
    return `block w-full rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
      active
        ? 'bg-[var(--copper-primary)]/15 text-[var(--copper-melt)]'
        : 'text-nisk-muted hover:bg-[var(--surface)] hover:text-[var(--copper-melt)]'
    }`;
  };

  const isBuilder = variant === 'builder';
  /** Public pages get the floating glass pill; signed-in app pages keep the classic bar. */
  const floating = !isBuilder;

  return (
    <header
      className={
        floating
          ? 'fixed top-3 inset-x-0 z-50 px-3 sm:px-4 pointer-events-none'
          : isBuilder
            ? 'z-50 shrink-0 relative h-12 border-b border-[var(--copper-primary)]/25 bg-[linear-gradient(180deg,#1d1710,#15100b)] shadow-[0_1px_0_rgba(212,154,92,0.08)]'
            : `z-50 shrink-0 glass-nav forge-plate brick-header-strip fixed top-0 left-0 right-0 h-16`
      }
    >
      <div
        className={
          floating
            ? 'pointer-events-auto nav-pill mx-auto max-w-6xl h-14 rounded-2xl px-3 sm:px-4 flex items-center justify-between gap-4'
            : 'h-full max-w-[1800px] mx-auto px-4 flex items-center justify-between gap-4'
        }
      >
        <NiskBuildLogo
          href={user ? homeHref : '/landing-v2'}
          variant="lockup"
          size="sm"
        />

        {!isBuilder && (
          <nav
            className="hidden lg:flex items-center gap-1 flex-nowrap"
            aria-label="Main navigation"
          >
            {nav.map((item) => (
              <Link key={item.href} href={item.href} className={linkClass(item.href)}>
                {item.label}
              </Link>
            ))}

            {user && variant !== 'marketing' && (
              <NavMoreMenu items={overflowNav} isNavActive={isNavActive} />
            )}

            {isPlatformOwnerNav && variant !== 'marketing' && (
              <div className="relative ml-1 z-[60]">
                <button
                  type="button"
                  onClick={() => setAdminOpen((v) => !v)}
                  className={`${linkClass('/admin/layer-overview')} flex items-center gap-1`}
                  aria-expanded={adminOpen}
                  aria-haspopup="true"
                >
                  Admin
                  {churnCount > 0 && (
                    <span className="ml-1 min-w-[1.25rem] px-1.5 py-0.5 rounded-full bg-red-500/90 text-white text-[10px] font-bold leading-none">
                      {churnCount > 99 ? '99+' : churnCount}
                    </span>
                  )}
                  <svg className="w-3 h-3 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                {adminOpen && (
                  <div className="absolute top-full left-0 mt-1 min-w-[220px] py-1 rounded-xl border border-nisk bg-[var(--card-bg)] shadow-xl z-50">
                    {PLATFORM_ADMIN_NAV.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={adminLinkClass(item.href)}
                        onClick={() => setAdminOpen(false)}
                      >
                        <span className="mr-2">{item.icon}</span>
                        <span className="flex-1">{item.label}</span>
                        {item.href === '/admin/churn' && churnCount > 0 && (
                          <span className="ml-2 px-1.5 py-0.5 rounded-full bg-red-500/90 text-white text-[10px] font-bold">
                            {churnCount}
                          </span>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </nav>
        )}

        {isBuilder && (
          <div className="hidden md:flex items-center gap-2 text-xs text-nisk-muted">
            <span className="px-2.5 py-1 rounded-full bg-[var(--copper-primary)]/15 border border-[var(--copper-primary)]/35 font-semibold text-[#e8c9a0]">
              Builder
            </span>
            {user && !navRestricted && (
              <NavMoreMenu items={overflowNav} isNavActive={isNavActive} />
            )}
            <span className="hidden xl:inline text-[#a89880]">⌘S save · ⌘B inspector · F fullscreen</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          {(variant === 'app' || isBuilder) && user && (
            <>
              <Link
                href="/tips"
                className="flex items-center justify-center h-9 w-9 rounded-lg border border-nisk text-nisk-muted hover:text-[var(--foreground)] hover:border-[var(--primary)]/35 hover:bg-[var(--surface-elevated)] transition-colors"
                aria-label="Open Tips"
                title="Tips"
              >
                <span className="text-base leading-none" aria-hidden>
                  💡
                </span>
              </Link>
              <button
                type="button"
                onClick={openDocsPanel}
                className="flex items-center justify-center h-9 w-9 rounded-lg border border-nisk text-nisk-muted hover:text-[var(--foreground)] hover:border-[var(--primary)]/35 hover:bg-[var(--surface-elevated)] transition-colors"
                aria-label="Open help documentation"
                title="Help & docs"
              >
                <span className="text-base font-bold leading-none">?</span>
              </button>
              {!navRestricted && (
                <>
              <button
                type="button"
                onClick={openCommandPalette}
                className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-nisk text-nisk-muted hover:text-[var(--foreground)] hover:border-[var(--primary)]/35 hover:bg-[var(--surface-elevated)] transition-colors"
                aria-label="Open command palette"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
                <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-nisk">
                  {modKey()}K
                </kbd>
              </button>
              <button
                type="button"
                onClick={openCommandPalette}
                className="sm:hidden p-2 text-nisk-muted hover:text-[var(--foreground)]"
                aria-label="Search"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </button>
                </>
              )}
            </>
          )}
          {!isBuilder && <ThemeToggle compact />}
          {variant === 'marketing' && !user && (
            <Link href="/login" className="nav-ghost hidden sm:inline-flex text-sm px-3 py-2">
              Sign In
            </Link>
          )}
          {user ? (
            <UserAccountMenu
              user={user}
              fullName={profileFullName}
              avatarUrl={profileAvatarUrl}
              subscriptionTier={subscriptionTier}
              subscriptionStatus={subscriptionStatus}
              restricted={navRestricted}
            />
          ) : variant === 'marketing' ? (
            <Link href="/login" className="nav-cta text-sm px-4 py-2">
              Get Started
            </Link>
          ) : (
            <Link href="/login" className="nav-cta text-sm px-4 py-2">
              Sign In
            </Link>
          )}
          <button
            type="button"
            className="lg:hidden p-2 text-nisk-muted hover:text-[var(--foreground)]"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Menu"
            aria-expanded={mobileOpen}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          className={
            floating
              ? 'lg:hidden pointer-events-auto nav-pill mx-auto max-w-6xl mt-2 rounded-2xl px-3 py-3 flex flex-col gap-0.5'
              : 'lg:hidden border-t border-[var(--border)] glass-nav px-4 py-3 flex flex-col gap-0.5'
          }
        >
          {navRestricted && user && variant !== 'marketing' && (
            <p className="px-3 py-2 mb-2 text-xs text-nisk-muted border-b border-[var(--border)]">
              Verify your phone or complete checkout to unlock the full app.
            </p>
          )}
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={mobileLinkClass(item.href)}
              onClick={() => setMobileOpen(false)}
            >
              {item.label}
            </Link>
          ))}
          {user && variant !== 'marketing' && (
            <>
              <p className="px-3 pt-3 pb-1 text-[10px] uppercase tracking-wider text-nisk-muted">More</p>
              {overflowNav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={mobileLinkClass(item.href)}
                  onClick={() => setMobileOpen(false)}
                >
                  {item.icon} {item.label}
                </Link>
              ))}
            </>
          )}
          {isPlatformOwnerNav && variant !== 'marketing' && (
            <>
              <p className="px-3 pt-3 pb-1 text-[10px] uppercase tracking-wider text-nisk-muted">Admin</p>
              {PLATFORM_ADMIN_NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={adminLinkClass(item.href)}
                  onClick={() => setMobileOpen(false)}
                >
                  {item.icon} {item.label}
                  {item.href === '/admin/churn' && churnCount > 0 && (
                    <span className="ml-auto px-1.5 py-0.5 rounded-full bg-red-500/90 text-white text-[10px] font-bold">
                      {churnCount}
                    </span>
                  )}
                </Link>
              ))}
            </>
          )}
        </div>
      )}
    </header>
  );
}
