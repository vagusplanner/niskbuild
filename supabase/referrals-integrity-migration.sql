-- Refer & Earn integrity (NOT YET APPLIED — review, then run once on the niskbuild project).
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

-- Existing rows created by the old flow were marked 'completed' at sign-up (no payment).
-- They no longer count. Reset them to 'pending' so they can qualify on a real Pro payment:
update public.referrals set status = 'pending', completed_at = null where status = 'completed';
