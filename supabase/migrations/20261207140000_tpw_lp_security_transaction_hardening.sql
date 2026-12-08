-- TPW-LP security and transaction hardening.
-- This migration is additive, preserves payout history, and fails closed when
-- the LPF single-pending invariant is already violated.

begin;

do $preflight$
begin
  if to_regclass('public.payouts') is null
     or to_regclass('public.referral_commissions') is null
     or to_regclass('public.lpf_applications') is null
     or to_regclass('public.social_accounts') is null then
    raise exception 'TPW-LP hardening preflight failed: expected relations are missing';
  end if;

  if exists (
    select 1
    from public.lpf_applications
    where status = 'pending'
    group by user_id
    having count(*) > 1
  ) then
    raise exception 'TPW-LP hardening preflight failed: duplicate pending LPF applications require reviewed reconciliation';
  end if;

  if to_regprocedure('public.admin_list_payment_queue()') is null
     or to_regprocedure('public.admin_process_payout(uuid,text,text)') is null
     or (to_regprocedure('public.request_payout(integer,text,text,text)') is null
         and to_regprocedure('public.request_payout(integer,text,text,text,uuid)') is null)
     or to_regprocedure('public.referral_overview()') is null
     or to_regprocedure('public.submit_lpf_application(jsonb,text)') is null then
    raise exception 'TPW-LP hardening preflight failed: expected RPC signature is missing';
  end if;

  if position('is_admin()' in lower(pg_get_functiondef('public.admin_list_payment_queue()'::regprocedure))) = 0 then
    raise exception 'TPW-LP hardening preflight failed: payment queue RPC lacks its internal admin check';
  end if;
end;
$preflight$;

-- A database constraint cannot express a sum across rows. These allocations
-- are only writable through the SECURITY DEFINER transaction RPCs below;
-- those RPCs lock commission rows and enforce the aggregate ceiling.
alter table public.payouts
  add column if not exists request_key uuid;

create unique index if not exists payouts_request_key_unique
  on public.payouts (user_id, request_key)
  where request_key is not null;

