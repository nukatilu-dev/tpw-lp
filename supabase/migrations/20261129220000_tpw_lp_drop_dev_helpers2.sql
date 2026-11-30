-- Final cleanup: remove all temporary development/testing SQL helpers.
-- These functions must not remain in production.

begin;

drop function if exists public._tpw_introspect();
drop function if exists public._tpw_query(text);
drop function if exists public._tpw_as(uuid, text);
drop function if exists public._tpw_exec(text);

commit;
