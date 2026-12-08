BEGIN;

-- Stage B remains intentionally inert unless historical reconciliation and a
-- live catalog/policy review have both been explicitly attested by an Admin.
DO $preflight$
DECLARE v_rollout public.tpw_lp_trial_rollout%ROWTYPE; v_submit_oid oid;
BEGIN
  LOCK TABLE auth.users IN SHARE MODE;
  SELECT * INTO v_rollout FROM public.tpw_lp_trial_rollout WHERE singleton FOR UPDATE;
  IF NOT FOUND OR v_rollout.manifest_verified_at IS NULL
     OR v_rollout.manifest_id IS NULL
     OR v_rollout.manifest_auth_user_count IS NULL
     OR v_rollout.contract_verified_at IS NULL
     OR v_rollout.contract_review_reference IS NULL
     OR v_rollout.backend_write_paths_verified IS DISTINCT FROM true
     OR v_rollout.history_sources_verified_at IS NULL
     OR v_rollout.history_sources_reference IS NULL
     OR v_rollout.submit_contract_verified_at IS NULL
     OR v_rollout.submit_test_reference IS NULL
     OR v_rollout.submit_tests_passed IS DISTINCT FROM true
     OR v_rollout.submit_contract_reference IS NULL
     OR v_rollout.submit_expected_status IS DISTINCT FROM 'pending_review'
     OR v_rollout.submit_contract_definition_hash IS NULL THEN
    RAISE EXCEPTION 'Trial Stage B blocked: verify legacy manifest, live contract, and submit RPC staging contract/tests first';
  END IF;
  IF to_regprocedure('public.is_admin()') IS NULL OR to_regclass('auth.users') IS NULL
     OR to_regclass('public.landing_pages') IS NULL OR to_regclass('public.subscriptions') IS NULL
     OR to_regclass('storage.objects') IS NULL
     OR to_regclass('public.tpw_lp_trial_manifest_accounts') IS NULL THEN
    RAISE EXCEPTION 'Trial Stage B blocked: required live dependencies are missing';
  END IF;
  v_submit_oid := to_regprocedure('public.submit_landing_page(uuid)')::oid;
  IF v_submit_oid IS NULL OR md5(pg_get_functiondef(v_submit_oid)) IS DISTINCT FROM v_rollout.submit_contract_definition_hash THEN
    RAISE EXCEPTION 'Trial Stage B blocked: submit_landing_page(uuid) is absent or changed since successful staging review';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p WHERE p.oid=v_submit_oid AND p.proargnames[1]='p_page_id'
  ) THEN RAISE EXCEPTION 'Trial Stage B blocked: submit_landing_page argument contract differs'; END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='landing_pages' AND column_name='owner_id')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='landing_pages' AND column_name='status')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='landing_pages' AND column_name='deleted_at')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='subscriptions' AND column_name='landing_page_id')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='subscriptions' AND column_name='user_id')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='subscriptions' AND column_name='status')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='subscriptions' AND column_name='starts_at')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='subscriptions' AND column_name='expires_at') THEN
    RAISE EXCEPTION 'Trial Stage B blocked: page/subscription schema differs from the reviewed contract';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='website-assets' AND public IS TRUE) THEN
    RAISE EXCEPTION 'Trial Stage B blocked: expected public website-assets bucket is missing or not public';
  END IF;
  IF EXISTS (
    SELECT 1 FROM auth.users u
    LEFT JOIN public.tpw_lp_trial_eligibility e ON e.user_id=u.id
    WHERE e.user_id IS NULL
  ) THEN RAISE EXCEPTION 'Trial Stage B blocked: one or more legacy accounts lack explicit eligibility'; END IF;
  IF (SELECT count(*) FROM auth.users) IS DISTINCT FROM v_rollout.manifest_auth_user_count THEN
    RAISE EXCEPTION 'Trial Stage B blocked: Auth user set changed after manifest verification; verify again';
  END IF;
  IF EXISTS (
       SELECT id FROM auth.users
       EXCEPT
       SELECT user_id FROM public.tpw_lp_trial_manifest_accounts
       WHERE manifest_id=v_rollout.manifest_id
     ) OR EXISTS (
       SELECT user_id FROM public.tpw_lp_trial_manifest_accounts
       WHERE manifest_id=v_rollout.manifest_id
       EXCEPT
       SELECT id FROM auth.users
     ) THEN
    RAISE EXCEPTION 'Trial Stage B blocked: Auth identity set differs from the exact verified manifest roster';
  END IF;
  IF NOT (
       (EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='landing_pages' AND policyname='landing_pages_create_own')
        AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='landing_pages' AND policyname='landing_pages_update_own'))
       OR
       (EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='landing_pages' AND policyname='landing_pages_owner_insert')
        AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='landing_pages' AND policyname='landing_pages_owner_update'))
     ) OR NOT (
       (EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='tpw_lp_upload_own_images')
        AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='tpw_lp_update_own_images')
        AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='tpw_lp_delete_own_images'))
       OR
       (EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='website_assets_owner_insert')
        AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='website_assets_owner_update')
        AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='website_assets_owner_delete'))
     ) THEN
    RAISE EXCEPTION 'Trial Stage B blocked: recognized page or Storage owner-policy set is missing; reconcile exact policy names and definitions first';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='landing_pages'
             AND policyname IN ('tpw_lp_trial_landing_insert_guard','tpw_lp_trial_landing_update_guard','tpw_lp_entitled_landing_update'))
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
             AND policyname IN ('tpw_lp_trial_storage_insert_guard','tpw_lp_trial_storage_update_guard','tpw_lp_trial_storage_delete_guard')) THEN
    RAISE EXCEPTION 'Trial Stage B blocked: a trial guard policy name already exists; inspect definitions manually';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.landing_pages'::regclass AND tgname='tpw_lp_trial_write_guard') THEN
    RAISE EXCEPTION 'Trial Stage B blocked: trial trigger name already exists; inspect definition manually';
  END IF;
  IF to_regprocedure('public.tpw_lp_activate_my_trial()') IS NOT NULL
     OR to_regprocedure('public.tpw_lp_my_trial_status()') IS NOT NULL
     OR to_regprocedure('public.tpw_lp_can_edit_landing_page(uuid)') IS NOT NULL
     OR to_regprocedure('public.tpw_lp_can_edit_storage_object(text)') IS NOT NULL
     OR to_regprocedure('public.tpw_lp_enforce_landing_page_entitlement()') IS NOT NULL
     OR to_regprocedure('public.tpw_lp_admin_list_trial_status()') IS NOT NULL THEN
    RAISE EXCEPTION 'Trial Stage B blocked: a function name is already occupied; inspect definitions before migration';
  END IF;
