/**
 * Top-up rules (decided 14 Dec 2026):
 *  - Starter / Creator / Basic: no packs (packs would be cheaper per credit than their plan) → upgrade to next plan.
 *  - Pro Worker (~$0.215/cr): one Pro top-up pack priced ABOVE its plan rate ($0.24/cr).
 *  - Agency and above (≤ $0.120/cr): the four standard packs ($0.125–$0.150/cr), always dearer than the plan.
 */
const AGENCY_AND_ABOVE = ['agency', 'scale', 'white_label', 'team_enterprise', 'sovereign'] as const;

export const RELOAD_PACKS = [
  {
    id: 'pro_topup',
    name: 'Pro Top-up',
    credits: 150,
    priceUsd: 36,
    pricePerCredit: '$0.240',
    description: 'Finish your project without upgrading',
    tiers: ['pro'] as readonly string[],
  },
  {
    id: 'boost_100',
    name: 'Light Boost',
    credits: 100,
    priceUsd: 15,
    pricePerCredit: '$0.150',
    description: 'Light top-up for a quick finish',
    tiers: AGENCY_AND_ABOVE as readonly string[],
  },
  {
    id: 'boost_250',
    name: 'Mid Boost',
    credits: 250,
    priceUsd: 35,
    pricePerCredit: '$0.140',
    description: 'Mid-month refill',
    tiers: AGENCY_AND_ABOVE as readonly string[],
  },
  {
    id: 'boost_500',
    name: 'Sprint Boost',
    credits: 500,
    priceUsd: 65,
    pricePerCredit: '$0.130',
    description: 'Sprint pack for busy weeks',
    tiers: AGENCY_AND_ABOVE as readonly string[],
  },
  {
    id: 'boost_1000',
    name: 'Power Boost',
    credits: 1000,
    priceUsd: 125,
    pricePerCredit: '$0.125',
    description: 'Large burst for heavy weeks',
    tiers: AGENCY_AND_ABOVE as readonly string[],
  },
] as const;

export type ReloadPack = (typeof RELOAD_PACKS)[number];

/** Maps pack IDs to Stripe boost slugs (used by checkout) */
export const PACK_ID_TO_BOOST: Record<string, 'light' | 'mid' | 'sprint' | 'power' | 'pro'> = {
  pro_topup: 'pro',
  boost_100: 'light',
  boost_250: 'mid',
  boost_500: 'sprint',
  boost_1000: 'power',
};

export function getReloadPack(id: string): ReloadPack | undefined {
  return RELOAD_PACKS.find((p) => p.id === id);
}

/** Packs a given plan may buy (empty for Starter / Creator / Basic / free). */
export function packsForTier(tier: string | null | undefined): ReloadPack[] {
  const t = (tier || '').toLowerCase();
  return RELOAD_PACKS.filter((p) => p.tiers.includes(t));
}

export function canBuyPack(tier: string | null | undefined, packId: string): boolean {
  return packsForTier(tier).some((p) => p.id === packId);
}
