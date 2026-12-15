import { NextRequest, NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/api-error';
import { guardApiRequest } from '@/lib/api-auth';
import { GROQ_CODE_MODEL, getGroqClient } from '@/lib/groq-client';
import { computeSeoScore } from '@/lib/seo-score';
import type { SeoAiSuggestion } from '@/lib/seo-types';
import { canGenerateSeoAi, resolveProductGatingBypass } from '@/lib/tier-access-server';
import { createAdminClient } from '@/lib/supabase/admin';

async function getProfile(userId: string) {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from('profiles')
    .select('subscription_tier, subscription_status')
    .eq('id', userId)
    .single();
  return data;
}

export async function POST(request: NextRequest) {
  const guard = await guardApiRequest(request, { rateLimit: 15 });
  if (!guard.ok) return guard.response;

  const userId = guard.user!.id;

  try {
    const profile = await getProfile(userId);
    const ownerBypass = await resolveProductGatingBypass(userId);
    if (!canGenerateSeoAi(profile?.subscription_tier, profile?.subscription_status, ownerBypass)) {
      return NextResponse.json(
        { error: 'AI SEO generation requires an active Pro plan or above.', upgrade: true },
        { status: 403 }
      );
    }

    const { prompt, pageContent, blueprint } = await request.json();
    const groq = getGroqClient();
    if (!groq) {
      return NextResponse.json({ error: 'AI service unavailable' }, { status: 503 });
    }

    const systemPrompt = `You are an SEO expert. Return ONLY valid JSON with keys: title (max 60 chars), metaDescription (max 160 chars), focusKeyword, ogTitle, ogDescription, suggestedSchema (JSON-LD object with @context and @type). No markdown.`;

    const userPrompt = `App description: ${prompt || 'Web app'}
Blueprint: ${blueprint ? JSON.stringify(blueprint).slice(0, 2000) : 'none'}
Page content excerpt: ${String(pageContent || '').slice(0, 3000)}

Generate optimised SEO metadata. Make it compelling and keyword-rich.`;

    const completion = await groq.chat.completions.create({
      model: GROQ_CODE_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.4,
      // Reasoning model: hidden "thinking" tokens count against this budget, so keep it generous.
      max_tokens: 4000,
      ...({ reasoning_effort: 'low' } as Record<string, unknown>),
    });

    const rawFull = completion.choices[0]?.message?.content?.trim() || '';
    // Reasoning models may wrap output in <think>…</think> and/or ``` fences.
    const raw = rawFull
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/```(?:json)?/gi, '')
      .trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    let parsed: SeoAiSuggestion | null = null;
    if (jsonMatch) {
      try {
        parsed = JSON.parse(jsonMatch[0]) as SeoAiSuggestion;
      } catch {
        parsed = null;
      }
    }
    if (!parsed) {
      console.error('[seo/generate] unusable AI output', {
        finish: completion.choices[0]?.finish_reason,
        length: rawFull.length,
        head: rawFull.slice(0, 200),
      });
      return NextResponse.json(
        { error: 'The AI could not produce SEO data this time. Please try again.' },
        { status: 502 }
      );
    }
    // Models sometimes overshoot the limits we ask for.
    const clamp = (v: unknown, max: number) => {
      const t = typeof v === 'string' ? v.trim() : '';
      if (t.length <= max) return t;
      const cut = t.slice(0, max - 1);
      return cut.slice(0, cut.lastIndexOf(' ') > max * 0.6 ? cut.lastIndexOf(' ') : max - 1).trimEnd() + '…';
    };
    parsed.title = clamp(parsed.title, 60);
    parsed.metaDescription = clamp(parsed.metaDescription, 160);
    const score = computeSeoScore({
      title: parsed.title || '',
      metaDescription: parsed.metaDescription || '',
      focusKeyword: parsed.focusKeyword || '',
      ogImageUrl: '',
      schemaJson: parsed.suggestedSchema || null,
    }).total;

    return NextResponse.json({
      suggestion: parsed,
      seoScore: score,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
