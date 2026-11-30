-- TPW-LP business RPCs: membership, profile, LPF, payouts, referral overview.
-- Plus the membership-aware referral commission rate (Master Spec K5).
-- Additive and idempotent.

begin;

-- ---------------------------------------------------------------------------
-- Read the caller's membership + referral identity (K2, J1).
-- ---------------------------------------------------------------------------
create or replace function public.get_my_membership()
returns table(membership_type text, status text, referral_rate numeric, referral_code text)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select
    coalesce(m.membership_type, 'lp'),
    coalesce(m.status, 'active'),
    coalesce(m.referral_rate, 0.20),
    p.referral_code
  from (select auth.uid() as id) me
  left join public.memberships m on m.user_id = me.id
  left join public.profiles p on p.id = me.id
  where me.id is not null;
$$;

-- ---------------------------------------------------------------------------
-- Save the caller's profile (G1-G3). Only whitelisted fields are written.
-- ---------------------------------------------------------------------------
create or replace function public.save_my_profile(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := auth.uid();
  v_whatsapp text;
  v_opt_in boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Payload profil tidak valid';
  end if;

  v_whatsapp := nullif(trim(coalesce(p_payload->>'whatsapp_phone', '')), '');
  v_opt_in := coalesce((p_payload->>'whatsapp_opt_in')::boolean, false);

  update public.profiles
  set
    display_name = coalesce(nullif(trim(coalesce(p_payload->>'display_name', '')), ''), display_name),
    phone = nullif(trim(coalesce(p_payload->>'phone', '')), ''),
    address_line = nullif(trim(coalesce(p_payload->>'address_line', '')), ''),
    city = nullif(trim(coalesce(p_payload->>'city', '')), ''),
    avatar_url = nullif(trim(coalesce(p_payload->>'avatar_url', '')), ''),
    wallet_type = nullif(trim(coalesce(p_payload->>'wallet_type', '')), ''),
    wallet_number = nullif(trim(coalesce(p_payload->>'wallet_number', '')), ''),
    wallet_holder = nullif(trim(coalesce(p_payload->>'wallet_holder', '')), ''),
    whatsapp_phone = v_whatsapp,
    whatsapp_opt_in = v_opt_in,
    whatsapp_opt_in_at = case
      when v_opt_in and (whatsapp_opt_in is distinct from true) then now()
      else whatsapp_opt_in_at
    end,
    updated_at = now()
  where id = v_uid;

  if not found then
    raise exception 'Profil tidak ditemukan';
  end if;

  return jsonb_build_object('success', true, 'message', 'Profil disimpan.');
end;
$$;

-- ---------------------------------------------------------------------------
-- Submit an LPF application with verified-required social links (J2, J4).
-- ---------------------------------------------------------------------------
create or replace function public.submit_lpf_application(p_socials jsonb, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := auth.uid();
  v_min integer;
  v_count integer;
  v_item jsonb;
  v_platform text;
  v_url text;
  v_app_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_socials is null or jsonb_typeof(p_socials) <> 'array' then
    raise exception 'Daftar media sosial tidak valid';
  end if;

  v_min := coalesce(
    (select (value->>'min_social_accounts')::integer from public.system_settings where key = 'lpf_requirements'),
    2
  );

  v_count := jsonb_array_length(p_socials);
  if v_count < v_min then
    raise exception 'Minimal % akun media sosial diperlukan untuk pengajuan LPF', v_min;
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

  -- Replace any previous unverified submission; verified/locked links are kept.
  delete from public.social_accounts where user_id = v_uid and locked = false;

  for v_item in select * from jsonb_array_elements(p_socials)
  loop
    v_platform := nullif(trim(coalesce(v_item->>'platform', '')), '');
    v_url := nullif(trim(coalesce(v_item->>'url', '')), '');
    if v_platform is null or v_url is null then
      continue;
    end if;
    insert into public.social_accounts (user_id, platform, url, handle)
    values (v_uid, lower(v_platform), v_url, nullif(trim(coalesce(v_item->>'handle', '')), ''));
  end loop;

  insert into public.lpf_applications (user_id, status, note)
  values (v_uid, 'pending', nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_app_id;

  return jsonb_build_object('success', true, 'application_id', v_app_id, 'status', 'pending');
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin reviews an LPF application (J2, J3, J4).
-- ---------------------------------------------------------------------------
create or replace function public.admin_review_lpf_application(
  p_application_id uuid,
  p_approve boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_app public.lpf_applications%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select * into v_app
  from public.lpf_applications
  where id = p_application_id
  for update;

  if not found then
    raise exception 'Pengajuan LPF tidak ditemukan';
  end if;

  if v_app.status <> 'pending' then
    raise exception 'Pengajuan sudah diproses';
  end if;

  if p_approve then
    update public.lpf_applications
    set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(),
        decision_note = nullif(trim(coalesce(p_reason, '')), '')
    where id = p_application_id;

    -- Lock and verify the submitted social links (C5 / J1).
    update public.social_accounts
    set verified = true, locked = true, verified_by = auth.uid(), verified_at = now()
    where user_id = v_app.user_id and locked = false;

    insert into public.memberships (user_id, membership_type, status, referral_rate, granted_by, granted_at)
    values (v_app.user_id, 'lpf', 'active', 0.30, auth.uid(), now())
    on conflict (user_id) do update
      set membership_type = 'lpf', status = 'active', referral_rate = 0.30,
          granted_by = auth.uid(), granted_at = now(), updated_at = now();
  else
    update public.lpf_applications
    set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(),
        decision_note = nullif(trim(coalesce(p_reason, '')), '')
    where id = p_application_id;
  end if;

  insert into public.admin_audit_logs (actor_id, action, reason, metadata)
  values (
    auth.uid(),
    case when p_approve then 'lpf_approved' else 'lpf_rejected' end,
    nullif(trim(coalesce(p_reason, '')), ''),
    jsonb_build_object('application_id', p_application_id, 'member_id', v_app.user_id)
  );

  return jsonb_build_object('success', true, 'status', case when p_approve then 'approved' else 'rejected' end);
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin sets LP/LPF membership directly (J3).
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_membership(p_user_id uuid, p_type text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_rate numeric(4,3);
begin
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  if lower(coalesce(p_type, '')) not in ('lp', 'lpf') then
    raise exception 'Jenis keanggotaan tidak valid';
  end if;

  v_rate := case when lower(p_type) = 'lpf' then 0.30 else 0.20 end;

  insert into public.memberships (user_id, membership_type, status, referral_rate, granted_by, granted_at)
  values (p_user_id, lower(p_type), 'active', v_rate, auth.uid(), now())
  on conflict (user_id) do update
    set membership_type = lower(p_type), status = 'active', referral_rate = v_rate,
        granted_by = auth.uid(), granted_at = now(), updated_at = now();

  insert into public.admin_audit_logs (actor_id, action, metadata)
  values (auth.uid(), 'membership_changed',
          jsonb_build_object('member_id', p_user_id, 'membership_type', lower(p_type), 'rate', v_rate));

  return jsonb_build_object('success', true, 'membership_type', lower(p_type), 'referral_rate', v_rate);
end;
$$;

-- ---------------------------------------------------------------------------
-- Referral overview for the Referral Center (K2, K6).
-- ---------------------------------------------------------------------------
create or replace function public.referral_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_refs integer;
  v_total integer;
  v_pending integer;
  v_available integer;
  v_paid integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select referral_code into v_code from public.profiles where id = v_uid;

  select count(*)::int into v_refs
  from public.referral_attributions where referrer_user_id = v_uid;

  select
    coalesce(sum(commission_amount), 0)::int,
    coalesce(sum(case when status = 'approved' then commission_amount else 0 end), 0)::int,
    coalesce(sum(case when status = 'paid' then commission_amount else 0 end), 0)::int
  into v_total, v_available, v_paid
  from public.referral_commissions
  where referrer_user_id = v_uid and status <> 'void';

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
$$;

-- ---------------------------------------------------------------------------
-- Payouts (K6).
-- ---------------------------------------------------------------------------
create or replace function public.request_payout(p_amount integer, p_method text, p_destination text, p_holder text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := auth.uid();
  v_available integer;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Nominal pencairan tidak valid';
  end if;

  select coalesce(sum(commission_amount), 0)::int into v_available
  from public.referral_commissions
  where referrer_user_id = v_uid and status = 'approved';

  if p_amount > v_available then
    raise exception 'Saldo komisi yang tersedia tidak mencukupi';
  end if;

  insert into public.payouts (user_id, amount, method, destination, holder)
  values (v_uid, p_amount, lower(trim(p_method)), trim(p_destination), nullif(trim(coalesce(p_holder, '')), ''))
  returning id into v_id;

  return jsonb_build_object('success', true, 'payout_id', v_id, 'status', 'requested');
end;
$$;

create or replace function public.admin_process_payout(p_payout_id uuid, p_status text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_payout public.payouts%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  if lower(coalesce(p_status, '')) not in ('processing', 'paid', 'rejected') then
    raise exception 'Status pencairan tidak valid';
  end if;

  select * into v_payout from public.payouts where id = p_payout_id for update;
  if not found then
    raise exception 'Pencairan tidak ditemukan';
  end if;

  update public.payouts
  set status = lower(p_status), note = nullif(trim(coalesce(p_note, '')), ''),
      processed_by = auth.uid(), processed_at = now()
  where id = p_payout_id;

  if lower(p_status) = 'paid' then
    update public.referral_commissions
    set status = 'paid', paid_at = now()
    where referrer_user_id = v_payout.user_id and status = 'approved';
  end if;

  insert into public.admin_audit_logs (actor_id, action, metadata)
  values (auth.uid(), 'payout_' || lower(p_status),
          jsonb_build_object('payout_id', p_payout_id, 'member_id', v_payout.user_id, 'amount', v_payout.amount));

  return jsonb_build_object('success', true, 'status', lower(p_status));
end;
$$;

-- ---------------------------------------------------------------------------
-- K5  Referral commission rate follows the referrer's membership.
--      LP = 20%, LPF = 30%. Existing rows are untouched (no retroactive change).
-- ---------------------------------------------------------------------------
create or replace function public.admin_confirm_subscription_payment(p_payment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
DECLARE
    v_payment_id UUID;
    v_payment_status TEXT;
    v_order_id UUID;
    v_user_id UUID;
    v_page_id UUID;
    v_duration INTEGER;
    v_amount INTEGER;
    v_previous_paid_count INTEGER;
    v_old_expiry TIMESTAMPTZ;
    v_period_start TIMESTAMPTZ;
    v_period_end TIMESTAMPTZ;
    v_referrer UUID;
    v_rate NUMERIC(5,4);
    v_commission INTEGER := 0;
    v_type TEXT;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Admin permission required';
    END IF;

    SELECT
        p.id,
        p.status,
        o.id,
        o.user_id,
        o.landing_page_id,
        o.duration_months,
        o.amount
    INTO
        v_payment_id,
        v_payment_status,
        v_order_id,
        v_user_id,
        v_page_id,
        v_duration,
        v_amount
    FROM public.subscription_payments p
    JOIN public.subscription_orders o ON o.id = p.order_id
    WHERE p.id = p_payment_id
    FOR UPDATE OF p, o;

    IF v_payment_id IS NULL THEN
        RAISE EXCEPTION 'Pembayaran tidak ditemukan';
    END IF;

    IF v_payment_status <> 'submitted' THEN
        RAISE EXCEPTION 'Pembayaran sudah diproses';
    END IF;

    SELECT COUNT(*)::INTEGER
    INTO v_previous_paid_count
    FROM public.subscription_orders
    WHERE user_id = v_user_id
      AND status = 'paid'
      AND id <> v_order_id;

    SELECT expires_at INTO v_old_expiry
    FROM public.subscriptions
    WHERE landing_page_id = v_page_id
    FOR UPDATE;

    IF v_old_expiry IS NOT NULL AND v_old_expiry > NOW() THEN
        v_period_start := v_old_expiry;
    ELSE
        v_period_start := NOW();
    END IF;

    v_period_end :=
        v_period_start + make_interval(months => v_duration);

    UPDATE public.subscription_payments
    SET
        status = 'approved',
        reviewed_by = auth.uid(),
        reviewed_at = NOW()
    WHERE id = v_payment_id;

    UPDATE public.subscription_orders
    SET
        status = 'paid',
        paid_at = NOW(),
        period_start = v_period_start,
        period_end = v_period_end
    WHERE id = v_order_id;

    INSERT INTO public.subscriptions (
        user_id,
        landing_page_id,
        last_order_id,
        plan_code,
        status,
        starts_at,
        expires_at,
        updated_at
    )
    VALUES (
        v_user_id,
        v_page_id,
        v_order_id,
        CASE v_duration
            WHEN 1 THEN 'monthly'
            WHEN 3 THEN 'quarterly'
            ELSE 'semiannual'
        END,
        'active',
        v_period_start,
        v_period_end,
        NOW()
    )
    ON CONFLICT (landing_page_id)
    DO UPDATE SET
        user_id = EXCLUDED.user_id,
        last_order_id = EXCLUDED.last_order_id,
        plan_code = EXCLUDED.plan_code,
        status = 'active',
        starts_at = EXCLUDED.starts_at,
        expires_at = EXCLUDED.expires_at,
        updated_at = NOW();

    SELECT referrer_user_id INTO v_referrer
    FROM public.referral_attributions
    WHERE referred_user_id = v_user_id;

    IF v_referrer IS NOT NULL THEN
        -- Rate follows the referrer's membership (LP 20% / LPF 30%).
        SELECT m.referral_rate INTO v_rate
        FROM public.memberships m
        WHERE m.user_id = v_referrer AND m.status = 'active';

        IF v_rate IS NULL THEN
            v_rate := coalesce(
                (SELECT (value->>'lp')::numeric FROM public.system_settings WHERE key = 'referral_rates'),
                0.20
            );
        END IF;

        v_type := CASE WHEN v_previous_paid_count = 0 THEN 'first_purchase' ELSE 'renewal' END;

        v_commission := ROUND(v_amount * v_rate)::INTEGER;

        INSERT INTO public.referral_commissions (
            order_id,
            referrer_user_id,
            referred_user_id,
            commission_type,
            rate,
            base_amount,
            commission_amount,
            status
        )
        VALUES (
            v_order_id,
            v_referrer,
            v_user_id,
            v_type,
            v_rate,
            v_amount,
            v_commission,
            'approved'
        )
        ON CONFLICT (order_id) DO NOTHING;
    END IF;

    INSERT INTO public.admin_audit_logs (
        actor_id,
        landing_page_id,
        action,
        metadata
    )
    VALUES (
        auth.uid(),
        v_page_id,
        'payment_confirmed',
        jsonb_build_object(
            'order_id', v_order_id,
            'payment_id', v_payment_id,
            'amount', v_amount,
            'duration_months', v_duration,
            'commission', v_commission,
            'commission_rate', v_rate
        )
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'order_id', v_order_id,
        'amount', v_amount,
        'subscription_expires_at', v_period_end,
        'commission_amount', v_commission
    );
END;
$$;

grant execute on function public.get_my_membership() to authenticated;
grant execute on function public.save_my_profile(jsonb) to authenticated;
grant execute on function public.submit_lpf_application(jsonb, text) to authenticated;
grant execute on function public.admin_review_lpf_application(uuid, boolean, text) to authenticated;
grant execute on function public.admin_set_membership(uuid, text) to authenticated;
grant execute on function public.referral_overview() to authenticated;
grant execute on function public.request_payout(integer, text, text, text) to authenticated;
grant execute on function public.admin_process_payout(uuid, text, text) to authenticated;

commit;
