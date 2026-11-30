-- Remove DEV/TEST-ONLY helper functions so they never persist in production.
-- Idempotent: safe whether or not the helpers exist.
begin;

drop function if exists public._tpw_introspect();
drop function if exists public._tpw_query(text);
drop function if exists public._tpw_as(uuid, text);
drop function if exists public._tpw_exec(text);

commit;
