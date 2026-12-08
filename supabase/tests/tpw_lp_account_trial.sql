-- Rollback-safe database contract test for a disposable local Supabase database.
-- Run only after Stage A and Stage B migrations against a local test database;
-- it selects confirmed fixture Auth identities but creates no durable data.
BEGIN;
DO $$
DECLARE
  v_new uuid;
  v_unknown uuid;
  v_ineligible uuid;
  v_legacy_eligible uuid;
  v_unconfirmed uuid;
  v_first record;
  v_repeat record;
  v_status record;
  v_launch timestamptz;
BEGIN
  SELECT greatest(statement_timestamp(), stage_a_started_at) + interval '1 second'
  INTO v_launch FROM public.tpw_lp_trial_rollout WHERE singleton;
  SELECT u.id INTO v_new FROM auth.users u
  WHERE u.email_confirmed_at IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.tpw_lp_account_trials t WHERE t.user_id=u.id)
  ORDER BY u.created_at DESC LIMIT 1;
  SELECT u.id INTO v_unknown FROM auth.users u
  WHERE u.email_confirmed_at IS NOT NULL AND u.id IS DISTINCT FROM v_new
    AND NOT EXISTS (SELECT 1 FROM public.tpw_lp_account_trials t WHERE t.user_id=u.id)
  ORDER BY u.created_at LIMIT 1;
  SELECT u.id INTO v_ineligible FROM auth.users u
  WHERE u.email_confirmed_at IS NOT NULL AND u.id NOT IN (v_new,v_unknown)
    AND NOT EXISTS (SELECT 1 FROM public.tpw_lp_account_trials t WHERE t.user_id=u.id)
  ORDER BY u.created_at LIMIT 1;
  SELECT u.id INTO v_legacy_eligible FROM auth.users u
  WHERE u.email_confirmed_at IS NOT NULL AND u.id NOT IN (v_new,v_unknown,v_ineligible)
    AND NOT EXISTS (SELECT 1 FROM public.tpw_lp_account_trials t WHERE t.user_id=u.id)
  ORDER BY u.created_at LIMIT 1;
  SELECT u.id INTO v_unconfirmed FROM auth.users u
  WHERE u.email_confirmed_at IS NULL AND u.id NOT IN (v_new,v_unknown,v_ineligible,v_legacy_eligible)
    AND NOT EXISTS (SELECT 1 FROM public.tpw_lp_account_trials t WHERE t.user_id=u.id)
  ORDER BY u.created_at LIMIT 1;
  IF v_new IS NULL OR v_unknown IS NULL OR v_ineligible IS NULL
     OR v_legacy_eligible IS NULL OR v_unconfirmed IS NULL THEN
    RAISE EXCEPTION 'Test fixture requires four confirmed non-trial users plus one unconfirmed Auth user';
  END IF;

  UPDATE public.tpw_lp_trial_rollout SET launched_at=v_launch WHERE singleton;
  UPDATE auth.users SET created_at=statement_timestamp()+interval '2 hours' WHERE id=v_new;
  UPDATE auth.users SET created_at=v_launch-interval '1 day' WHERE id=v_unknown;
  UPDATE auth.users SET created_at=v_launch-interval '2 days' WHERE id=v_ineligible;
  UPDATE auth.users SET created_at=v_launch-interval '3 days' WHERE id=v_legacy_eligible;
  INSERT INTO public.tpw_lp_trial_eligibility(user_id,decision,basis,reason,evidence_refs,reviewed_by)
  VALUES
    (v_unknown,'unknown','insufficient_history','Test unknown remains ineligible','{}',NULL),
    (v_ineligible,'ineligible','profile_trial_timestamp','Test prior trial evidence prevents another grant',ARRAY['fixture:prior-trial'],NULL),
    (v_legacy_eligible,'eligible','verified_no_prior_trial','Test verified clear legacy history',ARRAY['fixture:clear-history'],NULL)
  ON CONFLICT(user_id) DO UPDATE SET decision='unknown',basis='insufficient_history',
    reason='Test unknown remains ineligible',evidence_refs='{}',reviewed_by=NULL,reviewed_at=statement_timestamp();

  UPDATE public.tpw_lp_trial_eligibility SET decision='ineligible',basis='profile_trial_timestamp',
    reason='Test prior trial evidence prevents another grant',evidence_refs=ARRAY['fixture:prior-trial'],
    reviewed_by=NULL,reviewed_at=statement_timestamp() WHERE user_id=v_ineligible;
  UPDATE public.tpw_lp_trial_eligibility SET decision='eligible',basis='verified_no_prior_trial',
    reason='Test verified clear legacy history',evidence_refs=ARRAY['fixture:clear-history'],
    reviewed_by=NULL,reviewed_at=statement_timestamp() WHERE user_id=v_legacy_eligible;

  PERFORM set_config('request.jwt.claim.sub',v_new::text,true);
  SELECT * INTO v_first FROM public.tpw_lp_activate_my_trial();
  SELECT * INTO v_repeat FROM public.tpw_lp_activate_my_trial();
  IF v_first.trial_started_at IS NULL OR v_first.trial_expires_at-v_first.trial_started_at<>interval '168 hours' THEN
    RAISE EXCEPTION 'Activation did not grant exactly 168 hours';
  END IF;
  IF v_first.trial_started_at IS DISTINCT FROM v_repeat.trial_started_at
     OR (SELECT count(*) FROM public.tpw_lp_account_trials WHERE user_id=v_new)<>1 THEN
    RAISE EXCEPTION 'Repeated activation changed or duplicated the grant';
  END IF;
  IF public.tpw_lp_can_edit_landing_page(gen_random_uuid()) THEN
    RAISE EXCEPTION 'Active trial granted edit access to an unrelated or nonexistent page';
  END IF;

  PERFORM set_config('request.jwt.claim.sub',v_unknown::text,true);
  SELECT * INTO v_status FROM public.tpw_lp_activate_my_trial();
  IF v_status.trial_started_at IS NOT NULL OR v_status.activation_state<>'not_eligible_or_unknown'
     OR EXISTS(SELECT 1 FROM public.tpw_lp_account_trials WHERE user_id=v_unknown) THEN
    RAISE EXCEPTION 'Unknown historical eligibility was granted a trial';
  END IF;

  PERFORM set_config('request.jwt.claim.sub',v_ineligible::text,true);
  SELECT * INTO v_status FROM public.tpw_lp_activate_my_trial();
  IF v_status.trial_started_at IS NOT NULL OR v_status.activation_state<>'not_eligible_or_unknown'
     OR EXISTS(SELECT 1 FROM public.tpw_lp_account_trials WHERE user_id=v_ineligible) THEN
    RAISE EXCEPTION 'Known prior-trial account was granted another trial';
  END IF;

  PERFORM set_config('request.jwt.claim.sub',v_legacy_eligible::text,true);
  SELECT * INTO v_status FROM public.tpw_lp_activate_my_trial();
  IF v_status.trial_started_at IS NULL OR v_status.trial_expires_at-v_status.trial_started_at<>interval '168 hours'
     OR (SELECT grant_source FROM public.tpw_lp_account_trials WHERE user_id=v_legacy_eligible)<>'legacy_preserved' THEN
    RAISE EXCEPTION 'Verified eligible legacy account did not receive its one 168-hour trial';
  END IF;

  PERFORM set_config('request.jwt.claim.sub',v_unconfirmed::text,true);
  BEGIN
    PERFORM * FROM public.tpw_lp_activate_my_trial();
    RAISE EXCEPTION 'Unconfirmed Auth account unexpectedly activated a trial';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%Confirmed account required%' THEN RAISE; END IF;
  END;
  IF EXISTS(SELECT 1 FROM public.tpw_lp_account_trials WHERE user_id=v_unconfirmed) THEN
    RAISE EXCEPTION 'Unconfirmed account left a trial grant behind';
  END IF;

  -- Simulate elapsed time only inside this rollback transaction, then assert
  -- expiry status and page-creation entitlement fail closed.
  ALTER TABLE public.tpw_lp_account_trials DISABLE TRIGGER tpw_lp_account_trials_no_mutation;
  UPDATE public.tpw_lp_account_trials
  SET started_at=statement_timestamp()-interval '169 hours',
      expires_at=statement_timestamp()-interval '1 hour'
  WHERE user_id=v_new;
  ALTER TABLE public.tpw_lp_account_trials ENABLE TRIGGER tpw_lp_account_trials_no_mutation;
  PERFORM set_config('request.jwt.claim.sub',v_new::text,true);
  SELECT * INTO v_status FROM public.tpw_lp_my_trial_status();
  IF v_status.trial_active OR v_status.can_create_page THEN RAISE EXCEPTION 'Expired trial retained write entitlement'; END IF;
  IF public.tpw_lp_can_edit_landing_page(gen_random_uuid()) THEN
    RAISE EXCEPTION 'Expired trial granted edit access to an unrelated page';
  END IF;
END;
$$;
ROLLBACK;
