-- Fix admin_list_payment_queue return types (amount/duration_months are smallint).
begin;

create or replace function public.admin_list_payment_queue()
returns table(
  payment_id uuid, order_id uuid, user_id uuid, email text, display_name text,
  page_title text, amount integer, duration_months integer, plan_status text,
  order_status text, payment_status text, proof_path text,
  submitted_at timestamptz, reviewed_at timestamptz, rejection_note text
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
      pay.id,
      o.id,
      o.user_id,
      u.email::text,
      p.display_name,
      lp.title,
      o.amount::integer,
      o.duration_months::integer,
      s.status,
      o.status,
      pay.status,
      pay.proof_path,
      pay.submitted_at,
      pay.reviewed_at,
      pay.rejection_note
    from public.subscription_payments pay
    join public.subscription_orders o on o.id = pay.order_id
    left join public.landing_pages lp on lp.id = o.landing_page_id
    left join public.profiles p on p.id = o.user_id
    left join public.subscriptions s on s.landing_page_id = o.landing_page_id
    join auth.users u on u.id = o.user_id
    order by (pay.status = 'submitted') desc, pay.submitted_at desc
    limit 200;
end;
$$;

grant execute on function public.admin_list_payment_queue() to authenticated;

commit;