create table if not exists public.payout_commission_allocations (
  id uuid primary key default gen_random_uuid(),
  payout_id uuid not null references public.payouts(id) on delete restrict,
  commission_id uuid not null references public.referral_commissions(id) on delete restrict,
  amount integer not null check (amount > 0),
  status text not null default 'reserved'
    check (status in ('reserved', 'paid', 'released')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  released_at timestamptz,
  unique (payout_id, commission_id)
);

create index if not exists payout_allocations_commission_status_idx
  on public.payout_commission_allocations (commission_id, status);

create index if not exists payout_allocations_payout_status_idx
  on public.payout_commission_allocations (payout_id, status);

alter table public.payout_commission_allocations enable row level security;
revoke all privileges on table public.payout_commission_allocations from public, anon, authenticated, service_role;

create unique index if not exists lpf_applications_one_pending_per_user
  on public.lpf_applications (user_id)
  where status = 'pending';

-- The live bucket catalog reports a 5 MiB cap with image-only MIME types.
-- Migration 20261201100000 proposes 20 MiB; restore the observed product limit
-- after the ordered base migrations without touching stored objects.
do $bucket_check$
declare
  v_updated integer;
begin
  update storage.buckets
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[],
      updated_at = now()
  where id = 'website-assets';
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception 'TPW-LP hardening preflight failed: website-assets bucket is missing';
  end if;
end;
$bucket_check$;

-- Remove implicit PUBLIC/anon RPC execution where the live catalog showed
-- broad ACLs. Authenticated access remains because these routines are used by
-- the app; admin routines retain their internal is_admin() checks.
revoke execute on function public.admin_list_payment_queue() from public, anon;
grant execute on function public.admin_list_payment_queue() to authenticated;
revoke execute on function public.admin_set_membership(uuid, text) from public, anon;
grant execute on function public.admin_set_membership(uuid, text) to authenticated;
revoke execute on function public.get_my_membership() from public, anon;
grant execute on function public.get_my_membership() to authenticated;
revoke execute on function public.referral_overview() from public, anon;
grant execute on function public.referral_overview() to authenticated;

create or replace function public.request_payout(
  p_amount integer,
  p_method text,
  p_destination text,
  p_holder text,
  p_request_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'auth', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_method text := lower(trim(coalesce(p_method, '')));
  v_destination text := trim(coalesce(p_destination, ''));
  v_holder text := nullif(trim(coalesce(p_holder, '')), '');
  v_payout_id uuid;
  v_existing public.payouts%rowtype;
  v_legacy_reserved bigint;
  v_available bigint;
  v_remaining bigint;
  v_commission record;
  v_already_allocated bigint;
  v_take integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Nominal pencairan tidak valid';
  end if;
  if p_request_key is null then
    raise exception 'Kunci permintaan pencairan wajib diisi';
  end if;
  if v_method not in ('dana', 'ovo', 'gopay', 'shopeepay', 'transfer bank') then
    raise exception 'Metode pencairan tidak valid';
  end if;
  if length(v_destination) < 4 or length(v_destination) > 160
     or v_destination ~ '[[:cntrl:]]' then
    raise exception 'Nomor tujuan pencairan tidak valid';
  end if;
  if v_holder is not null and length(v_holder) > 160 then
    raise exception 'Nama pemilik akun terlalu panjang';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_request_key::text, 0));

  select * into v_existing
  from public.payouts
  where user_id = v_uid and request_key = p_request_key;
  if found then
    if v_existing.amount <> p_amount
       or lower(v_existing.method) <> v_method
       or v_existing.destination <> v_destination
       or v_existing.holder is distinct from v_holder then
      raise exception 'Kunci permintaan pencairan telah digunakan dengan data berbeda';
    end if;
    return jsonb_build_object(
      'success', true, 'payout_id', v_existing.id,
      'status', v_existing.status, 'idempotent', true
    );
  end if;

  -- Legacy active payouts have no provable commission mapping. Hold their
  -- aggregate amount against new requests without inventing allocations.
  select coalesce(sum(p.amount), 0)::bigint into v_legacy_reserved
  from public.payouts p
  where p.user_id = v_uid
    and p.status in ('requested', 'processing')
    and not exists (
      select 1 from public.payout_commission_allocations a where a.payout_id = p.id
    );

  select coalesce(sum(c.commission_amount), 0)::bigint - coalesce((
    select sum(a.amount)::bigint
    from public.payout_commission_allocations a
    join public.referral_commissions ac on ac.id = a.commission_id
    where ac.referrer_user_id = v_uid and ac.status = 'approved'
      and a.status in ('reserved', 'paid')
  ), 0)::bigint
  into v_available
  from public.referral_commissions c
  where c.referrer_user_id = v_uid and c.status = 'approved';

  v_available := greatest(v_available - v_legacy_reserved, 0);
  if p_amount::bigint > v_available then
    raise exception 'Saldo komisi yang tersedia tidak mencukupi';
  end if;

  insert into public.payouts (user_id, amount, method, destination, holder, request_key)
  values (v_uid, p_amount, v_method, v_destination, v_holder, p_request_key)
  returning id into v_payout_id;

  v_remaining := p_amount;
  for v_commission in
    select c.id, c.commission_amount
    from public.referral_commissions c
    where c.referrer_user_id = v_uid and c.status = 'approved'
    order by c.created_at, c.id
    for update
  loop
    select coalesce(sum(a.amount), 0)::bigint into v_already_allocated
    from public.payout_commission_allocations a
    where a.commission_id = v_commission.id and a.status in ('reserved', 'paid');

    v_take := least(
      greatest(v_commission.commission_amount::bigint - v_already_allocated, 0),
      v_remaining
    )::integer;
    if v_take > 0 then
      insert into public.payout_commission_allocations (payout_id, commission_id, amount)
      values (v_payout_id, v_commission.id, v_take);
      v_remaining := v_remaining - v_take;
    end if;
    exit when v_remaining = 0;
  end loop;

  if v_remaining <> 0 then
    raise exception 'Saldo berubah selama pengajuan; silakan coba kembali';
  end if;

  return jsonb_build_object('success', true, 'payout_id', v_payout_id, 'status', 'requested');
end;
$function$;

-- Remove the four-argument entry point so clients cannot bypass the required
-- idempotency key through PostgREST overload resolution.
drop function if exists public.request_payout(integer, text, text, text);

