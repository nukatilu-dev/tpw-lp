-- Disposable local test. Run after Stage A and before Stage B. Uses no customer
-- output and rolls back all changes. Requires one confirmed Admin and another
-- confirmed Auth test identity with no trial grant.
BEGIN;
DO $$
DECLARE v_admin uuid; v_user uuid; v_candidate uuid;
        v_manifest timestamptz; v_manifest_id uuid; v_first_manifest_id uuid;
        v_before integer; v_after integer;
        v_sources jsonb := '{
          "profile_trial_timestamps":{"status":"unknown","reference":"test-unverified-profile"},
          "page_subscription_trials":{"status":"unknown","reference":"test-unverified-subscriptions"},
          "trial_orders_entitlements":{"status":"unknown","reference":"test-unverified-orders"},
          "audit_security_grants":{"status":"unknown","reference":"test-unverified-audit"}
        }'::jsonb;
BEGIN
  FOR v_candidate IN SELECT u.id FROM auth.users u WHERE u.email_confirmed_at IS NOT NULL LOOP
    PERFORM set_config('request.jwt.claim.sub',v_candidate::text,true);
    IF public.is_admin() THEN v_admin:=v_candidate; EXIT; END IF;
  END LOOP;
  IF v_admin IS NULL THEN RAISE EXCEPTION 'Fixture requires a confirmed Admin Auth identity'; END IF;
  SELECT u.id INTO v_user FROM auth.users u
  WHERE u.email_confirmed_at IS NOT NULL AND u.id<>v_admin
    AND NOT EXISTS(SELECT 1 FROM public.tpw_lp_account_trials t WHERE t.user_id=u.id)
  ORDER BY u.created_at LIMIT 1;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Fixture requires a separate confirmed Auth identity'; END IF;

  PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
  PERFORM 1 FROM public.tpw_lp_admin_verify_trial_manifest('manifest-integrity-test-before-review');
  SELECT manifest_verified_at,manifest_id INTO v_manifest,v_first_manifest_id
  FROM public.tpw_lp_trial_rollout WHERE singleton;
  IF v_manifest IS NULL THEN RAISE EXCEPTION 'Manifest did not verify before eligibility change'; END IF;
  IF EXISTS (SELECT id FROM auth.users EXCEPT
             SELECT user_id FROM public.tpw_lp_trial_manifest_accounts WHERE manifest_id=v_first_manifest_id)
     OR EXISTS (SELECT user_id FROM public.tpw_lp_trial_manifest_accounts WHERE manifest_id=v_first_manifest_id
                EXCEPT SELECT id FROM auth.users) THEN
    RAISE EXCEPTION 'Manifest did not preserve the exact Auth identity set';
  END IF;
  SELECT count(*) INTO v_before FROM public.tpw_lp_trial_eligibility_audit
    WHERE user_id=v_user AND event_type='manifest_invalidated';

  PERFORM public.tpw_lp_admin_record_legacy_eligibility(
    v_user,'unknown','source_history_incomplete','Test review leaves history unresolved',
    ARRAY['manifest-integrity-test-ref'],false,v_sources
  );
  SELECT manifest_verified_at,manifest_id INTO v_manifest,v_manifest_id
  FROM public.tpw_lp_trial_rollout WHERE singleton;
  IF v_manifest IS NOT NULL OR v_manifest_id IS NOT NULL THEN
    RAISE EXCEPTION 'Eligibility change left stale manifest verified';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tpw_lp_trial_manifest_accounts WHERE manifest_id=v_first_manifest_id) THEN
    RAISE EXCEPTION 'Manifest invalidation erased the historical identity snapshot';
  END IF;
  SELECT count(*) INTO v_after FROM public.tpw_lp_trial_eligibility_audit
    WHERE user_id=v_user AND event_type='manifest_invalidated';
  IF v_after<>v_before+1 THEN RAISE EXCEPTION 'Manifest invalidation event was not appended'; END IF;

  -- Reverification is required after the decision change; prior audit rows stay.
  PERFORM 1 FROM public.tpw_lp_admin_verify_trial_manifest('manifest-integrity-test-reverified');
  SELECT manifest_verified_at,manifest_id INTO v_manifest,v_manifest_id
  FROM public.tpw_lp_trial_rollout WHERE singleton;
  IF v_manifest IS NULL THEN RAISE EXCEPTION 'Manifest could not be reverified after reconciliation'; END IF;
  IF v_manifest_id IS NULL OR v_manifest_id=v_first_manifest_id THEN
    RAISE EXCEPTION 'Reverification did not create a new manifest identity snapshot';
  END IF;
  IF (SELECT count(*) FROM public.tpw_lp_trial_eligibility_audit
      WHERE event_type IN ('manifest_verified','manifest_invalidated')) < 3 THEN
    RAISE EXCEPTION 'Manifest verification history was not preserved';
  END IF;
END
$$;
ROLLBACK;
