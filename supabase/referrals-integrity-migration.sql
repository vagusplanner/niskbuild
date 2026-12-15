-- Refer & Earn integrity + free-month credits.
-- Touches ONLY public.referrals and a NEW table public.referral_redemptions.
-- It does not touch profiles, subscriptions or any vp_* (Vagus Planner) table.
-- Run ONCE on the niskbuild project (Supabase → SQL Editor). Safe to re-run.

begin;

-- 0) Link each referral to the friend's account (table only had referred_email).
alter table public.referrals
  add column if not exists referred_user_id uuid references auth.users(id) on delete set null;

-- 1) A friend can only ever be referred once.
create unique index if not exists referrals_referred_user_id_key
  on public.referrals (referred_user_id)
  where referred_user_id is not null;

-- 2) Nobody can refer themselves.
alter table public.referrals
  drop constraint if exists referrals_no_self_referral;
alter table public.referrals
  add constraint referrals_no_self_referral
  check (referrer_id is distinct from referred_user_id);

-- 3) Fast stats lookup for the Refer & Earn card.
create index if not exists referrals_referrer_status_idx
  on public.referrals (referrer_id, status);

-- 4) Old flow marked referrals 'completed' at sign-up (no payment). They no longer count;
--    reset so they can qualify on a real Pro payment.
update public.referrals set status = 'pending', completed_at = null where status = 'completed';

-- 5) Free months already credited to a referrer (one row per month; unique = no double credit).
create table if not exists public.referral_redemptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month_number integer not null check (month_number > 0),
  amount_cents integer not null,
  currency text not null,
  stripe_balance_txn_id text,
  created_at timestamptz not null default now(),
  unique (user_id, month_number)
);
alter table public.referral_redemptions enable row level security;
-- No policies on purpose: only the server (service role) reads/writes this table.

commit;