create or replace function public.admin_process_payout(
  p_payout_id uuid,
  p_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'auth', 'pg_temp'
as $function$
declare
  v_payout public.payouts%rowtype;
  v_status text := lower(coalesce(p_status, ''));
  v_allocated bigint;
begin
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;
  if v_status not in ('processing', 'paid', 'rejected') then
    raise exception 'Status pencairan tidak valid';
  end if;

  select * into v_payout
  from public.payouts
  where id = p_payout_id
  for update;
  if not found then
    raise exception 'Pencairan tidak ditemukan';
  end if;

  if v_payout.status in ('paid', 'rejected') then
    if v_payout.status = v_status then
      return jsonb_build_object('success', true, 'status', v_status, 'idempotent', true);
    end if;
    raise exception 'Pencairan sudah berada pada status terminal %', v_payout.status;
  end if;

  if v_status = 'processing' then
    if v_payout.status <> 'requested' then
      if v_payout.status = 'processing' then
        return jsonb_build_object('success', true, 'status', 'processing', 'idempotent', true);
      end if;
      raise exception 'Transisi status pencairan tidak valid';
    end if;
    if not exists (select 1 from public.payout_commission_allocations where payout_id = p_payout_id) then
      raise exception 'Pencairan historis belum memiliki bukti alokasi komisi';
    end if;
  elsif v_status = 'paid' then
    if v_payout.status not in ('requested', 'processing') then
      raise exception 'Transisi status pencairan tidak valid';
    end if;
    if not exists (select 1 from public.payout_commission_allocations where payout_id = p_payout_id) then
      raise exception 'Pencairan historis belum memiliki bukti alokasi komisi';
    end if;
    perform c.id
    from public.referral_commissions c
    join public.payout_commission_allocations a on a.commission_id = c.id
    where a.payout_id = p_payout_id
    order by c.id
    for update of c;
    select coalesce(sum(amount), 0)::bigint into v_allocated
    from public.payout_commission_allocations
    where payout_id = p_payout_id and status = 'reserved';
    if v_allocated <> v_payout.amount then
      raise exception 'Total alokasi tidak sama dengan nominal pencairan';
    end if;
  else -- rejected; releasing a legacy unmapped request is safe and preserves history.
    if v_payout.status not in ('requested', 'processing') then
      raise exception 'Transisi status pencairan tidak valid';
    end if;
  end if;

  if v_status = 'paid' then
    update public.payout_commission_allocations
    set status = 'paid', paid_at = now()
    where payout_id = p_payout_id and status = 'reserved';

    update public.referral_commissions c
    set status = 'paid', paid_at = now()
    where c.status = 'approved'
      and exists (
        select 1 from public.payout_commission_allocations a
        where a.commission_id = c.id and a.status = 'paid'
      )
      and (select coalesce(sum(a.amount), 0)::bigint
           from public.payout_commission_allocations a
           where a.commission_id = c.id and a.status = 'paid') >= c.commission_amount;
  elsif v_status = 'rejected' then
    update public.payout_commission_allocations
    set status = 'released', released_at = now()
    where payout_id = p_payout_id and status = 'reserved';
  end if;

  update public.payouts
  set status = v_status,
      note = nullif(trim(coalesce(p_note, '')), ''),
      processed_by = auth.uid(),
      processed_at = now()
  where id = p_payout_id;

  insert into public.admin_audit_logs (actor_id, action, metadata)
  values (
    auth.uid(), 'payout_' || v_status,
    jsonb_build_object('payout_id', p_payout_id, 'member_id', v_payout.user_id,
                       'amount', v_payout.amount, 'allocated_amount',
                       case when v_status = 'paid' then v_allocated else null end)
  );

  return jsonb_build_object('success', true, 'status', v_status);
end;
$function$;

create or replace function public.referral_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public', 'auth', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_refs integer;
  v_total bigint;
  v_pending bigint;
  v_available bigint;
  v_paid bigint;
  v_reserved bigint;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select referral_code into v_code from public.profiles where id = v_uid;
  select count(*)::integer into v_refs
  from public.referral_attributions where referrer_user_id = v_uid;

  select coalesce(sum(commission_amount), 0)::bigint into v_total
  from public.referral_commissions where referrer_user_id = v_uid and status <> 'void';

  select coalesce(sum(commission_amount), 0)::bigint into v_available
  from public.referral_commissions where referrer_user_id = v_uid and status = 'approved';

  select coalesce(sum(a.amount), 0)::bigint into v_reserved
  from public.payout_commission_allocations a
  join public.referral_commissions c on c.id = a.commission_id
  where c.referrer_user_id = v_uid and c.status = 'approved'
    and a.status in ('reserved', 'paid');
  v_available := greatest(v_available - v_reserved, 0);

  -- Hold unallocated active historical payouts conservatively. No historical
  -- payout is connected to a commission without direct evidence.
  v_available := greatest(v_available - (
    select coalesce(sum(p.amount), 0)::bigint
    from public.payouts p
    where p.user_id = v_uid and p.status in ('requested', 'processing')
      and not exists (
        select 1 from public.payout_commission_allocations a where a.payout_id = p.id
      )
  ), 0);

  select coalesce(sum(a.amount), 0)::bigint into v_paid
  from public.payout_commission_allocations a
  join public.referral_commissions c on c.id = a.commission_id
  where c.referrer_user_id = v_uid and a.status = 'paid';
  v_paid := v_paid + (
    select coalesce(sum(c.commission_amount), 0)::bigint
    from public.referral_commissions c
    where c.referrer_user_id = v_uid and c.status = 'paid'
      and not exists (
        select 1 from public.payout_commission_allocations a
        where a.commission_id = c.id and a.status = 'paid'
      )
  );
  v_pending := greatest(v_total - v_available - v_paid, 0);

  return jsonb_build_object(
    'referral_code', v_code,
    'referred_count', v_refs,
    'total_commission', v_total,
    'available_commission', v_available,
    'pending_commission', v_pending,
    'paid_commission', v_paid
  );
end;
$function$;

create or replace function public.submit_lpf_application(p_socials jsonb, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'auth', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_min integer;
  v_count integer;
  v_item jsonb;
  v_platform text;
  v_url text;
  v_handle text;
  v_app_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if p_socials is null or jsonb_typeof(p_socials) <> 'array' then
    raise exception 'Daftar media sosial tidak valid';
  end if;
  if octet_length(p_socials::text) > 32768 then
    raise exception 'Daftar media sosial terlalu besar';
  end if;
  if p_note is not null and length(p_note) > 1000 then
    raise exception 'Catatan pengajuan terlalu panjang';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':lpf-application', 0));

  v_min := coalesce(
    (select (value->>'min_social_accounts')::integer
     from public.system_settings where key = 'lpf_requirements'), 2
  );
  v_count := jsonb_array_length(p_socials);
  if v_count < v_min or v_count > 20 then
    raise exception 'Jumlah akun media sosial harus antara % dan 20', v_min;
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_socials) e(item)
    where jsonb_typeof(e.item) <> 'object'
       or nullif(trim(coalesce(e.item->>'platform', '')), '') is null
       or nullif(trim(coalesce(e.item->>'url', '')), '') is null
  ) then
    raise exception 'Setiap akun harus berisi platform dan URL';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_socials) e(item)
    where lower(trim(e.item->>'platform')) not in
      ('instagram', 'facebook', 'tiktok', 'youtube', 'linkedin', 'behance', 'website')
  ) then
    raise exception 'Platform media sosial tidak didukung';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_socials) e(item)
    where trim(e.item->>'url') !~* '^https?://[^/[:space:]?#]+([/?#][^[:space:]]*)?$'
       or trim(e.item->>'url') ~ '[[:cntrl:]]'
       or length(trim(e.item->>'url')) > 2048
  ) then
    raise exception 'URL akun media sosial tidak valid';
  end if;

  if (select count(distinct lower(trim(e.item->>'url')))
      from jsonb_array_elements(p_socials) e(item)) <> v_count then
    raise exception 'URL akun media sosial tidak boleh duplikat';
  end if;

  if exists (
    select 1 from public.lpf_applications
    where user_id = v_uid and status = 'pending'
  ) then
    raise exception 'Masih ada pengajuan LPF yang sedang diperiksa';
  end if;
  if exists (
    select 1 from public.memberships
    where user_id = v_uid and membership_type = 'lpf' and status = 'active'
  ) then
    raise exception 'Akun Anda sudah berstatus LPF';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_socials) e(item)
    join public.social_accounts s on s.user_id = v_uid and s.locked
    where lower(s.url) = lower(trim(e.item->>'url'))
  ) then
    raise exception 'URL tidak boleh menduplikasi akun terverifikasi yang terkunci';
  end if;

  -- Validate all inputs before replacing only the member-editable rows.
  delete from public.social_accounts where user_id = v_uid and locked = false;
  for v_item in select value from jsonb_array_elements(p_socials)
  loop
    v_platform := lower(trim(v_item->>'platform'));
    v_url := trim(v_item->>'url');
    v_handle := nullif(trim(coalesce(v_item->>'handle', '')), '');
    if v_handle is not null and length(v_handle) > 160 then
      raise exception 'Nama akun media sosial terlalu panjang';
    end if;
    insert into public.social_accounts (user_id, platform, url, handle)
    values (v_uid, v_platform, v_url, v_handle);
  end loop;

  insert into public.lpf_applications (user_id, status, note)
  values (v_uid, 'pending', nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_app_id;

  return jsonb_build_object('success', true, 'application_id', v_app_id, 'status', 'pending');
end;
$function$;

-- Clear implicit EXECUTE grants from all public SECURITY DEFINER routines.
-- Existing explicit authenticated/service_role grants are retained; callers
-- remain protected by each routine's internal identity/admin check.
do $rpc_acl$
declare
  v_function record;
begin
  for v_function in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind in ('f', 'p')
      and p.prosecdef
  loop
    execute format('revoke execute on function %s from public, anon', v_function.signature);
  end loop;
end;
$rpc_acl$;

grant execute on function public.request_payout(integer, text, text, text, uuid) to authenticated;
grant execute on function public.admin_process_payout(uuid, text, text) to authenticated;
grant execute on function public.referral_overview() to authenticated;
grant execute on function public.submit_lpf_application(jsonb, text) to authenticated;

commit;
