BEGIN;

-- Stage A rollback is permitted only while the foundation is pristine. Once
-- eligibility evidence, a verified manifest, a launch, or a trial grant exists,
-- preserve the ledger and use the Stage B rollback only.
DO $preflight$
DECLARE v_rollout public.tpw_lp_trial_rollout%ROWTYPE;
BEGIN
  IF to_regclass('public.tpw_lp_trial_rollout') IS NULL THEN
    RAISE EXCEPTION 'Trial Stage A rollback blocked: Stage A objects are not installed';
  END IF;

  IF to_regprocedure('public.tpw_lp_activate_my_trial()') IS NOT NULL
     OR to_regprocedure('public.tpw_lp_my_trial_status()') IS NOT NULL
     OR to_regprocedure('public.tpw_lp_can_edit_landing_page(uuid)') IS NOT NULL
     OR to_regprocedure('public.tpw_lp_can_edit_storage_object(text)') IS NOT NULL
     OR to_regprocedure('public.tpw_lp_enforce_landing_page_entitlement()') IS NOT NULL
     OR to_regprocedure('public.tpw_lp_admin_list_trial_status()') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.landing_pages')
                AND tgname='tpw_lp_trial_write_guard')
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='landing_pages'
                AND policyname IN ('tpw_lp_trial_landing_insert_guard','tpw_lp_trial_landing_update_guard','tpw_lp_entitled_landing_update'))
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
                AND policyname IN ('tpw_lp_trial_storage_insert_guard','tpw_lp_trial_storage_update_guard','tpw_lp_trial_storage_delete_guard')) THEN
    RAISE EXCEPTION 'Trial Stage A rollback blocked: roll back Stage B first';
  END IF;

  SELECT * INTO v_rollout FROM public.tpw_lp_trial_rollout WHERE singleton FOR UPDATE;
  IF NOT FOUND OR v_rollout.launched_at IS NOT NULL
     OR v_rollout.manifest_verified_at IS NOT NULL
     OR v_rollout.contract_verified_at IS NOT NULL
     OR v_rollout.history_sources_verified_at IS NOT NULL
     OR v_rollout.submit_contract_verified_at IS NOT NULL
     OR EXISTS (SELECT 1 FROM public.tpw_lp_account_trials)
     OR EXISTS (SELECT 1 FROM public.tpw_lp_trial_manifest_accounts)
     OR EXISTS (SELECT 1 FROM public.tpw_lp_trial_eligibility
                WHERE decision <> 'unknown' OR basis <> 'insufficient_history'
                   OR cardinality(evidence_refs) <> 0 OR reviewed_by IS NOT NULL
                   OR reason <> 'Awaiting historical trial reconciliation'
                   OR source_review <> '{"profile_trial_timestamps":{"status":"unknown","reference":"unreviewed"},"page_subscription_trials":{"status":"unknown","reference":"unreviewed"},"trial_orders_entitlements":{"status":"unknown","reference":"unreviewed"},"audit_security_grants":{"status":"unknown","reference":"unreviewed"}}'::jsonb)
     OR EXISTS (SELECT 1 FROM public.tpw_lp_trial_eligibility_audit
                WHERE event_type <> 'unknown_seeded') THEN
    RAISE EXCEPTION 'Trial Stage A rollback blocked: rollout or historical evidence has been recorded; retain the ledger';
  END IF;
END
$preflight$;

DROP FUNCTION IF EXISTS public.tpw_lp_admin_attest_submit_contract(text,text,boolean,text,text);
DROP FUNCTION IF EXISTS public.tpw_lp_admin_attest_history_sources(text,text,boolean);
DROP FUNCTION IF EXISTS public.tpw_lp_admin_attest_trial_contract(text,text,boolean);
DROP FUNCTION IF EXISTS public.tpw_lp_admin_verify_trial_manifest(text);
DROP FUNCTION IF EXISTS public.tpw_lp_admin_record_legacy_eligibility(uuid,text,text,text,text[],boolean,jsonb);

DROP TABLE public.tpw_lp_trial_eligibility_audit;
DROP TABLE public.tpw_lp_trial_eligibility;
DROP TABLE public.tpw_lp_account_trials;
DROP TABLE public.tpw_lp_trial_manifest_accounts;
DROP TABLE public.tpw_lp_trial_rollout;

-- The ledger/audit relations own triggers that reference these functions.
-- Drop them only after the trigger-owning tables have been removed.
DROP FUNCTION IF EXISTS public.tpw_lp_trial_ledger_is_immutable();
DROP FUNCTION IF EXISTS public.tpw_lp_trial_audit_is_immutable();

COMMIT;
