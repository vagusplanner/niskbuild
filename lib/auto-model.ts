import {
  GENERATION_MODELS,
  canSelectGenerationModel,
  getGenerationModel,
  type GenerationModel,
  type GenerationModelId,
} from '@/lib/generation-models';

const STORAGE_KEY = 'nb:auto-model';
const listeners = new Set<() => void>();

/** "Auto" is a per-browser preference: NiskBuild picks the model for each prompt. */
export function getAutoModelEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAutoModelEnabled(on: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? '1' : '0');
  } catch {
    /* storage unavailable: preference lives for this tab only */
  }
  listeners.forEach((l) => l());
}

export function subscribeAutoModel(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) cb();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

export type AutoPick = {
  id: GenerationModelId;
  model: GenerationModel;
  /** One plain sentence shown in the activity feed. */
  reason: string;
};

const COMPLEX_HINTS =
  /\b(backend|database|auth(entication)?|login|dashboard|admin|api|stripe|payments?|checkout|supabase|realtime|real-time|multi-?page|react|crud|inventory|booking system|saas|marketplace|chat ?app|game)\b/gi;
const DESIGN_HINTS =
  /\b(landing|portfolio|beautiful|modern|animation|animated|elegant|luxury|brand|hero|gallery|restaurant|cafe|coffee|shop|salon|clinic|studio)\b/gi;

/**
 * Pick the best model we can afford for this prompt.
 * Simple/design prompts go to fast low-cost models; complex multi-feature apps
 * go to the strongest model the plan and remaining credits allow.
 */
export function pickAutoModel(
  prompt: string,
  ctx: {
    fullApp: boolean;
    tier: string | null | undefined;
    bypass?: boolean;
    creditsRemaining: number;
  }
): AutoPick {
  const words = prompt.trim().split(/\s+/).filter(Boolean).length;
  const complexHits = (prompt.match(COMPLEX_HINTS) ?? []).length;
  const designHits = (prompt.match(DESIGN_HINTS) ?? []).length;
  const score =
    (ctx.fullApp ? 3 : 0) + Math.min(complexHits, 3) + (words > 60 ? 1 : 0) + (words > 140 ? 1 : 0);

  // Preference order per intent (first affordable + allowed wins).
  let order: GenerationModelId[];
  let why: string;
  if (score >= 4) {
    order = ['claude-sonnet-5', 'gpt-5.6-terra', 'gemini-3.1-pro', 'grok-4.7', 'claude-haiku-4.5', 'gemini-3-flash', 'grok-4.3', 'deepseek-flash'];
    why = 'a larger multi-feature app, so it needs the strongest model your credits allow';
  } else if (score >= 2 || words > 30) {
    order = ['grok-4.7', 'claude-haiku-4.5', 'gemini-3-flash', 'grok-4.3', 'deepseek-flash'];
    why = 'a medium build with several sections';
  } else if (designHits > 0) {
    order = ['grok-4.3', 'gemini-3-flash', 'deepseek-flash'];
    why = 'a design-led single page, where speed and low cost work well';
  } else {
    order = ['deepseek-flash', 'grok-4.3', 'gemini-3-flash'];
    why = 'a simple page, so the cheapest fast model is enough';
  }

  const allowed = (m: GenerationModel) =>
    canSelectGenerationModel(m, ctx.tier, ctx.bypass) && m.creditCost <= ctx.creditsRemaining;

  for (const id of order) {
    const m = getGenerationModel(id);
    if (m.id === id && allowed(m)) {
      return { id, model: m, reason: `Auto picked ${m.label} (${m.creditCost} cr): ${why}.` };
    }
  }

  // Nothing affordable: fall back to the cheapest selectable model.
  const cheapest = [...GENERATION_MODELS]
    .filter((m) => canSelectGenerationModel(m, ctx.tier, ctx.bypass))
    .sort((a, b) => a.creditCost - b.creditCost)[0];
  return {
    id: cheapest.id,
    model: cheapest,
    reason: `Auto picked ${cheapest.label} (${cheapest.creditCost} cr): the lowest-cost model, since credits are running low.`,
  };
}
