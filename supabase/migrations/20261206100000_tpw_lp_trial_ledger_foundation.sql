BEGIN;

-- Stage A: inert data foundation only. This transaction does not activate a
-- trial, change any existing entitlement, or modify Auth/profile/page/storage
-- policy behavior. It is intentionally additive and is not run automatically.

DO $preflight$
BEGIN
  IF to_regclass('auth.users') IS NULL OR to_regprocedure('public.is_admin()') IS NULL THEN
    RAISE EXCEPTION 'Trial foundation preflight failed: auth.users or public.is_admin() is missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'auth' AND table_name = 'users'
      AND column_name IN ('id', 'created_at', 'email_confirmed_at')
    GROUP BY table_name HAVING count(DISTINCT column_name) = 3
  ) THEN
    RAISE EXCEPTION 'Trial foundation preflight failed: expected Auth user columns are unavailable';
  END IF;
END
$preflight$;

CREATE TABLE public.tpw_lp_trial_rollout (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  stage_a_started_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  launched_at timestamptz,
  manifest_verified_at timestamptz,
  manifest_verified_by uuid,
  manifest_id uuid,
  manifest_auth_user_count bigint,
  contract_verified_at timestamptz,
  contract_verified_by uuid,
  contract_review_reference text,
  backend_write_paths_verified boolean,
  history_sources_verified_at timestamptz,
  history_sources_verified_by uuid,
  history_sources_reference text,
  submit_contract_verified_at timestamptz,
  submit_contract_verified_by uuid,
  submit_contract_reference text,
  submit_test_reference text,
  submit_tests_passed boolean,
  submit_expected_status text,
  submit_contract_definition_hash text,
  CONSTRAINT tpw_lp_trial_rollout_launch_after_stage_a
    CHECK (launched_at IS NULL OR launched_at >= stage_a_started_at),
  CONSTRAINT tpw_lp_trial_rollout_manifest_pair
    CHECK ((manifest_verified_at IS NULL) = (manifest_verified_by IS NULL)
       AND (manifest_verified_at IS NULL) = (manifest_auth_user_count IS NULL)
       AND (manifest_verified_at IS NULL) = (manifest_id IS NULL)),
  CONSTRAINT tpw_lp_trial_rollout_contract_pair
    CHECK ((contract_verified_at IS NULL) = (contract_verified_by IS NULL)),
  CONSTRAINT tpw_lp_trial_rollout_submit_review_pair
    CHECK ((submit_contract_verified_at IS NULL) = (submit_contract_verified_by IS NULL))
);
INSERT INTO public.tpw_lp_trial_rollout(singleton) VALUES (true);
ALTER TABLE public.tpw_lp_trial_rollout ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tpw_lp_trial_rollout FROM PUBLIC, anon, authenticated, service_role;

