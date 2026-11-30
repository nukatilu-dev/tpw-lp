-- TPW-LP admin console read RPCs (Master Spec M1, M3, M4, M5, M8, M9, M10).
-- SECURITY DEFINER so admin can read cross-user data (incl. email) behind is_admin().

begin;

create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  return jsonb_build_object(
    'total_users', (select count(*) from public.profiles),
    'total_lp', (select count(*) from public.memberships where membership_type = 'lp'),
    'total_lpf', (select count(*) from public.memberships where membership_type = 'lpf'),
    'total_websites', (select count(*) from public.landing_pages where deleted_at is null),
    'published', (select count(*) from public.landing_pages where deleted_at is null and status = 'published'),
    'draft', (select count(*) from public.landing_pages where deleted_at is null and status in ('draft','pending_review','rejected')),
    'taken_down', (select count(*) from public.landing_pages where deleted_at is null and status = 'taken_down'),
    'pending_lpf', (select count(*) from public.lpf_applications where status = 'pending'),
    'orders_total', (select count(*) from public.subscription_orders),
    'orders_paid', (select count(*) from public.subscription_orders where status = 'paid'),
    'revenue', (select coalesce(sum(amount), 0) from public.subscription_orders where status = 'paid'),
    'commission_total', (select coalesce(sum(commission_amount), 0) from public.referral_commissions where status <> 'void'),
    'payouts_requested', (select count(*) from public.payouts where status = 'requested'),
    'expired', (select count(*) from public.subscriptions where status = 'active' and expires_at < now())
  );
end;
$$;

create or replace function public.admin_list_members()
returns table(
  user_id uuid, email text, display_name text, membership_type text, membership_status text,
  referral_rate numeric, referral_code text, whatsapp_phone text, whatsapp_opt_in boolean,
  social_count integer, joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  return query
    select
      p.id,
      u.email::text,
      p.display_name,
      coalesce(m.membership_type, 'lp'),
      coalesce(m.status, 'active'),
      coalesce(m.referral_rate, 0.20),
      p.referral_code,
      p.whatsapp_phone,
      coalesce(p.whatsapp_opt_in, false),
      (select count(*)::int from public.social_accounts s where s.user_id = p.id),
      p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.memberships m on m.user_id = p.id
    order by p.created_at desc;
end;
$$;

create or replace function public.admin_list_lpf_applications()
returns table(
  application_id uuid, user_id uuid, email text, display_name text, status text,
  note text, decision_note text, created_at timestamptz, reviewed_at timestamptz, socials jsonb
)
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  return query
    select
      a.id,
      a.user_id,
      u.email::text,
      p.display_name,
      a.status,
      a.note,
      a.decision_note,
      a.created_at,
      a.reviewed_at,
      coalesce(
        (select jsonb_agg(jsonb_build_object('platform', s.platform, 'url', s.url, 'handle', s.handle, 'locked', s.locked))
         from public.social_accounts s where s.user_id = a.user_id),
        '[]'::jsonb
      )
    from public.lpf_applications a
    join auth.users u on u.id = a.user_id
    left join public.profiles p on p.id = a.user_id
    order by (a.status = 'pending') desc, a.created_at desc;
end;
$$;

create or replace function public.admin_list_referrers()
returns table(
  user_id uuid, email text, display_name text, referral_code text,
  referred_count integer, total_commission integer, pending_commission integer, paid_commission integer
)
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  return query
    select
      p.id,
      u.email::text,
      p.display_name,
      p.referral_code,
      (select count(*)::int from public.referral_attributions ra where ra.referrer_user_id = p.id),
      coalesce((select sum(commission_amount)::int from public.referral_commissions rc where rc.referrer_user_id = p.id and rc.status <> 'void'), 0),
      coalesce((select sum(commission_amount)::int from public.referral_commissions rc where rc.referrer_user_id = p.id and rc.status = 'approved'), 0),
      coalesce((select sum(commission_amount)::int from public.referral_commissions rc where rc.referrer_user_id = p.id and rc.status = 'paid'), 0)
    from public.profiles p
    join auth.users u on u.id = p.id
    where exists (select 1 from public.referral_attributions ra2 where ra2.referrer_user_id = p.id)
       or exists (select 1 from public.referral_commissions rc2 where rc2.referrer_user_id = p.id)
    order by (select count(*) from public.referral_attributions ra3 where ra3.referrer_user_id = p.id) desc, p.created_at desc;
end;
$$;

create or replace function public.admin_list_payouts()
returns table(
  id uuid, user_id uuid, email text, display_name text, amount integer, method text,
  destination text, holder text, status text, note text, created_at timestamptz, processed_at timestamptz
)
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  return query
    select
      po.id, po.user_id, u.email::text, p.display_name, po.amount, po.method,
      po.destination, po.holder, po.status, po.note, po.created_at, po.processed_at
    from public.payouts po
    join auth.users u on u.id = po.user_id
    left join public.profiles p on p.id = po.user_id
    order by po.created_at desc;
end;
$$;

grant execute on function public.admin_dashboard_stats() to authenticated;
grant execute on function public.admin_list_members() to authenticated;
grant execute on function public.admin_list_lpf_applications() to authenticated;
grant execute on function public.admin_list_referrers() to authenticated;
grant execute on function public.admin_list_payouts() to authenticated;

commit;
