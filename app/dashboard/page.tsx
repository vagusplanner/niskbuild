"use client";

import { Suspense, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { getSafeSession } from '@/lib/supabaseSession';
import { hasPaidTier } from '@/lib/access';
import Layout from '@/app/components/Layout';

interface Project {
  id: string;
  title: string;
  prompt: string;
  generated_code: string;
  created_at: string;
}

interface BillingSummary {
  creditsRemaining: number;
  creditsAllowance: number;
  daysUntilReset: number | null;
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function projectIcon(title: string): string {
  const t = title.toLowerCase();
  if (t.includes('game')) return '🎮';
  if (t.includes('shop') || t.includes('store')) return '🛒';
  if (t.includes('dashboard')) return '📊';
  if (t.includes('portfolio')) return '🖼';
  return '⚡';
}

type CheckoutBanner = {
  kind: 'confirming' | 'success' | 'pending';
  text: string;
} | null;

type SsoBanner = {
  kind: 'success' | 'warn' | 'info';
  text: string;
} | null;

function DashboardContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [billing, setBilling] = useState<BillingSummary | null>(null);
  const [deployedCount, setDeployedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [checkoutBanner, setCheckoutBanner] = useState<CheckoutBanner>(null);
  const [ssoBanner, setSsoBanner] = useState<SsoBanner>(null);

  const loadDashboardData = useCallback(async (sessionUser: { id: string; email?: string }) => {
    setUser(sessionUser);

    const [projectsResult, billingData, previewsData] = await Promise.all([
      fetch('/api/projects', { credentials: 'include' }).then(async (r) => {
        if (!r.ok) return { ok: false as const };
        const data = await r.json();
        return { ok: true as const, projects: (data.projects || []) as Project[] };
      }),
      fetch('/api/billing/summary', { credentials: 'include' }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch('/api/previews', { credentials: 'include' }).then((r) =>
        r.ok ? r.json() : null
      ),
    ]);

    if (!projectsResult.ok) {
      setProjectsError("Couldn't load your projects. Try refreshing the page.");
    } else {
      setProjectsError(null);
      setProjects(projectsResult.projects);
    }

    if (billingData) {
      setBilling({
        creditsRemaining: billingData.creditsRemaining ?? 0,
        creditsAllowance: billingData.creditsAllowance ?? 0,
        daysUntilReset: billingData.daysUntilReset ?? null,
      });
    }
    setDeployedCount(previewsData?.active ?? 0);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const session = await getSafeSession();
      if (cancelled) return;
      if (!session?.user) {
        router.replace('/login?next=/dashboard');
        return;
      }
      await loadDashboardData(session.user);
    })();

    return () => {
      cancelled = true;
    };
  }, [router, loadDashboardData]);

  useEffect(() => {
    if (!user) return;

    const refreshOnFocus = () => {
      if (document.visibilityState === 'visible') {
        void loadDashboardData(user);
      }
    };

    document.addEventListener('visibilitychange', refreshOnFocus);
    return () => document.removeEventListener('visibilitychange', refreshOnFocus);
  }, [user, loadDashboardData]);

  useEffect(() => {
    const notice = searchParams.get('sso_notice');
    if (!notice) return;

    const orgName = searchParams.get('sso_org')?.trim() || 'your organization';
    if (notice === 'no_invite') {
      setSsoBanner({
        kind: 'warn',
        text:
          orgName !== 'your organization'
            ? `Your organization (${orgName}) uses SSO, but you haven't been invited yet — contact your org admin.`
            : "Your organization uses SSO, but you haven't been invited yet — contact your org admin.",
      });
    } else if (notice === 'joined') {
      setSsoBanner({
        kind: 'success',
        text: `You're in — your invite to ${orgName} is complete.`,
      });
    } else if (notice === 'duplicate_account') {
      setSsoBanner({
        kind: 'info',
        text: 'You already have a NiskBuild account with this email (Google or password). SSO creates a separate login identity. Contact support to link or migrate — we do not merge accounts automatically.',
      });
    }

    router.replace('/dashboard');
  }, [searchParams, router]);

  useEffect(() => {
    if (searchParams.get('success') !== 'true') return;

    let cancelled = false;
    setCheckoutBanner({ kind: 'confirming', text: 'Confirming your payment…' });

    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    (async () => {
      for (let attempt = 0; attempt < 20 && !cancelled; attempt++) {
        if (attempt > 0) await sleep(1500);
        try {
          const res = await fetch('/api/billing/summary', { credentials: 'include' });
          if (!res.ok) continue;
          const data = await res.json();
          const paid =
            hasPaidTier(data.tier) &&
            (data.status === 'active' || data.status === 'past_due');
          if (paid) {
            setBilling({
              creditsRemaining: data.creditsRemaining ?? 0,
              creditsAllowance: data.creditsAllowance ?? 0,
              daysUntilReset: data.daysUntilReset ?? null,
            });
            setCheckoutBanner({
              kind: 'success',
              text: `Payment successful! You're on ${data.tierLabel || data.tier}. Check your inbox for a confirmation email.`,
            });
            router.replace('/dashboard');
            return;
          }
        } catch {
          // retry until timeout
        }
      }
      if (!cancelled) {
        setCheckoutBanner({
          kind: 'pending',
          text: 'Payment received. Your plan may take a minute to activate — refresh this page or open Settings → Billing.',
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, router]);

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-8 h-8 border-4 border-[var(--copper-primary)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const generationsUsed = billing
    ? Math.max(0, billing.creditsAllowance - billing.creditsRemaining)
    : 0;
  const generationLimit = billing?.creditsAllowance ?? 0;

  return (
    <div className="max-w-5xl mx-auto py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-[var(--foreground)]">Dashboard</h1>
        <p className="text-nisk-muted text-sm mt-1">{user.email}</p>
        {checkoutBanner && (
          <p
            className={`mt-3 text-sm rounded-lg px-4 py-2 border ${
              checkoutBanner.kind === 'success'
                ? 'text-[var(--success)] bg-[var(--success)]/10 border-[var(--success)]/30'
                : checkoutBanner.kind === 'pending'
                  ? 'text-[var(--copper-melt)] bg-[var(--copper-primary)]/10 border-[var(--copper-primary)]/30'
                  : 'text-nisk-muted bg-[var(--surface)] border-[var(--border)]'
            }`}
          >
            {checkoutBanner.text}
          </p>
        )}
        {ssoBanner && (
          <p
            className={`mt-3 text-sm rounded-lg px-4 py-2 border ${
              ssoBanner.kind === 'success'
                ? 'text-[var(--success)] bg-[var(--success)]/10 border-[var(--success)]/30'
                : ssoBanner.kind === 'warn'
                  ? 'text-[var(--copper-melt)] bg-[var(--copper-primary)]/10 border-[var(--copper-primary)]/30'
                  : 'text-nisk-muted bg-[var(--surface)] border-[var(--border)]'
            }`}
          >
            {ssoBanner.text}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
        <div className="rounded-2xl border border-[var(--copper-primary)]/20 bg-gradient-to-b from-[var(--copper-primary)]/10 to-[var(--code-bg)] p-4 shadow-sm">
          <p className="text-[10px] uppercase tracking-wider text-nisk-muted">AI generations</p>
          <p className="text-xl font-bold text-[var(--code-keyword)] mt-1">
            {generationsUsed}
            <span className="text-sm font-normal text-nisk-muted">
              {generationLimit > 0 ? ` / ${generationLimit}` : ''}
            </span>
          </p>
          <p className="text-[10px] text-nisk-muted mt-1">This billing period</p>
        </div>
        <div className="rounded-2xl border border-[var(--copper-primary)]/20 bg-gradient-to-b from-[var(--copper-primary)]/10 to-[var(--code-bg)] p-4 shadow-sm">
          <p className="text-[10px] uppercase tracking-wider text-nisk-muted">Active projects</p>
          <p className="text-xl font-bold text-[var(--foreground)] mt-1">{projects.length}</p>
        </div>
        <div className="rounded-2xl border border-[var(--copper-primary)]/20 bg-gradient-to-b from-[var(--copper-primary)]/10 to-[var(--code-bg)] p-4 shadow-sm">
          <p className="text-[10px] uppercase tracking-wider text-nisk-muted">Deployed</p>
          <p className="text-xl font-bold text-[var(--foreground)] mt-1">{deployedCount}</p>
          <p className="text-[10px] text-nisk-muted mt-1">Live preview links</p>
        </div>
        <div className="rounded-2xl border border-[var(--copper-primary)]/20 bg-gradient-to-b from-[var(--copper-primary)]/10 to-[var(--code-bg)] p-4 shadow-sm">
          <p className="text-[10px] uppercase tracking-wider text-nisk-muted">Plan resets</p>
          <p className="text-xl font-bold text-[var(--copper-melt)] mt-1">
            {billing?.daysUntilReset != null ? `${billing.daysUntilReset}d` : '—'}
          </p>
        </div>
      </div>

      <hr className="brick-divider" aria-hidden="true" />

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-[var(--foreground)]">Your projects</h2>
        <Link href="/builder" className="btn-primary px-3 py-1.5 rounded-lg text-xs">
          + New in Builder
        </Link>
      </div>

      {loading ? (
        <p className="text-nisk-muted text-sm">Loading…</p>
      ) : projectsError ? (
        <div className="rounded-xl border border-[var(--error)]/30 bg-[var(--error)]/10 px-4 py-3 text-sm text-[var(--error)]">
          {projectsError}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.length === 0 && (
            <div className="brick-card-top rounded-xl border border-[var(--border)] bg-[var(--card-bg)] p-5 sm:col-span-2 lg:col-span-3">
              <p className="text-sm font-semibold text-[var(--foreground)]">Create your first app</p>
              <p className="text-xs text-nisk-muted mt-1">
                Start with a plain-English prompt — NiskBuild will generate working code and a live preview.
              </p>
              <div className="mt-4">
                <Link href="/builder" className="btn-primary px-4 py-2 rounded-lg text-sm inline-flex">
                  Open Builder →
                </Link>
              </div>
            </div>
          )}
          {projects.map((project) => {
            const isLive = project.generated_code?.trim().length > 100;
            return (
              <Link
                key={project.id}
                href="/builder"
                onClick={() => localStorage.setItem('niskbuild_load_project_id', project.id)}
                className="group rounded-2xl border border-[var(--border)] bg-[var(--card-bg)] p-4 hover:border-[var(--copper-primary)]/50 hover:-translate-y-0.5 hover:shadow-lg transition-all"
              >
                <div className="flex items-start gap-3">
                  <span className="text-2xl">{projectIcon(project.title)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-[var(--foreground)] truncate group-hover:text-[var(--copper-melt)]">
                      {project.title || 'Untitled'}
                    </p>
                    <p className="text-[10px] text-nisk-muted mt-1">
                      Edited {relativeTime(project.created_at)}
                    </p>
                    <span
                      className={`inline-block mt-2 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                        isLive
                          ? 'border-[var(--success)]/40 text-[var(--success)] bg-[var(--success)]/10'
                          : 'border-[var(--border)] text-nisk-muted bg-[var(--code-bg)]'
                      }`}
                    >
                      {isLive ? 'Live' : 'Draft'}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}

          <Link
            href="/marketplace"
            className="brick-card-top flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[var(--border)] p-6 text-center hover:border-[var(--copper-primary)]/50 transition-all min-h-[120px]"
          >
            <span className="text-2xl mb-2">🏪</span>
            <p className="text-sm font-medium text-[var(--copper-melt)]">Start from marketplace</p>
            <p className="text-[10px] text-nisk-muted mt-1">Clone a template into your projects</p>
          </Link>
        </div>
      )}

      <div className="mt-8 flex flex-wrap gap-3 text-xs">
        <Link href="/projects" className="text-nisk-muted hover:text-[var(--copper-melt)]">
          All projects →
        </Link>
        <Link href="/deployments" className="text-nisk-muted hover:text-[var(--copper-melt)]">
          Deployments →
        </Link>
        <Link href="/dashboard/settings" className="text-nisk-muted hover:text-[var(--copper-melt)]">
          Settings →
        </Link>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Layout showFooter={false}>
      <Suspense
        fallback={
          <div className="flex items-center justify-center min-h-[50vh]">
            <div className="w-8 h-8 border-4 border-[var(--copper-primary)] border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <DashboardContent />
      </Suspense>
    </Layout>
  );
}