-- Immutable, exact Auth-ID roster for each verified manifest. Historical
-- snapshots remain available after a manifest is invalidated and reverified.
CREATE TABLE public.tpw_lp_trial_manifest_accounts (
  manifest_id uuid NOT NULL,
  user_id uuid NOT NULL,
  PRIMARY KEY (manifest_id, user_id)
);
ALTER TABLE public.tpw_lp_trial_manifest_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tpw_lp_trial_manifest_accounts FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.tpw_lp_account_trials (
  user_id uuid PRIMARY KEY,
  started_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  grant_source text NOT NULL CHECK (grant_source IN ('new_account', 'legacy_preserved')),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  CONSTRAINT tpw_lp_account_trials_positive_window CHECK (expires_at > started_at),
  CONSTRAINT tpw_lp_account_trials_exact_168h
    CHECK (expires_at = started_at + interval '168 hours')
);
-- No FK with ON DELETE CASCADE: a deleted Auth row must not erase proof that
-- this UUID already received a trial. Cross-UUID identity policy is unresolved.
ALTER TABLE public.tpw_lp_account_trials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tpw_lp_account_trials FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.tpw_lp_trial_eligibility (
  user_id uuid PRIMARY KEY,
  decision text NOT NULL CHECK (decision IN ('eligible', 'ineligible', 'unknown')),
  basis text NOT NULL CHECK (basis IN (
    'verified_no_prior_trial', 'manual_evidence_review',
    'profile_trial_timestamp', 'subscription_trial_record',
    'trial_order_entitlement', 'audit_trial_grant',
    'insufficient_history', 'conflicting_history', 'source_history_incomplete'
  )),
  reason text NOT NULL,
  evidence_refs text[] NOT NULL DEFAULT '{}',
  source_review jsonb NOT NULL DEFAULT '{}',
  reviewed_by uuid,
  reviewed_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
ALTER TABLE public.tpw_lp_trial_eligibility ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tpw_lp_trial_eligibility FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.tpw_lp_trial_eligibility_audit (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  event_type text NOT NULL CHECK (event_type IN (
    'eligibility_decision', 'unknown_seeded', 'manifest_verified',
    'manifest_invalidated', 'contract_verified', 'history_sources_verified',
    'submit_contract_verified', 'trial_granted'
  )),
  decision text CHECK (decision IS NULL OR decision IN ('eligible', 'ineligible', 'unknown')),
  basis text,
  reason text,
  evidence_refs text[] NOT NULL DEFAULT '{}',
  source_review jsonb NOT NULL DEFAULT '{}',
  actor_id uuid,
  recorded_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
ALTER TABLE public.tpw_lp_trial_eligibility_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tpw_lp_trial_eligibility_audit FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.tpw_lp_trial_audit_is_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Trial audit history is append-only';
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_trial_audit_is_immutable() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER tpw_lp_trial_audit_no_mutation
  BEFORE UPDATE OR DELETE ON public.tpw_lp_trial_eligibility_audit
  FOR EACH ROW EXECUTE FUNCTION public.tpw_lp_trial_audit_is_immutable();
CREATE TRIGGER tpw_lp_trial_audit_no_truncate
  BEFORE TRUNCATE ON public.tpw_lp_trial_eligibility_audit
  FOR EACH STATEMENT EXECUTE FUNCTION public.tpw_lp_trial_audit_is_immutable();
CREATE TRIGGER tpw_lp_trial_manifest_accounts_no_mutation
  BEFORE UPDATE OR DELETE ON public.tpw_lp_trial_manifest_accounts
  FOR EACH ROW EXECUTE FUNCTION public.tpw_lp_trial_audit_is_immutable();
CREATE TRIGGER tpw_lp_trial_manifest_accounts_no_truncate
  BEFORE TRUNCATE ON public.tpw_lp_trial_manifest_accounts
  FOR EACH STATEMENT EXECUTE FUNCTION public.tpw_lp_trial_audit_is_immutable();

CREATE FUNCTION public.tpw_lp_trial_ledger_is_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'A granted trial cannot be updated or deleted';
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_trial_ledger_is_immutable() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER tpw_lp_account_trials_no_mutation
  BEFORE UPDATE OR DELETE ON public.tpw_lp_account_trials
  FOR EACH ROW EXECUTE FUNCTION public.tpw_lp_trial_ledger_is_immutable();
CREATE TRIGGER tpw_lp_account_trials_no_truncate
  BEFORE TRUNCATE ON public.tpw_lp_account_trials
  FOR EACH STATEMENT EXECUTE FUNCTION public.tpw_lp_trial_ledger_is_immutable();

-- At foundation time every existing identity is unresolved. No row absence is
-- interpreted as evidence of eligibility. Log each seeded unknown disposition.
WITH seeded AS (
  INSERT INTO public.tpw_lp_trial_eligibility
    (user_id, decision, basis, reason, evidence_refs, source_review, reviewed_by)
  SELECT u.id, 'unknown', 'insufficient_history',
         'Awaiting historical trial reconciliation', '{}',
         '{"profile_trial_timestamps":{"status":"unknown","reference":"unreviewed"},"page_subscription_trials":{"status":"unknown","reference":"unreviewed"},"trial_orders_entitlements":{"status":"unknown","reference":"unreviewed"},"audit_security_grants":{"status":"unknown","reference":"unreviewed"}}'::jsonb,
         NULL
  FROM auth.users AS u
  CROSS JOIN public.tpw_lp_trial_rollout AS r
  WHERE r.singleton AND u.created_at < r.stage_a_started_at
  ON CONFLICT (user_id) DO NOTHING
  RETURNING user_id, decision, basis, reason, evidence_refs, source_review, reviewed_by
)
INSERT INTO public.tpw_lp_trial_eligibility_audit
  (user_id, event_type, decision, basis, reason, evidence_refs, source_review, actor_id)
SELECT user_id, 'unknown_seeded', decision, basis, reason, evidence_refs, source_review, reviewed_by
FROM seeded;

CREATE FUNCTION public.tpw_lp_admin_record_legacy_eligibility(
  p_user_id uuid,
  p_decision text,
  p_basis text,
  p_reason text,
  p_evidence_refs text[] DEFAULT '{}',
  p_evidence_verified boolean DEFAULT false,
  p_source_review jsonb DEFAULT '{}'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_created_at timestamptz;
  v_launched_at timestamptz;
  v_prior_trial boolean := false;
  v_decision text := lower(btrim(coalesce(p_decision, '')));
  v_refs text[] := coalesce(p_evidence_refs, '{}');
  v_source_review jsonb := coalesce(p_source_review, '{}');
  v_source_key text;
  v_source_status text;
  v_source_ref text;
  v_has_prior boolean := false;
  v_has_unverified boolean := false;
  v_profile_row_exists boolean := false;
  v_profile_source_available boolean := false;
  v_profile_prior boolean := false;
  v_subscription_source_available boolean := false;
  v_subscription_prior boolean := false;
  v_existing_decision text;
  v_existing_basis text;
  v_existing_reason text;
  v_existing_refs text[];
  v_existing_review jsonb;
  v_manifest_verified_at timestamptz;
  v_history_sources_verified_at timestamptz;
BEGIN
  IF v_actor IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin permission required';
  END IF;
  IF v_decision NOT IN ('eligible', 'ineligible', 'unknown') THEN
    RAISE EXCEPTION 'Invalid eligibility decision';
  END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) < 8 OR length(p_reason) > 1000 THEN
    RAISE EXCEPTION 'A review reason between 8 and 1000 characters is required';
  END IF;
  IF cardinality(v_refs) > 20 OR EXISTS (
    SELECT 1 FROM unnest(v_refs) AS ref
    WHERE ref IS NULL OR length(btrim(ref)) < 3 OR length(ref) > 200
  ) THEN
    RAISE EXCEPTION 'Evidence references must be opaque, nonempty, and limited';
  END IF;

  -- Global lock order: Auth table, rollout row, then individual Auth row.
  -- Stage A verification and Stage B use this same order. The table lock
  -- prevents account additions/deletions while the review and manifest state
  -- are serialized.
  LOCK TABLE auth.users IN SHARE MODE;
  SELECT r.launched_at, r.manifest_verified_at, r.history_sources_verified_at
    INTO v_launched_at, v_manifest_verified_at, v_history_sources_verified_at
  FROM public.tpw_lp_trial_rollout AS r WHERE r.singleton FOR UPDATE;
  SELECT u.created_at INTO v_created_at
  FROM auth.users AS u WHERE u.id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Auth account not found'; END IF;
  IF v_launched_at IS NOT NULL AND v_created_at >= v_launched_at THEN
    RAISE EXCEPTION 'Legacy eligibility review is only for pre-launch accounts';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tpw_lp_account_trials t WHERE t.user_id = p_user_id) THEN
    RAISE EXCEPTION 'Eligibility is immutable after any trial grant';
  END IF;
  IF v_decision <> 'unknown' AND v_history_sources_verified_at IS NULL THEN
    RAISE EXCEPTION 'Review and attest the complete historical trial source inventory before deciding eligible or ineligible';
  END IF;

  IF jsonb_typeof(v_source_review) <> 'object'
     OR (SELECT count(*) FROM jsonb_object_keys(v_source_review)) <> 4
     OR NOT (v_source_review ?& ARRAY[
       'profile_trial_timestamps','page_subscription_trials',
       'trial_orders_entitlements','audit_security_grants'
     ]) THEN
    RAISE EXCEPTION 'Review each of the four historical trial evidence source classes explicitly';
  END IF;
  FOR v_source_key IN SELECT unnest(ARRAY[
    'profile_trial_timestamps','page_subscription_trials',
    'trial_orders_entitlements','audit_security_grants'
  ]) LOOP
    IF jsonb_typeof(v_source_review->v_source_key) <> 'object'
       OR (SELECT count(*) FROM jsonb_object_keys(v_source_review->v_source_key)) <> 2 THEN
      RAISE EXCEPTION 'Each evidence source needs a status and an opaque reference';
    END IF;
    v_source_status := v_source_review->v_source_key->>'status';
    v_source_ref := v_source_review->v_source_key->>'reference';
    IF v_source_status IS NULL OR v_source_status NOT IN ('verified_clear','prior_trial','unknown','conflict')
       OR v_source_ref IS NULL OR length(btrim(v_source_ref)) < 3 OR length(v_source_ref) > 200 THEN
      RAISE EXCEPTION 'Evidence source status/reference is incomplete or invalid';
    END IF;
    IF v_source_status = 'prior_trial' THEN v_has_prior := true; END IF;
    IF v_source_status IN ('unknown','conflict') THEN v_has_unverified := true; END IF;
  END LOOP;

  IF to_regclass('public.profiles') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='id') THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id=$1)' INTO v_profile_row_exists USING p_user_id;
    IF v_profile_row_exists THEN
      v_profile_source_available := true;
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='trial_started_at')
         OR EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='trial_expires_at') THEN
        v_profile_source_available :=
          EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='trial_started_at')
          AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='trial_expires_at');
        IF v_profile_source_available THEN
          EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id=$1 AND (trial_started_at IS NOT NULL OR trial_expires_at IS NOT NULL))'
            INTO v_profile_prior USING p_user_id;
        ELSE
          v_has_unverified := true;
        END IF;
      END IF;
    ELSE
      v_has_unverified := true;
    END IF;
  ELSE
    v_has_unverified := true;
  END IF;

  IF to_regclass('public.subscriptions') IS NOT NULL
     AND (SELECT count(*)=3 FROM information_schema.columns WHERE table_schema='public' AND table_name='subscriptions'
          AND column_name IN ('user_id','status','landing_page_id')) THEN
    v_subscription_source_available := true;
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.subscriptions WHERE user_id=$1 AND status=''trial'')'
      INTO v_subscription_prior USING p_user_id;
  ELSE
    v_has_unverified := true;
  END IF;

  IF NOT v_profile_source_available
     AND v_source_review->'profile_trial_timestamps'->>'status' NOT IN ('unknown','conflict') THEN
    RAISE EXCEPTION 'Unavailable profile trial history must remain unknown';
  END IF;
  IF NOT v_subscription_source_available
     AND v_source_review->'page_subscription_trials'->>'status' NOT IN ('unknown','conflict') THEN
    RAISE EXCEPTION 'Unavailable page-subscription history must remain unknown';
  END IF;

  IF v_profile_prior AND v_source_review->'profile_trial_timestamps'->>'status'='verified_clear' THEN
    RAISE EXCEPTION 'Profile trial evidence conflicts with the claimed clear review; classify unknown or prior';
  END IF;
  IF v_subscription_prior AND v_source_review->'page_subscription_trials'->>'status'='verified_clear' THEN
    RAISE EXCEPTION 'Page subscription trial evidence conflicts with the claimed clear review; classify unknown or prior';
  END IF;
  IF v_source_review->'profile_trial_timestamps'->>'status'='prior_trial' AND NOT v_profile_prior THEN
    RAISE EXCEPTION 'Profile timestamp prior-trial evidence could not be verified';
  END IF;
  IF v_source_review->'page_subscription_trials'->>'status'='prior_trial' AND NOT v_subscription_prior THEN
    RAISE EXCEPTION 'Page subscription prior-trial evidence could not be verified';
  END IF;

  IF v_decision = 'eligible' THEN
    IF p_basis NOT IN ('verified_no_prior_trial', 'manual_evidence_review')
       OR NOT p_evidence_verified OR cardinality(v_refs) = 0 OR v_has_prior OR v_has_unverified
       OR NOT v_profile_source_available OR NOT v_subscription_source_available
       OR EXISTS (SELECT 1 FROM jsonb_each(v_source_review) AS src
                  WHERE src.value->>'status' <> 'verified_clear') THEN
      RAISE EXCEPTION 'Eligible requires verified-clear evidence and references for all four historical source classes';
    END IF;
  ELSIF v_decision = 'ineligible' THEN
    IF p_basis NOT IN (
      'profile_trial_timestamp', 'subscription_trial_record',
      'trial_order_entitlement', 'audit_trial_grant'
    ) OR NOT p_evidence_verified OR cardinality(v_refs) = 0 OR NOT v_has_prior OR v_has_unverified THEN
      RAISE EXCEPTION 'Ineligible requires verified prior-trial evidence and references';
    END IF;
    IF (p_basis='profile_trial_timestamp' AND v_source_review->'profile_trial_timestamps'->>'status'<>'prior_trial')
       OR (p_basis='subscription_trial_record' AND v_source_review->'page_subscription_trials'->>'status'<>'prior_trial')
       OR (p_basis='trial_order_entitlement' AND v_source_review->'trial_orders_entitlements'->>'status'<>'prior_trial')
       OR (p_basis='audit_trial_grant' AND v_source_review->'audit_security_grants'->>'status'<>'prior_trial') THEN
      RAISE EXCEPTION 'Ineligible basis must match a positively reviewed prior-trial source';
    END IF;
  ELSE
    IF p_basis NOT IN ('insufficient_history', 'conflicting_history', 'source_history_incomplete') THEN
      RAISE EXCEPTION 'Unknown requires an incomplete or conflicting-history basis';
    END IF;
    IF NOT v_has_unverified THEN
      RAISE EXCEPTION 'Unknown requires at least one incomplete or conflicting historical source';
    END IF;
  END IF;

  SELECT decision,basis,reason,evidence_refs,source_review
    INTO v_existing_decision,v_existing_basis,v_existing_reason,v_existing_refs,v_existing_review
  FROM public.tpw_lp_trial_eligibility WHERE user_id=p_user_id FOR UPDATE;

  IF v_manifest_verified_at IS NOT NULL AND (
       v_existing_decision IS DISTINCT FROM v_decision OR v_existing_basis IS DISTINCT FROM p_basis
       OR v_existing_reason IS DISTINCT FROM btrim(p_reason)
       OR v_existing_refs IS DISTINCT FROM v_refs OR v_existing_review IS DISTINCT FROM v_source_review
     ) THEN
    UPDATE public.tpw_lp_trial_rollout
    SET manifest_verified_at=NULL,manifest_verified_by=NULL,manifest_id=NULL,manifest_auth_user_count=NULL
    WHERE singleton;
    INSERT INTO public.tpw_lp_trial_eligibility_audit
      (user_id,event_type,reason,evidence_refs,source_review,actor_id)
    VALUES (p_user_id,'manifest_invalidated','Eligibility evidence changed after manifest verification',v_refs,v_source_review,v_actor);
  END IF;

  INSERT INTO public.tpw_lp_trial_eligibility_audit
    (user_id, event_type, decision, basis, reason, evidence_refs, source_review, actor_id)
  VALUES (p_user_id, 'eligibility_decision', v_decision, p_basis,
          btrim(p_reason), v_refs, v_source_review, v_actor);

  INSERT INTO public.tpw_lp_trial_eligibility
    (user_id, decision, basis, reason, evidence_refs, source_review, reviewed_by, reviewed_at)
  VALUES (p_user_id, v_decision, p_basis, btrim(p_reason), v_refs, v_source_review, v_actor, statement_timestamp())
  ON CONFLICT (user_id) DO UPDATE SET
    decision = EXCLUDED.decision,
    basis = EXCLUDED.basis,
    reason = EXCLUDED.reason,
    evidence_refs = EXCLUDED.evidence_refs,
    source_review = EXCLUDED.source_review,
    reviewed_by = EXCLUDED.reviewed_by,
    reviewed_at = EXCLUDED.reviewed_at;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_admin_record_legacy_eligibility(uuid, text, text, text, text[], boolean, jsonb)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.tpw_lp_admin_record_legacy_eligibility(uuid, text, text, text, text[], boolean, jsonb)
  TO authenticated;

