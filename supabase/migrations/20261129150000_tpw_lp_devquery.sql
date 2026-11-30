-- DEV TOOLING ONLY (development/testing). Removed in production by
-- 20261129190000_tpw_lp_drop_dev_helpers.sql. service_role only.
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

revoke all on function public._tpw_query(text) from public, anon, authenticated;
grant execute on function public._tpw_query(text) to service_role;