END
$preflight$;

-- Launch timestamp is immutable and begins the 168-hour activation window for
-- eligible accounts. Existing unknown/ineligible accounts remain denied.
UPDATE public.tpw_lp_trial_rollout
SET launched_at=statement_timestamp()
WHERE singleton AND launched_at IS NULL;

CREATE FUNCTION public.tpw_lp_activate_my_trial()
RETURNS TABLE(trial_started_at timestamptz, trial_expires_at timestamptz, trial_active boolean, days_remaining integer, activation_state text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog, public, auth, pg_temp
AS $$
DECLARE v_uid uuid := auth.uid(); v_confirmed timestamptz; v_launch timestamptz;
        v_created timestamptz; v_eligible boolean := false;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authenticated session required'; END IF;
  SELECT email_confirmed_at, created_at INTO v_confirmed, v_created FROM auth.users WHERE id=v_uid FOR UPDATE;
  IF NOT FOUND OR v_confirmed IS NULL THEN RAISE EXCEPTION 'Confirmed account required'; END IF;
  SELECT launched_at INTO v_launch FROM public.tpw_lp_trial_rollout WHERE singleton;
  IF v_launch IS NULL THEN RAISE EXCEPTION 'Trial rollout is not active'; END IF;
  IF v_created >= v_launch THEN
    v_eligible := true;
  ELSE
    SELECT decision='eligible' INTO v_eligible FROM public.tpw_lp_trial_eligibility WHERE user_id=v_uid;
    v_eligible := coalesce(v_eligible,false);
  END IF;
  IF v_eligible THEN
    INSERT INTO public.tpw_lp_account_trials(user_id,started_at,expires_at,grant_source)
    VALUES(v_uid,statement_timestamp(),statement_timestamp()+interval '168 hours',
           CASE WHEN v_created >= v_launch THEN 'new_account' ELSE 'legacy_preserved' END)
    ON CONFLICT(user_id) DO NOTHING;
    IF FOUND THEN
      INSERT INTO public.tpw_lp_trial_eligibility_audit(user_id,event_type,decision,basis,reason,actor_id)
      VALUES(v_uid,'trial_granted','eligible',CASE WHEN v_created >= v_launch THEN 'post_launch_account' ELSE 'verified_legacy_eligibility' END,
             'First server-validated trial activation',v_uid);
    END IF;
  END IF;
  RETURN QUERY SELECT t.started_at,t.expires_at,(t.expires_at>statement_timestamp()),
      CASE WHEN t.expires_at>statement_timestamp() THEN ceil(extract(epoch FROM (t.expires_at-statement_timestamp()))/86400)::integer ELSE 0 END,
      CASE WHEN t.user_id IS NOT NULL AND t.expires_at>statement_timestamp() THEN 'active'
           WHEN t.user_id IS NOT NULL THEN 'expired'
           WHEN v_eligible THEN 'eligible_not_activated' ELSE 'not_eligible_or_unknown' END
  FROM (SELECT 1) seed LEFT JOIN public.tpw_lp_account_trials t ON t.user_id=v_uid;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_activate_my_trial() FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tpw_lp_activate_my_trial() TO authenticated;

CREATE FUNCTION public.tpw_lp_my_trial_status()
RETURNS TABLE(trial_started_at timestamptz,trial_expires_at timestamptz,trial_active boolean,days_remaining integer,activation_state text,can_create_page boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public,auth,pg_temp
AS $$
DECLARE v_uid uuid:=auth.uid(); v_created timestamptz; v_confirmed timestamptz;
        v_launch timestamptz; v_eligible boolean:=false; v_trial public.tpw_lp_account_trials%ROWTYPE;
BEGIN
 IF v_uid IS NULL THEN RETURN; END IF;
 SELECT created_at,email_confirmed_at INTO v_created,v_confirmed FROM auth.users WHERE id=v_uid;
 SELECT launched_at INTO v_launch FROM public.tpw_lp_trial_rollout WHERE singleton;
 SELECT * INTO v_trial FROM public.tpw_lp_account_trials WHERE user_id=v_uid;
 IF v_trial.user_id IS NOT NULL THEN
   RETURN QUERY SELECT v_trial.started_at,v_trial.expires_at,v_trial.expires_at>statement_timestamp(),
     CASE WHEN v_trial.expires_at>statement_timestamp() THEN ceil(extract(epoch FROM(v_trial.expires_at-statement_timestamp()))/86400)::integer ELSE 0 END,
     CASE WHEN v_trial.expires_at>statement_timestamp() THEN 'active' ELSE 'expired' END,
     v_trial.expires_at>statement_timestamp();
 ELSE
   IF v_launch IS NOT NULL AND v_confirmed IS NOT NULL THEN
     IF v_created>=v_launch THEN v_eligible:=true;
     ELSE SELECT decision='eligible' INTO v_eligible FROM public.tpw_lp_trial_eligibility WHERE user_id=v_uid;
     END IF;
   END IF;
   RETURN QUERY SELECT NULL::timestamptz,NULL::timestamptz,false,0,
     CASE WHEN v_eligible THEN 'eligible_not_activated' ELSE 'not_eligible_or_unknown' END,false;
 END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_my_trial_status() FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tpw_lp_my_trial_status() TO authenticated;

CREATE FUNCTION public.tpw_lp_can_edit_landing_page(p_page_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public,auth,pg_temp
AS $$
 SELECT auth.uid() IS NOT NULL AND (
   public.is_admin() OR EXISTS (
     SELECT 1 FROM public.landing_pages lp
     WHERE lp.id=p_page_id AND lp.owner_id=auth.uid() AND lp.deleted_at IS NULL
       AND (
         EXISTS (SELECT 1 FROM public.tpw_lp_account_trials t
                 WHERE t.user_id=auth.uid() AND t.expires_at>statement_timestamp())
         OR EXISTS (SELECT 1 FROM public.subscriptions s
                    WHERE s.landing_page_id=lp.id AND s.user_id=auth.uid()
                      AND s.status IN ('active','trial')
                      AND s.starts_at<=statement_timestamp() AND s.expires_at>statement_timestamp())
       )
   )
 )
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_can_edit_landing_page(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tpw_lp_can_edit_landing_page(uuid) TO authenticated;

CREATE FUNCTION public.tpw_lp_can_edit_storage_object(p_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public,auth,pg_temp
AS $$
 SELECT auth.uid() IS NOT NULL AND (
   -- Profile avatars share the public bucket but are not LP assets. Preserve
   -- the existing exact owner-root avatar path; all other writes must name an
   -- actual owned page and pass that page's entitlement check.
   (split_part(p_name,'/',1)=auth.uid()::text
    AND array_length(string_to_array(p_name,'/'),1)=2
    AND split_part(p_name,'/',2) ~ '^avatar-[0-9]+\.(jpg|png|webp)$')
   OR
   (split_part(p_name,'/',1)=auth.uid()::text
    AND split_part(p_name,'/',2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.tpw_lp_can_edit_landing_page(split_part(p_name,'/',2)::uuid))
 )
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_can_edit_storage_object(text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tpw_lp_can_edit_storage_object(text) TO authenticated;

CREATE FUNCTION public.tpw_lp_admin_list_trial_status()
RETURNS TABLE(user_id uuid,trial_started_at timestamptz,trial_expires_at timestamptz,trial_active boolean,days_remaining integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public,auth,pg_temp
AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Admin permission required'; END IF;
 RETURN QUERY SELECT t.user_id,t.started_at,t.expires_at,t.expires_at>statement_timestamp(),
   CASE WHEN t.expires_at>statement_timestamp() THEN ceil(extract(epoch FROM(t.expires_at-statement_timestamp()))/86400)::integer ELSE 0 END
 FROM public.tpw_lp_account_trials t ORDER BY t.started_at DESC;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_admin_list_trial_status() FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tpw_lp_admin_list_trial_status() TO authenticated;

CREATE FUNCTION public.tpw_lp_enforce_landing_page_entitlement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,auth,pg_temp
AS $$
DECLARE v_uid uuid:=auth.uid(); v_page uuid; v_allowed boolean:=false;
BEGIN
  IF public.is_admin() THEN RETURN NEW; END IF;
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authenticated owner session required'; END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.owner_id IS DISTINCT FROM v_uid THEN RAISE EXCEPTION 'Landing page owner mismatch'; END IF;
    SELECT EXISTS(SELECT 1 FROM public.tpw_lp_account_trials t WHERE t.user_id=v_uid AND t.expires_at>statement_timestamp()) INTO v_allowed;
    IF NOT v_allowed THEN RAISE EXCEPTION 'An active account trial is required to create a landing page'; END IF;
    RETURN NEW;
  END IF;
  IF TG_OP='UPDATE' THEN
    IF OLD.owner_id IS DISTINCT FROM v_uid OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN RAISE EXCEPTION 'Landing page owner mismatch'; END IF;
    v_page:=OLD.id;
    -- Preserve the established owner-only withdraw and takedown RPCs. These
    -- transitions only reduce exposure or return a queued page to draft; they
    -- cannot be used to change page content without entitlement.
    IF OLD.status='pending_review' AND NEW.status='draft'
       AND NEW.title IS NOT DISTINCT FROM OLD.title
       AND NEW.slug IS NOT DISTINCT FROM OLD.slug
       AND NEW.template_key IS NOT DISTINCT FROM OLD.template_key
       AND NEW.content IS NOT DISTINCT FROM OLD.content
       AND NEW.domain_type IS NOT DISTINCT FROM OLD.domain_type
       AND NEW.deleted_at IS NOT DISTINCT FROM OLD.deleted_at
       AND NEW.revision_of IS NOT DISTINCT FROM OLD.revision_of
       AND NEW.reviewer_id IS NULL AND NEW.reviewed_at IS NULL AND NEW.review_note IS NULL THEN
      RETURN NEW;
    END IF;
    IF OLD.status='published' AND NEW.status='taken_down'
       AND NEW.title IS NOT DISTINCT FROM OLD.title
       AND NEW.slug IS NOT DISTINCT FROM OLD.slug
       AND NEW.template_key IS NOT DISTINCT FROM OLD.template_key
       AND NEW.content IS NOT DISTINCT FROM OLD.content
       AND NEW.domain_type IS NOT DISTINCT FROM OLD.domain_type
       AND NEW.deleted_at IS NOT DISTINCT FROM OLD.deleted_at
       AND NEW.revision_of IS NOT DISTINCT FROM OLD.revision_of
       AND NEW.review_note IS NOT DISTINCT FROM OLD.review_note
       AND NEW.reviewer_id IS NOT DISTINCT FROM OLD.reviewer_id
       AND NEW.reviewed_at IS NOT DISTINCT FROM OLD.reviewed_at
       AND NEW.published_at IS NOT DISTINCT FROM OLD.published_at THEN
      RETURN NEW;
    END IF;
    SELECT public.tpw_lp_can_edit_landing_page(v_page) INTO v_allowed;
    IF NOT v_allowed THEN RAISE EXCEPTION 'An active account trial or page subscription is required to edit this landing page'; END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
         (OLD.status IN ('draft','rejected','taken_down') AND NEW.status='pending_review')
         OR (OLD.status='pending_review' AND NEW.status='draft')
         OR (OLD.status='published' AND NEW.status='taken_down')
       ) THEN
      RAISE EXCEPTION 'Use the existing submission or Admin workflow for status changes';
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_enforce_landing_page_entitlement() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER tpw_lp_trial_write_guard BEFORE INSERT OR UPDATE ON public.landing_pages
FOR EACH ROW EXECUTE FUNCTION public.tpw_lp_enforce_landing_page_entitlement();

-- ADDITIVE restrictive policies combine with the existing permissive policies;
-- no existing owner/Admin/public policy is dropped or rewritten.
CREATE POLICY tpw_lp_trial_landing_insert_guard ON public.landing_pages AS RESTRICTIVE
FOR INSERT TO authenticated WITH CHECK (public.is_admin() OR EXISTS(
 SELECT 1 FROM public.tpw_lp_my_trial_status() AS trial_status WHERE trial_status.can_create_page IS TRUE));
CREATE POLICY tpw_lp_trial_landing_update_guard ON public.landing_pages AS RESTRICTIVE
FOR UPDATE TO authenticated USING (public.is_admin() OR public.tpw_lp_can_edit_landing_page(id))
WITH CHECK (public.is_admin() OR public.tpw_lp_can_edit_landing_page(id));

-- Production owner policies intentionally restrict owner updates to draft,
-- rejected, and taken_down rows. Add the entitlement-bound owner path required
-- for editing every owned page state; owner_id and entitlement are checked on
-- both the old and new row, and the trigger above still protects status changes.
CREATE POLICY tpw_lp_entitled_landing_update ON public.landing_pages
FOR UPDATE TO authenticated
USING (owner_id=auth.uid() AND deleted_at IS NULL AND public.tpw_lp_can_edit_landing_page(id))
WITH CHECK (owner_id=auth.uid() AND deleted_at IS NULL AND public.tpw_lp_can_edit_landing_page(id));

-- Existing LP object paths are owner UUID/page UUID first. This lets the
-- entitlement helper enforce the exact page subscription after account trial
-- expiry. Owner-root avatar paths are retained separately because avatars are
-- profile assets, not LP content. Public SELECT policies are untouched.
CREATE POLICY tpw_lp_trial_storage_insert_guard ON storage.objects AS RESTRICTIVE
FOR INSERT TO authenticated WITH CHECK (bucket_id<>'website-assets' OR public.is_admin() OR
 public.tpw_lp_can_edit_storage_object(name));
CREATE POLICY tpw_lp_trial_storage_update_guard ON storage.objects AS RESTRICTIVE
FOR UPDATE TO authenticated USING (bucket_id<>'website-assets' OR public.is_admin() OR
 public.tpw_lp_can_edit_storage_object(name))
WITH CHECK (bucket_id<>'website-assets' OR public.is_admin() OR
 public.tpw_lp_can_edit_storage_object(name));
CREATE POLICY tpw_lp_trial_storage_delete_guard ON storage.objects AS RESTRICTIVE
FOR DELETE TO authenticated USING (bucket_id<>'website-assets' OR public.is_admin() OR
 public.tpw_lp_can_edit_storage_object(name));

COMMIT;
