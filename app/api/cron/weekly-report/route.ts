import { NextRequest, NextResponse } from 'next/server';
import { buildWeeklyOwnerReport, weeklyOwnerReportHtml } from '@/lib/reports/weekly-owner-report';
import { sendEmail } from '@/lib/send-email';

const OWNER = process.env.WEEKLY_REPORT_TO?.trim() || 'sofiane.kemih@gmail.com';

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET || process.env.VP_CRON_SECRET;
  if (!secret) return false;
  return (
    request.headers.get('authorization') === `Bearer ${secret}` ||
    request.headers.get('x-cron-secret') === secret
  );
}

/**
 * Monday 08:00 Paris. Sends ONLY to the owner, and ONLY when WEEKLY_REPORT_ENABLED=1.
 * ?test=1 sends one test now regardless of the switch. ?preview=1 returns the HTML and sends nothing.
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const url = new URL(request.url);
  const test = url.searchParams.get('test') === '1';
  const preview = url.searchParams.get('preview') === '1';

  const parisHour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Europe/Paris' }).format(new Date())
  );
  if (!test && !preview) {
    if (process.env.WEEKLY_REPORT_ENABLED !== '1') return NextResponse.json({ ok: true, skipped: 'switch off' });
    if (parisHour !== 8) return NextResponse.json({ ok: true, skipped: 'not 08:00 Paris' });
  }

  try {
    const html = weeklyOwnerReportHtml(await buildWeeklyOwnerReport());
    if (preview) return new NextResponse(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    const res = await sendEmail({ to: OWNER, subject: `${test ? 'TEST - ' : ''}NiskBuild weekly owner report`, html });
    return NextResponse.json({ ok: res.ok, error: res.error });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Report failed' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
