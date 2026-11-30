-- TPW-LP Master Specification foundation migration.
-- Additive and idempotent: safe to re-run. No existing data is dropped.
--
-- Covers:
--   B2/B6  canonical Theme Style keys (dark/light/colorful)
--   G1-G3  extended profile fields (address, phone, e-wallet, avatar)
--   J1-J4  LP/LPF membership, social accounts, LPF applications + verification
--   K5     membership-based referral rate (LP 20% / LPF 30%)
--   M10    system settings
--   K6     referral payouts

begin;

-- ---------------------------------------------------------------------------
-- B2 / B6  Theme Style keys become dark / light / colorful (canonical).
-- ---------------------------------------------------------------------------
alter table public.template_guides
  drop constraint if exists template_guides_theme_key_check;

update public.template_guides
set theme_key = case theme_key
  when 'botanical' then 'light'
  when 'showcase' then 'light'
  when 'editorial' then 'dark'
  when 'coffeehouse' then 'dark'
  when 'expedition' then 'colorful'
  else theme_key
end
where theme_key not in ('dark', 'light', 'colorful');

alter table public.template_guides
  alter column theme_key set default 'light';

alter table public.template_guides
  add constraint template_guides_theme_key_check
  check (theme_key in ('dark', 'light', 'colorful'));

-- ---------------------------------------------------------------------------
-- G1-G3  Profile identity, contact, and e-wallet fields.
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists address_line text;
alter table public.profiles add column if not exists city text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists wallet_type text;
alter table public.profiles add column if not exists wallet_number text;
alter table public.profiles add column if not exists wallet_holder text;

-- ---------------------------------------------------------------------------
-- J1  Membership (LP regular / LPF free).
-- ---------------------------------------------------------------------------
create table if not exists public.memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  membership_type text not null default 'lp' check (membership_type in ('lp', 'lpf')),
  status text not null default 'active' check (status in ('active', 'suspended', 'revoked')),
  referral_rate numeric(4, 3) not null default 0.20 check (referral_rate > 0 and referral_rate <= 1),
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Backfill a default LP membership for every existing profile.
insert into public.memberships (user_id, membership_type, status, referral_rate)
select p.id, 'lp', 'active', 0.20
from public.profiles p
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------------
-- J4  Social accounts (LPF verified + locked, LP free).
-- ---------------------------------------------------------------------------
create table if not exists public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  url text not null,
  handle text,
  followers integer,
  verified boolean not null default false,
  locked boolean not null default false,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists social_accounts_user_idx on public.social_accounts (user_id);

-- ---------------------------------------------------------------------------
-- J2/J4  LPF applications.
-- ---------------------------------------------------------------------------
create table if not exists public.lpf_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note text,
  decision_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists lpf_applications_user_idx on public.lpf_applications (user_id);
create index if not exists lpf_applications_status_idx on public.lpf_applications (status);

-- ---------------------------------------------------------------------------
-- M10  System settings (admin manageable key/value).
-- ---------------------------------------------------------------------------
create table if not exists public.system_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  description text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.system_settings (key, value, description) values
  ('pricing', '{"1":50000,"3":125000,"6":250000}'::jsonb, 'Paket layanan LP (durasi bulan -> harga).'),
  ('referral_rates', '{"lp":0.20,"lpf":0.30}'::jsonb, 'Persentase komisi referral per keanggotaan.'),
  ('lpf_requirements', '{"min_social_accounts":2,"min_followers":0}'::jsonb, 'Syarat kelayakan LPF.'),
  ('service_terms', '{"trial_days":7,"max_draft_slots":3}'::jsonb, 'Ketentuan layanan umum.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- K6  Referral payouts.
-- ---------------------------------------------------------------------------
create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount > 0),
  method text not null,
  destination text not null,
  holder text,
  status text not null default 'requested' check (status in ('requested', 'processing', 'paid', 'rejected')),
  note text,
  processed_by uuid references auth.users(id) on delete set null,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists payouts_user_idx on public.payouts (user_id);

-- ---------------------------------------------------------------------------
-- updated_at maintenance.
-- ---------------------------------------------------------------------------
drop trigger if exists memberships_set_updated_at on public.memberships;
create trigger memberships_set_updated_at before update on public.memberships
  for each row execute function public.tpw_lp_set_updated_at();

drop trigger if exists social_accounts_set_updated_at on public.social_accounts;
create trigger social_accounts_set_updated_at before update on public.social_accounts
  for each row execute function public.tpw_lp_set_updated_at();

drop trigger if exists lpf_applications_set_updated_at on public.lpf_applications;
create trigger lpf_applications_set_updated_at before update on public.lpf_applications
  for each row execute function public.tpw_lp_set_updated_at();

-- ---------------------------------------------------------------------------
-- Provision a default LP membership for new profiles.
-- ---------------------------------------------------------------------------
create or replace function public.tpw_lp_provision_membership()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  insert into public.memberships (user_id, membership_type, status, referral_rate)
  values (new.id, 'lp', 'active', 0.20)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists profiles_provision_membership on public.profiles;
create trigger profiles_provision_membership after insert on public.profiles
  for each row execute function public.tpw_lp_provision_membership();

-- ---------------------------------------------------------------------------
-- RLS.
-- ---------------------------------------------------------------------------
alter table public.memberships enable row level security;
alter table public.social_accounts enable row level security;
alter table public.lpf_applications enable row level security;
alter table public.system_settings enable row level security;
alter table public.payouts enable row level security;

drop policy if exists memberships_read_own_or_admin on public.memberships;
create policy memberships_read_own_or_admin on public.memberships
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists social_accounts_read_own_or_admin on public.social_accounts;
create policy social_accounts_read_own_or_admin on public.social_accounts
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- Members may only add or edit their own unlocked (unverified) links.
drop policy if exists social_accounts_insert_own on public.social_accounts;
create policy social_accounts_insert_own on public.social_accounts
  for insert to authenticated with check (user_id = auth.uid() and locked = false);

drop policy if exists social_accounts_update_own_unlocked on public.social_accounts;
create policy social_accounts_update_own_unlocked on public.social_accounts
  for update to authenticated
  using (user_id = auth.uid() and locked = false)
  with check (user_id = auth.uid() and locked = false);

drop policy if exists social_accounts_delete_own_unlocked on public.social_accounts;
create policy social_accounts_delete_own_unlocked on public.social_accounts
  for delete to authenticated using (user_id = auth.uid() and locked = false);

drop policy if exists lpf_applications_read_own_or_admin on public.lpf_applications;
create policy lpf_applications_read_own_or_admin on public.lpf_applications
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists system_settings_read_authenticated on public.system_settings;
create policy system_settings_read_authenticated on public.system_settings
  for select to authenticated using (true);

drop policy if exists system_settings_admin_write on public.system_settings;
create policy system_settings_admin_write on public.system_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists payouts_read_own_or_admin on public.payouts;
create policy payouts_read_own_or_admin on public.payouts
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Grants (PostgREST roles).
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.memberships to authenticated;
grant select, insert, update, delete on public.social_accounts to authenticated;
grant select, insert, update, delete on public.lpf_applications to authenticated;
grant select, insert, update, delete on public.system_settings to authenticated;
grant select, insert, update, delete on public.payouts to authenticated;
grant select on public.system_settings to anon;
grant select, insert, update, delete on public.memberships to service_role;
grant select, insert, update, delete on public.social_accounts to service_role;
grant select, insert, update, delete on public.lpf_applications to service_role;
grant select, insert, update, delete on public.system_settings to service_role;
grant select, insert, update, delete on public.payouts to service_role;

commit;
