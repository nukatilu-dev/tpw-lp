BEGIN;

-- A singleton registry makes the Owner identity explicit and immutable through
-- ordinary SQL/RPC access. This migration intentionally fails if the identity
-- does not match the approved UUID or the Auth user does not exist.
CREATE TABLE IF NOT EXISTS public.tpw_lp_owner_registry (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.tpw_lp_owner_registry FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public.tpw_lp_owner_registry ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.tpw_lp_reject_owner_registry_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'TPW-LP Owner identity is immutable';
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_reject_owner_registry_mutation() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tpw_lp_guard_owner_registry_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'TPW-LP Owner identity is immutable';
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_guard_owner_registry_row() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tpw_lp_owner_registry_immutable ON public.tpw_lp_owner_registry;
DROP TRIGGER IF EXISTS tpw_lp_owner_registry_no_truncate ON public.tpw_lp_owner_registry;
CREATE TRIGGER tpw_lp_owner_registry_immutable
  BEFORE INSERT OR UPDATE OR DELETE ON public.tpw_lp_owner_registry
  FOR EACH ROW EXECUTE FUNCTION public.tpw_lp_guard_owner_registry_row();
CREATE TRIGGER tpw_lp_owner_registry_no_truncate
  BEFORE TRUNCATE ON public.tpw_lp_owner_registry
  FOR EACH STATEMENT EXECUTE FUNCTION public.tpw_lp_reject_owner_registry_mutation();

-- The first insert is performed by the migration owner. A conflict is accepted
-- only when it already contains the same permanently approved identity.
DROP TRIGGER IF EXISTS tpw_lp_owner_registry_immutable ON public.tpw_lp_owner_registry;
INSERT INTO public.tpw_lp_owner_registry(singleton, owner_id)
SELECT true, '6d7c1a5c-429b-4109-a34d-44d9eb1296df'::uuid
WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = '6d7c1a5c-429b-4109-a34d-44d9eb1296df'::uuid)
ON CONFLICT (singleton) DO NOTHING;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tpw_lp_owner_registry
    WHERE singleton AND owner_id = '6d7c1a5c-429b-4109-a34d-44d9eb1296df'::uuid
  ) THEN
    RAISE EXCEPTION 'Owner UUID is missing, invalid, or conflicts with the existing immutable Owner';
  END IF;
END;
$$;
CREATE TRIGGER tpw_lp_owner_registry_immutable
  BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON public.tpw_lp_owner_registry
  FOR EACH STATEMENT EXECUTE FUNCTION public.tpw_lp_reject_owner_registry_mutation();

CREATE OR REPLACE FUNCTION public.tpw_lp_is_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT auth.uid() IS NOT NULL AND auth.uid() = (
    SELECT owner_id FROM public.tpw_lp_owner_registry WHERE singleton
  );
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_is_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tpw_lp_is_owner() TO authenticated;

-- Marketing control is an Owner capability. Admin status remains intact for
-- every other established Admin Console operation.
CREATE OR REPLACE FUNCTION public.admin_set_marketing_status(p_user_id uuid, p_status text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text := upper(trim(coalesce(p_status, '')));
BEGIN
  IF NOT public.tpw_lp_is_owner() THEN
    RAISE EXCEPTION 'Owner permission required';
  END IF;
  IF v_status NOT IN ('ON', 'OFF') THEN
    RAISE EXCEPTION 'Marketing status must be ON or OFF';
  END IF;

  UPDATE public.profiles SET marketing_status = v_status WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Client not found'; END IF;

  INSERT INTO public.admin_audit_logs(actor_id, action, metadata)
  VALUES (auth.uid(), 'marketing_status_changed',
    jsonb_build_object('client_id', p_user_id, 'marketing_status', v_status));
  RETURN jsonb_build_object('success', true, 'user_id', p_user_id, 'marketing_status', v_status);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_marketing_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_marketing_status(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.tpw_guard_marketing_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.marketing_status <> 'OFF' AND NOT public.tpw_lp_is_owner() THEN
      RAISE EXCEPTION 'Only the Owner may assign marketing_status';
    END IF;
  ELSIF NEW.marketing_status IS DISTINCT FROM OLD.marketing_status
    AND NOT public.tpw_lp_is_owner() THEN
    RAISE EXCEPTION 'Only the Owner may change marketing_status';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_guard_marketing_status_change() FROM PUBLIC, anon, authenticated;

-- Trial activation is deliberately excluded from profile lifecycle. It is
-- implemented only by the later server-validated account-trial Stage B RPC.

COMMIT;
