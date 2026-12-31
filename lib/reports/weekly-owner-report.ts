import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';

type Admin = ReturnType<typeof createAdminClient>;

export type WeeklyOwnerReport = {
  from: string;
  to: string;
  signups: number;
  signupsPrev: number;
  totalUsers: number;
  paidActive: number;
  builds: number;
  buildsPrev: number;
  activeBuilders: number;
  byTier: Record<string, number>;
  buildsByCategory: { name: string; count: number }[];
  buildsByRegion: { name: string; count: number }[];
  apps: {
    vp: { newSubs: number; canceled: number; active: number } | null;
    se8: { newSubs: number; canceled: number; active: number } | null;
  };
  emailsSent: number;
  churnRisk: number;
  suggestions: string[];
};

const DAY = 86_400_000;

async function count(q: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  const { count: c } = await q;
  return c ?? 0;
}

function top(rows: string[], n = 5): { name: string; count: number }[] {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r || 'unknown', (m.get(r || 'unknown') ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));
}

async function appSubs(admin: Admin, table: string, sinceIso: string) {
  try {
    const fp = admin.schema('firstparty');
    const [newSubs, canceled, active] = await Promise.all([
      count(fp.from(table).select('id', { count: 'exact', head: true }).gte('created_at', sinceIso)),
      count(fp.from(table).select('id', { count: 'exact', head: true }).eq('status', 'canceled').gte('updated_at', sinceIso)),
      count(fp.from(table).select('id', { count: 'exact', head: true }).in('status', ['active', 'trialing'])),
    ]);
    return { newSubs, canceled, active };
  } catch {
    return null;
  }
}

