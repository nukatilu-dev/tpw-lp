BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS marketing_status text NOT NULL DEFAULT 'OFF';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND conname = 'profiles_marketing_status_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_marketing_status_check
      CHECK (marketing_status IN ('ON', 'OFF'));
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.tpw_user_has_lpf_domain_entitlement(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    LEFT JOIN public.memberships m ON m.user_id = p.id
    WHERE p.id = p_user_id
      AND (
        p.marketing_status = 'ON'
        OR (m.membership_type = 'lpf' AND m.status = 'active')
      )
  );
$$;

REVOKE ALL ON FUNCTION public.tpw_user_has_lpf_domain_entitlement(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_lpf_entitlement()
RETURNS TABLE(
  influencer_lpf boolean,
  marketing_status text,
  can_use_lpf_domain boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  RETURN QUERY
    SELECT
      coalesce(m.membership_type = 'lpf' AND m.status = 'active', false),
      coalesce(p.marketing_status, 'OFF'),
      coalesce(p.marketing_status = 'ON', false)
        OR coalesce(m.membership_type = 'lpf' AND m.status = 'active', false)
    FROM public.profiles p
    LEFT JOIN public.memberships m ON m.user_id = p.id
    WHERE p.id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_marketing_status()
RETURNS TABLE(user_id uuid, marketing_status text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin permission required';
  END IF;

  RETURN QUERY
    SELECT p.id, coalesce(p.marketing_status, 'OFF')
    FROM public.profiles p
    ORDER BY p.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_marketing_status(p_user_id uuid, p_status text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text := upper(trim(coalesce(p_status, '')));
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Owner permission required';
  END IF;

  IF v_status NOT IN ('ON', 'OFF') THEN
    RAISE EXCEPTION 'Marketing status must be ON or OFF';
  END IF;

  UPDATE public.profiles
  SET marketing_status = v_status
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Client not found';
  END IF;

  INSERT INTO public.admin_audit_logs (actor_id, action, metadata)
  VALUES (
    auth.uid(),
    'marketing_status_changed',
    jsonb_build_object('client_id', p_user_id, 'marketing_status', v_status)
  );

  RETURN jsonb_build_object('success', true, 'user_id', p_user_id, 'marketing_status', v_status);
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_lpf_entitlement() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_list_marketing_status() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_marketing_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_lpf_entitlement() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_marketing_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_marketing_status(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.tpw_guard_marketing_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.marketing_status <> 'OFF'
      AND NOT coalesce(public.is_admin(), false) THEN
      RAISE EXCEPTION 'Only the Owner may assign marketing_status';
    END IF;
  ELSIF NEW.marketing_status IS DISTINCT FROM OLD.marketing_status
    AND NOT coalesce(public.is_admin(), false) THEN
      RAISE EXCEPTION 'Only the Owner may change marketing_status';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.tpw_guard_marketing_status_change() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'public.profiles'::regclass
      AND tgname = 'profiles_marketing_status_owner_only'
      AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER profiles_marketing_status_owner_only
      BEFORE INSERT OR UPDATE ON public.profiles
      FOR EACH ROW
      EXECUTE FUNCTION public.tpw_guard_marketing_status_change();
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.tpw_guard_lpf_domain_entitlement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.domain_type = 'lpf'
    AND NOT coalesce(public.is_admin(), false)
    AND NOT public.tpw_user_has_lpf_domain_entitlement(NEW.owner_id) THEN
    RAISE EXCEPTION 'LPF domain requires active Influencer or Marketing entitlement';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.tpw_guard_lpf_domain_entitlement() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'public.landing_pages'::regclass
      AND tgname = 'landing_pages_lpf_domain_entitlement'
      AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER landing_pages_lpf_domain_entitlement
      BEFORE INSERT OR UPDATE ON public.landing_pages
      FOR EACH ROW
      EXECUTE FUNCTION public.tpw_guard_lpf_domain_entitlement();
  END IF;
END;
$$;

COMMIT;