CREATE FUNCTION public.tpw_lp_admin_verify_trial_manifest(p_reason text)
RETURNS TABLE(prelaunch_accounts bigint, eligible_accounts bigint, ineligible_accounts bigint, unknown_accounts bigint, verified_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_launched_at timestamptz;
  v_manifest_id uuid := gen_random_uuid();
BEGIN
  IF v_actor IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Admin permission required'; END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) < 8 THEN
    RAISE EXCEPTION 'Manifest verification reason is required';
  END IF;
  LOCK TABLE auth.users IN SHARE MODE;
  SELECT r.launched_at INTO v_launched_at
  FROM public.tpw_lp_trial_rollout r WHERE r.singleton FOR UPDATE;
  IF v_launched_at IS NOT NULL THEN
    RAISE EXCEPTION 'Legacy manifest cannot be changed after trial rollout';
  END IF;

  WITH seeded AS (
    INSERT INTO public.tpw_lp_trial_eligibility
      (user_id, decision, basis, reason, evidence_refs, source_review, reviewed_by)
    SELECT u.id, 'unknown', 'insufficient_history',
           'Seeded unknown before manifest verification', '{}',
           '{"profile_trial_timestamps":{"status":"unknown","reference":"unreviewed"},"page_subscription_trials":{"status":"unknown","reference":"unreviewed"},"trial_orders_entitlements":{"status":"unknown","reference":"unreviewed"},"audit_security_grants":{"status":"unknown","reference":"unreviewed"}}'::jsonb,
           NULL
    FROM auth.users u
    ON CONFLICT (user_id) DO NOTHING
    RETURNING user_id, decision, basis, reason, evidence_refs, source_review, reviewed_by
  )
  INSERT INTO public.tpw_lp_trial_eligibility_audit
    (user_id, event_type, decision, basis, reason, evidence_refs, source_review, actor_id)
  SELECT user_id, 'unknown_seeded', decision, basis, reason, evidence_refs, source_review, reviewed_by
  FROM seeded;

  IF EXISTS (
    SELECT 1 FROM auth.users u
    LEFT JOIN public.tpw_lp_trial_eligibility e ON e.user_id = u.id
    WHERE e.user_id IS NULL
  ) THEN RAISE EXCEPTION 'Manifest has accounts without an explicit disposition'; END IF;

  INSERT INTO public.tpw_lp_trial_manifest_accounts(manifest_id,user_id)
  SELECT v_manifest_id,u.id FROM auth.users u;

  UPDATE public.tpw_lp_trial_rollout
  SET manifest_verified_at = statement_timestamp(),
      manifest_verified_by = v_actor,
      manifest_id = v_manifest_id,
      manifest_auth_user_count = (SELECT count(*) FROM auth.users)
  WHERE singleton;
  INSERT INTO public.tpw_lp_trial_eligibility_audit
    (event_type, reason, actor_id)
  VALUES ('manifest_verified', btrim(p_reason), v_actor);

  RETURN QUERY
  SELECT count(*)::bigint,
         count(*) FILTER (WHERE e.decision = 'eligible')::bigint,
         count(*) FILTER (WHERE e.decision = 'ineligible')::bigint,
         count(*) FILTER (WHERE e.decision = 'unknown')::bigint,
         max(r.manifest_verified_at)
  FROM auth.users u
  JOIN public.tpw_lp_trial_eligibility e ON e.user_id = u.id
  CROSS JOIN public.tpw_lp_trial_rollout r
  WHERE r.singleton;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_admin_verify_trial_manifest(text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.tpw_lp_admin_verify_trial_manifest(text) TO authenticated;

CREATE FUNCTION public.tpw_lp_admin_attest_trial_contract(p_reference text, p_reason text, p_backend_paths_verified boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Admin permission required'; END IF;
  IF p_reference IS NULL OR length(btrim(p_reference)) < 8 OR length(p_reference) > 500
     OR p_backend_paths_verified IS DISTINCT FROM true
     OR p_reason IS NULL OR length(btrim(p_reason)) < 8 THEN
    RAISE EXCEPTION 'A reviewed contract reference and reason are required';
  END IF;
  UPDATE public.tpw_lp_trial_rollout
  SET contract_verified_at = statement_timestamp(),
      contract_verified_by = v_actor,
      contract_review_reference = btrim(p_reference),
      backend_write_paths_verified = true
  WHERE singleton AND launched_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contract attestation is only allowed before launch'; END IF;
  INSERT INTO public.tpw_lp_trial_eligibility_audit(event_type, reason, evidence_refs, actor_id)
  VALUES ('contract_verified', btrim(p_reason), ARRAY[btrim(p_reference),'backend_write_paths_verified=true'], v_actor);
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_admin_attest_trial_contract(text, text, boolean) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.tpw_lp_admin_attest_trial_contract(text, text, boolean) TO authenticated;

CREATE FUNCTION public.tpw_lp_admin_attest_history_sources(p_reference text,p_reason text,p_sources_complete boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,auth,pg_temp
AS $$
DECLARE v_actor uuid:=auth.uid();
BEGIN
  IF v_actor IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Admin permission required'; END IF;
  IF p_sources_complete IS DISTINCT FROM true OR p_reference IS NULL OR length(btrim(p_reference))<8
     OR length(p_reference)>500 OR p_reason IS NULL OR length(btrim(p_reason))<8 THEN
    RAISE EXCEPTION 'Complete source inventory review reference and reason are required';
  END IF;
  PERFORM 1 FROM public.tpw_lp_trial_rollout WHERE singleton AND launched_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Historical source inventory must be reviewed before launch'; END IF;
  UPDATE public.tpw_lp_trial_rollout
  SET history_sources_verified_at=statement_timestamp(),
      history_sources_verified_by=v_actor,
      history_sources_reference=btrim(p_reference)
  WHERE singleton AND launched_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Historical source review raced with trial launch'; END IF;
  INSERT INTO public.tpw_lp_trial_eligibility_audit(event_type,reason,evidence_refs,actor_id)
  VALUES('history_sources_verified',btrim(p_reason),ARRAY[btrim(p_reference)],v_actor);
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_admin_attest_history_sources(text,text,boolean) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tpw_lp_admin_attest_history_sources(text,text,boolean) TO authenticated;

-- Stage B additionally requires a reviewed exact submit RPC contract and
-- successful staging test reference; this prevents guessing its status path.
CREATE FUNCTION public.tpw_lp_admin_attest_submit_contract(
  p_contract_reference text,
  p_test_reference text,
  p_tests_passed boolean,
  p_expected_status text,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE v_actor uuid := auth.uid(); v_proc oid;
        v_arg_names text[]; v_is_definer boolean; v_definition_hash text;
BEGIN
  IF v_actor IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Admin permission required'; END IF;
  IF p_contract_reference IS NULL OR length(btrim(p_contract_reference)) < 8
     OR p_test_reference IS NULL OR length(btrim(p_test_reference)) < 8
     OR p_tests_passed IS DISTINCT FROM true
     OR p_expected_status IS DISTINCT FROM 'pending_review'
     OR p_reason IS NULL OR length(btrim(p_reason)) < 8 THEN
    RAISE EXCEPTION 'Reviewed submit contract, passing staging test reference, pending_review target, and reason are required';
  END IF;
  v_proc := to_regprocedure('public.submit_landing_page(uuid)')::oid;
  IF v_proc IS NULL THEN
    RAISE EXCEPTION 'submit_landing_page(uuid p_page_id) contract not found; keep trial rollout blocked';
  END IF;
  SELECT p.proargnames,p.prosecdef INTO v_arg_names,v_is_definer
  FROM pg_catalog.pg_proc p WHERE p.oid=v_proc;
  IF v_arg_names[1] IS DISTINCT FROM 'p_page_id' THEN
    RAISE EXCEPTION 'submit_landing_page argument name differs from the application call contract';
  END IF;
  SELECT md5(pg_get_functiondef(v_proc)) INTO v_definition_hash;
  PERFORM 1 FROM public.tpw_lp_trial_rollout WHERE singleton FOR UPDATE;
  UPDATE public.tpw_lp_trial_rollout
  SET submit_contract_verified_at=statement_timestamp(),
      submit_contract_verified_by=v_actor,
      submit_contract_reference=btrim(p_contract_reference),
      submit_test_reference=btrim(p_test_reference),
      submit_tests_passed=true,
      submit_expected_status=p_expected_status,
      submit_contract_definition_hash=v_definition_hash
  WHERE singleton AND launched_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submit contract cannot be attested after launch'; END IF;
  INSERT INTO public.tpw_lp_trial_eligibility_audit(event_type,reason,evidence_refs,actor_id)
  VALUES('submit_contract_verified',btrim(p_reason),ARRAY[btrim(p_contract_reference),btrim(p_test_reference),v_is_definer::text],v_actor);
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_admin_attest_submit_contract(text,text,boolean,text,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tpw_lp_admin_attest_submit_contract(text,text,boolean,text,text) TO authenticated;

COMMIT;