export async function buildWeeklyOwnerReport(now = new Date()): Promise<WeeklyOwnerReport> {
  const admin = createAdminClient();
  const since = new Date(now.getTime() - 7 * DAY).toISOString();
  const prev = new Date(now.getTime() - 14 * DAY).toISOString();

  const [signups, signupsPrev, totalUsers, paidActive] = await Promise.all([
    count(admin.from('profiles').select('id', { count: 'exact', head: true }).gte('created_at', since)),
    count(admin.from('profiles').select('id', { count: 'exact', head: true }).gte('created_at', prev).lt('created_at', since)),
    count(admin.from('profiles').select('id', { count: 'exact', head: true })),
    count(admin.from('profiles').select('id', { count: 'exact', head: true }).eq('subscription_status', 'active')),
  ]);

  const { data: tiers } = await admin.from('profiles').select('subscription_tier').eq('subscription_status', 'active');
  const byTier: Record<string, number> = {};
  for (const t of tiers ?? []) {
    const k = (t as { subscription_tier: string | null }).subscription_tier ?? 'free';
    byTier[k] = (byTier[k] ?? 0) + 1;
  }

  const { data: ev } = await admin
    .from('usage_events')
    .select('region, created_at, app_categories(name)')
    .gte('created_at', prev);
  const rows = (ev ?? []) as unknown as { region: string; created_at: string; app_categories: { name: string } | { name: string }[] | null }[];
  const thisWeek = rows.filter((r) => r.created_at >= since);
  const builds = thisWeek.length;
  const buildsPrev = rows.length - builds;
  const cat = (r: (typeof rows)[number]) =>
    (Array.isArray(r.app_categories) ? r.app_categories[0]?.name : r.app_categories?.name) ?? 'Other';

  const activeBuilders = await count(
    admin.from('profiles').select('id', { count: 'exact', head: true }).gte('last_build_at', since)
  );

  const [vp, se8, emailsSent] = await Promise.all([
    appSubs(admin, 'vp_subscriptions', since),
    appSubs(admin, 'se8_subscriptions', since),
    count(admin.from('email_sends').select('id', { count: 'exact', head: true }).gte('created_at', since)),
  ]);

  const churnRisk = await count(
    admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('subscription_status', 'active')
      .lt('last_build_at', new Date(now.getTime() - 14 * DAY).toISOString())
  );

  const suggestions: string[] = [];
  if (signups === 0) suggestions.push('No new sign-ups this week. Post on the planned platforms and check the landing page call to action.');
  else if (signups < signupsPrev) suggestions.push(`Sign-ups fell from ${signupsPrev} to ${signups}. Compare which channel brought last week's users.`);
  if (signups > 0 && builds === 0) suggestions.push('People signed up but nobody built anything. Check the first-build experience and the welcome email.');
  if (churnRisk > 0) suggestions.push(`${churnRisk} paying user(s) have not built for 14+ days. Send a personal check-in before they cancel.`);
  if (vp && vp.canceled > 0) suggestions.push(`${vp.canceled} Vagus Planner cancellation(s) this week. Ask why.`);
  if (se8 && se8.canceled > 0) suggestions.push(`${se8.canceled} SuperEduc8 cancellation(s) this week. Ask why.`);
  if (suggestions.length === 0) suggestions.push('Steady week. Keep posting on schedule and look at which categories grew.');

  return {
    from: since, to: now.toISOString(), signups, signupsPrev, totalUsers, paidActive,
    builds, buildsPrev, activeBuilders, byTier,
    buildsByCategory: top(thisWeek.map(cat)),
    buildsByRegion: top(thisWeek.map((r) => r.region)),
    apps: { vp, se8 }, emailsSent, churnRisk, suggestions,
  };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const delta = (a: number, b: number) => (a === b ? 'same as last week' : `${a > b ? '+' : ''}${a - b} vs last week`);

export function weeklyOwnerReportHtml(r: WeeklyOwnerReport): string {
  const d = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const tile = (n: number | string, l: string, s = '') =>
    `<td style="background:#f4f1ea;border-radius:8px;padding:12px;text-align:center"><div style="font-size:26px;font-weight:700">${n}</div><div style="font-size:12px">${esc(l)}</div><div style="font-size:11px;color:#777">${esc(s)}</div></td>`;
  const list = (rows: { name: string; count: number }[]) =>
    rows.length ? rows.map((x) => `<tr><td style="padding:4px 0;border-bottom:1px solid #eee">${esc(x.name)}</td><td align="right">${x.count}</td></tr>`).join('') : '<tr><td>Nothing this week.</td></tr>';
  const app = (n: string, a: WeeklyOwnerReport['apps']['vp']) =>
    a ? `<tr><td>${n}</td><td align="right">+${a.newSubs} new · ${a.canceled} cancelled · ${a.active} active</td></tr>` : `<tr><td>${n}</td><td align="right">no data</td></tr>`;
  const tiers = Object.entries(r.byTier).map(([name, count]) => ({ name, count }));
  return `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#1a1a1a">
<div style="background:#111827;color:#fff;padding:18px 22px;border-radius:10px 10px 0 0"><div style="font-size:12px;opacity:.7">NiskBuild</div><div style="font-size:20px;font-weight:700">Weekly owner report</div></div>
<div style="padding:18px 22px;border:1px solid #eee">
<p style="color:#555">Week ${d(r.from)} to ${d(r.to)}</p>
<table width="100%" cellspacing="8"><tr>${tile(r.signups, 'New sign-ups', delta(r.signups, r.signupsPrev))}${tile(r.builds, 'Builds', delta(r.builds, r.buildsPrev))}${tile(r.activeBuilders, 'Active builders')}${tile(r.paidActive, 'Paying users', `of ${r.totalUsers} total`)}</tr></table>
<h3>What I suggest this week</h3><ol>${r.suggestions.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
<h3>Apps: subscriptions</h3><table width="100%">${app('Vagus Planner', r.apps.vp)}${app('SuperEduc8', r.apps.se8)}</table>
<h3>Paying users by plan</h3><table width="100%">${list(tiers)}</table>
<h3>What people build (categories)</h3><table width="100%">${list(r.buildsByCategory)}</table>
<h3>Where builds come from (regions)</h3><table width="100%">${list(r.buildsByRegion)}</table>
<h3>Emails sent by the platform</h3><p>${r.emailsSent}</p>
<p style="color:#888;font-size:12px">Visitor traffic and page time are in PostHog. Only consenting visitors are counted there.</p>
</div></div>`;
}
