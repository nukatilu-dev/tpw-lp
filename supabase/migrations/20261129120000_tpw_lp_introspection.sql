-- DEV TOOLING ONLY (development/testing). Production removes these functions in
-- 20261129190000_tpw_lp_drop_dev_helpers.sql. service_role only; never anon/authenticated.
create or replace function public._tpw_introspect()
returns table(kind text, name text, detail text)
language sql
security definer
set search_path = public, pg_catalog
as $$
  select 'function', p.proname, pg_get_functiondef(p.oid)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  union all
  select 'policy', tablename || ' | ' || policyname,
         'USING(' || coalesce(qual, '') || ') CHECK(' || coalesce(with_check, '') || ') roles=' || coalesce(array_to_string(roles, ','), '')
    from pg_policies
    where schemaname = 'public'
  union all
  select 'rls', c.relname, 'enabled=' || c.relrowsecurity::text || ' forced=' || c.relforcerowsecurity::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  order by 1, 2;
$$;

revoke all on function public._tpw_introspect() from public, anon, authenticated;
grant execute on function public._tpw_introspect() to service_role;
