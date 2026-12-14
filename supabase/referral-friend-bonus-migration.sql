-- Friend sign-up bonus (10 credits, once). Touches ONLY public.referrals. Safe to re-run.
alter table public.referrals
  add column if not exists friend_bonus_granted_at timestamptz;
