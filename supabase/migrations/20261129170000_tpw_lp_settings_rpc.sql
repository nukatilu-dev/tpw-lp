-- TPW-LP system settings write RPC (Master Spec M10).
begin;

create or replace function public.admin_update_setting(p_key text, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_key text := lower(trim(coalesce(p_key, '')));
begin
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  if v_key = '' then
    raise exception 'Key pengaturan tidak valid';
  end if;

  if p_value is null then
    raise exception 'Nilai pengaturan tidak valid';
  end if;

  insert into public.system_settings (key, value, updated_at, updated_by)
  values (v_key, p_value, now(), auth.uid())
  on conflict (key) do update
    set value = excluded.value, updated_at = now(), updated_by = auth.uid();

  insert into public.admin_audit_logs (actor_id, action, metadata)
  values (auth.uid(), 'setting_updated', jsonb_build_object('key', v_key));

  return jsonb_build_object('success', true, 'key', v_key);
end;
$$;

grant execute on function public.admin_update_setting(text, jsonb) to authenticated;

commit;
