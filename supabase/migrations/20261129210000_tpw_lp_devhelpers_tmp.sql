-- DEV/TEST-ONLY helpers re-added temporarily to exercise the payment +
-- commission loop. Dropped again in 20261129220000_tpw_lp_drop_dev_helpers2.sql.
-- service_role only; never anon/authenticated.

create or replace function public._tpw_query(sql text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_catalog'
as $$
declare
  result jsonb;
begin
  execute 'select coalesce(jsonb_agg(t), ''[]''::jsonb) from (' || sql || ') t' into result;
  return result;
end;
$$;

create or replace function public._tpw_as(p_uid uuid, p_sql text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_catalog'
as $$
declare
  result jsonb;
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_uid::text, 'role', 'authenticated')::text,
    true
  );
  execute 'select coalesce(jsonb_agg(t), ''[]''::jsonb) from (' || p_sql || ') t'
    into result;
  return result;
end;
$$;

create or replace function public._tpw_exec(p_sql text)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_catalog'
as $$
declare
  affected integer;
begin
  execute p_sql;
  get diagnostics affected = row_count;
  return affected;
end;
$$;

revoke all on function public._tpw_query(text) from public, anon, authenticated;
revoke all on function public._tpw_as(uuid, text) from public, anon, authenticated;
revoke all on function public._tpw_exec(text) from public, anon, authenticated;
grant execute on function public._tpw_query(text) to service_role;
grant execute on function public._tpw_as(uuid, text) to service_role;
grant execute on function public._tpw_exec(text) to service_role;
