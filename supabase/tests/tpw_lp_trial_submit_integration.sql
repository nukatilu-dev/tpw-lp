-- Disposable local/staging integration test. Never run against production.
-- Requires Stage A + Stage B, a confirmed non-Admin fixture user, and the
-- reviewed public.submit_landing_page(uuid p_page_id) function. The entire
-- test is rolled back and prints no Auth email or customer data.
BEGIN;
CREATE TEMP TABLE tpw_lp_trial_submit_fixture (
  user_id uuid NOT NULL,
  admin_id uuid NOT NULL,
  other_user_id uuid NOT NULL,
  trial_page_id uuid NOT NULL,
  subscribed_page_id uuid NOT NULL,
  expired_page_id uuid NOT NULL,
  other_user_page_id uuid NOT NULL
) ON COMMIT DROP;

DO $$
DECLARE
  v_user uuid;
  v_admin uuid;
  v_other_user uuid;
  v_candidate uuid;
  v_trial_page uuid := gen_random_uuid();
  v_subscribed_page uuid := gen_random_uuid();
  v_expired_page uuid := gen_random_uuid();
  v_other_user_page uuid := gen_random_uuid();
  v_submit_oid oid;
BEGIN
  v_submit_oid := to_regprocedure('public.submit_landing_page(uuid)');
  IF v_submit_oid IS NULL OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p WHERE p.oid=v_submit_oid AND p.proargnames[1]='p_page_id'
  ) THEN RAISE EXCEPTION 'BLOCKED: verified submit_landing_page(uuid p_page_id) contract is unavailable'; END IF;

  FOR v_candidate IN SELECT u.id FROM auth.users u
    WHERE u.email_confirmed_at IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.tpw_lp_account_trials t WHERE t.user_id=u.id)
    ORDER BY u.created_at DESC LOOP
    PERFORM set_config('request.jwt.claim.sub',v_candidate::text,true);
    IF NOT public.is_admin() THEN v_user:=v_candidate; EXIT; END IF;
  END LOOP;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Fixture requires a confirmed non-trial test Auth user'; END IF;
  FOR v_candidate IN SELECT u.id FROM auth.users u
    WHERE u.email_confirmed_at IS NOT NULL AND u.id IS DISTINCT FROM v_user
    ORDER BY u.created_at DESC LOOP
    PERFORM set_config('request.jwt.claim.sub',v_candidate::text,true);
    IF public.is_admin() THEN v_admin:=v_candidate; EXIT; END IF;
  END LOOP;
  IF v_admin IS NULL THEN RAISE EXCEPTION 'Fixture requires a confirmed Admin Auth identity'; END IF;
  FOR v_candidate IN SELECT u.id FROM auth.users u
    WHERE u.email_confirmed_at IS NOT NULL AND u.id NOT IN (v_user,v_admin)
      AND NOT EXISTS (SELECT 1 FROM public.tpw_lp_account_trials t WHERE t.user_id=u.id)
    ORDER BY u.created_at DESC LOOP
    PERFORM set_config('request.jwt.claim.sub',v_candidate::text,true);
    IF NOT public.is_admin() THEN v_other_user:=v_candidate; EXIT; END IF;
  END LOOP;
  IF v_other_user IS NULL THEN RAISE EXCEPTION 'Fixture requires a second confirmed non-trial owner'; END IF;
  PERFORM set_config('request.jwt.claim.sub',v_user::text,true);

  INSERT INTO public.tpw_lp_account_trials(user_id,started_at,expires_at,grant_source)
  VALUES(v_user,statement_timestamp(),statement_timestamp()+interval '168 hours','new_account');
  INSERT INTO public.tpw_lp_account_trials(user_id,started_at,expires_at,grant_source)
  VALUES(v_other_user,statement_timestamp(),statement_timestamp()+interval '168 hours','new_account');

  INSERT INTO tpw_lp_trial_submit_fixture VALUES(v_user,v_admin,v_other_user,v_trial_page,v_subscribed_page,v_expired_page,v_other_user_page);
  GRANT SELECT ON tpw_lp_trial_submit_fixture TO authenticated,anon;
END
$$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE f record;
BEGIN
  SELECT * INTO STRICT f FROM tpw_lp_trial_submit_fixture;
  PERFORM set_config('request.jwt.claim.sub',f.other_user_id::text,true);
  INSERT INTO public.landing_pages(id,owner_id,domain_type,template_key,status,title,slug,content)
  VALUES(f.other_user_page_id,f.other_user_id,'lp','business-profile','draft','Other owner fixture',
    'other-owner-'||left(replace(f.other_user_page_id::text,'-',''),20),'{}'::jsonb);
END
$$;
RESET ROLE;

SET LOCAL ROLE authenticated;
DO $$
DECLARE f record;
BEGIN
  SELECT * INTO STRICT f FROM tpw_lp_trial_submit_fixture;
  PERFORM set_config('request.jwt.claim.sub',f.user_id::text,true);
  INSERT INTO public.landing_pages(id,owner_id,domain_type,template_key,status,title,slug,content)
  VALUES
    (f.trial_page_id,f.user_id,'lp','business-profile','draft','Trial submission integration fixture','trial-submit-'||left(replace(f.trial_page_id::text,'-',''),20), '{}'::jsonb),
    (f.subscribed_page_id,f.user_id,'lp','business-profile','draft','Subscription submission integration fixture','sub-submit-'||left(replace(f.subscribed_page_id::text,'-',''),20), '{}'::jsonb),
    (f.expired_page_id,f.user_id,'lp','business-profile','draft','Expired submission integration fixture','expired-submit-'||left(replace(f.expired_page_id::text,'-',''),20), '{}'::jsonb);
  UPDATE public.landing_pages SET content=content||'{"trial_edit_test":true}'::jsonb WHERE id=f.trial_page_id;
END
$$;
RESET ROLE;

DO $$
DECLARE f record;
BEGIN
  SELECT * INTO STRICT f FROM tpw_lp_trial_submit_fixture;
  INSERT INTO public.subscriptions(id,user_id,landing_page_id,last_order_id,plan_code,status,starts_at,expires_at,updated_at)
  VALUES(gen_random_uuid(),f.user_id,f.subscribed_page_id,NULL,'monthly','active',statement_timestamp()-interval '1 hour',statement_timestamp()+interval '30 days',statement_timestamp());
END
$$;

-- Exercise the same authenticated role used by the browser RPC and API paths.
SET LOCAL ROLE authenticated;
DO $$
DECLARE f record; v_status text;
BEGIN
  SELECT * INTO STRICT f FROM tpw_lp_trial_submit_fixture;
  PERFORM set_config('request.jwt.claim.sub',f.user_id::text,true);
  EXECUTE 'SELECT public.submit_landing_page($1)' USING f.trial_page_id;
  SELECT status INTO v_status FROM public.landing_pages WHERE id=f.trial_page_id;
  IF v_status IS DISTINCT FROM 'pending_review' THEN
    RAISE EXCEPTION 'Submission during active trial did not preserve the reviewed pending_review transition';
  END IF;
  UPDATE public.landing_pages SET content=content||'{"pending_review_edit_test":true}'::jsonb
  WHERE id=f.trial_page_id;
  PERFORM public.withdraw_landing_page(f.trial_page_id);
  SELECT status INTO v_status FROM public.landing_pages WHERE id=f.trial_page_id;
  IF v_status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Owner withdraw RPC no longer returns a submitted page to draft';
  END IF;
  UPDATE public.landing_pages SET content=content||'{"withdrawn_edit_test":true}'::jsonb
  WHERE id=f.trial_page_id;
  EXECUTE 'SELECT public.submit_landing_page($1)' USING f.trial_page_id;
END
$$;
RESET ROLE;

-- Moderation RPC remains usable, and owners may edit a published page during
-- their account trial without changing its publication state.
SET LOCAL ROLE authenticated;
DO $$
DECLARE f record; v_status text;
BEGIN
  SELECT * INTO STRICT f FROM tpw_lp_trial_submit_fixture;
  PERFORM set_config('request.jwt.claim.sub',f.admin_id::text,true);
  EXECUTE 'SELECT public.admin_publish_landing_page($1)' USING f.trial_page_id;
  PERFORM set_config('request.jwt.claim.sub',f.user_id::text,true);
  UPDATE public.landing_pages SET content=content||'{"published_edit_test":true}'::jsonb
  WHERE id=f.trial_page_id;
  SELECT status INTO v_status FROM public.landing_pages WHERE id=f.trial_page_id;
  IF v_status IS DISTINCT FROM 'published' THEN
    RAISE EXCEPTION 'Entitled published-page edit changed its moderation state';
  END IF;
END
$$;
RESET ROLE;

-- Expire the trial inside this rollback-only transaction while keeping the
-- ledger's exact 168-hour check valid. Normal users cannot disable its trigger.
ALTER TABLE public.tpw_lp_account_trials DISABLE TRIGGER tpw_lp_account_trials_no_mutation;
UPDATE public.tpw_lp_account_trials t
SET started_at=statement_timestamp()-interval '169 hours',
    expires_at=statement_timestamp()-interval '1 hour'
FROM tpw_lp_trial_submit_fixture f WHERE t.user_id=f.user_id;
ALTER TABLE public.tpw_lp_account_trials ENABLE TRIGGER tpw_lp_account_trials_no_mutation;

SET LOCAL ROLE authenticated;
DO $$
DECLARE f record; v_status text; v_denied boolean := false;
        v_new_page uuid := gen_random_uuid(); v_error text; v_rows bigint;
BEGIN
  SELECT * INTO STRICT f FROM tpw_lp_trial_submit_fixture;
  PERFORM set_config('request.jwt.claim.sub',f.user_id::text,true);

  IF public.tpw_lp_can_edit_landing_page(f.subscribed_page_id) IS DISTINCT FROM true
     OR public.tpw_lp_can_edit_landing_page(f.expired_page_id) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Page-scoped subscription entitlement is not limited to its subscribed page';
  END IF;
  IF public.tpw_lp_can_edit_storage_object(f.user_id::text||'/'||f.subscribed_page_id::text||'/asset.webp') IS DISTINCT FROM true
     OR public.tpw_lp_can_edit_storage_object(f.user_id::text||'/'||f.expired_page_id::text||'/asset.webp') IS DISTINCT FROM false
     OR public.tpw_lp_can_edit_storage_object(f.user_id::text||'/'||gen_random_uuid()::text||'/asset.webp') IS DISTINCT FROM false
     OR public.tpw_lp_can_edit_storage_object(f.user_id::text||'/avatar-12345.webp') IS DISTINCT FROM true
     OR public.tpw_lp_can_edit_storage_object(f.other_user_id::text||'/'||f.other_user_page_id::text||'/asset.webp') IS DISTINCT FROM false
     OR public.tpw_lp_can_edit_storage_object(gen_random_uuid()::text||'/'||f.subscribed_page_id::text||'/asset.webp') IS DISTINCT FROM false
     OR public.tpw_lp_can_edit_landing_page(f.other_user_page_id) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Storage entitlement did not follow profile-avatar and exact-page ownership rules';
  END IF;

  UPDATE public.landing_pages SET content=content||'{"subscription_edit_test":true}'::jsonb
  WHERE id=f.subscribed_page_id;

  -- Positive page-scoped subscription case, after account trial expiry.
  EXECUTE 'SELECT public.submit_landing_page($1)' USING f.subscribed_page_id;
  SELECT status INTO v_status FROM public.landing_pages WHERE id=f.subscribed_page_id;
  IF v_status IS DISTINCT FROM 'pending_review' THEN
    RAISE EXCEPTION 'Submission under active page subscription failed';
  END IF;

  -- No active subscription on this page and expired account trial must reject.
  BEGIN
    EXECUTE 'SELECT public.submit_landing_page($1)' USING f.expired_page_id;
  EXCEPTION WHEN OTHERS THEN
    v_denied := true;
    GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
  END;
  IF NOT v_denied OR (lower(v_error) NOT LIKE '%trial%' AND lower(v_error) NOT LIKE '%entitlement%') THEN
    RAISE EXCEPTION 'Expired trial without page subscription was allowed to submit or failed for an unrelated reason';
  END IF;
  v_denied:=false;
  v_error:=NULL;
  BEGIN
    UPDATE public.landing_pages SET content=content||'{"should_be_denied":true}'::jsonb
    WHERE id=f.expired_page_id;
    GET DIAGNOSTICS v_rows=ROW_COUNT;
    IF v_rows=0 THEN v_denied:=true; END IF;
  EXCEPTION WHEN OTHERS THEN
    v_denied:=true;
    GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
  END;
  IF NOT v_denied OR (v_error IS NOT NULL AND lower(v_error) NOT LIKE '%trial%' AND
                      lower(v_error) NOT LIKE '%entitlement%' AND lower(v_error) NOT LIKE '%row-level security%') THEN
    RAISE EXCEPTION 'Expired trial without page subscription was allowed to edit or failed for an unrelated reason';
  END IF;
  v_denied:=false;
  v_error:=NULL;
  BEGIN
    INSERT INTO public.landing_pages(id,owner_id,domain_type,template_key,status,title,slug,content)
    VALUES(v_new_page,f.user_id,'lp','business-profile','draft','Expired create fixture',
      'expired-create-'||left(replace(v_new_page::text,'-',''),20),'{}'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    v_denied:=true;
    GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
  END;
  IF NOT v_denied OR (v_error IS NOT NULL AND lower(v_error) NOT LIKE '%trial%' AND
                      lower(v_error) NOT LIKE '%entitlement%' AND lower(v_error) NOT LIKE '%row-level security%') THEN
    RAISE EXCEPTION 'Expired trial without subscription was allowed to create or failed for an unrelated reason';
  END IF;
  IF EXISTS(SELECT 1 FROM public.landing_pages WHERE id=v_new_page) THEN
    RAISE EXCEPTION 'Denied page creation left a row behind';
  END IF;
  SELECT status INTO v_status FROM public.landing_pages WHERE id=f.expired_page_id;
  IF v_status IS DISTINCT FROM 'draft' THEN RAISE EXCEPTION 'Denied submission changed the page status'; END IF;
  v_denied:=false;
  BEGIN
    UPDATE public.landing_pages SET title='cross-owner mutation' WHERE id=f.other_user_page_id;
    GET DIAGNOSTICS v_rows=ROW_COUNT;
    IF v_rows=0 THEN v_denied:=true; END IF;
  EXCEPTION WHEN OTHERS THEN v_denied:=true;
  END;
  IF NOT v_denied OR EXISTS(SELECT 1 FROM public.landing_pages WHERE id=f.other_user_page_id AND title='cross-owner mutation') THEN
    RAISE EXCEPTION 'Owner changed another account landing page';
  END IF;
  v_denied:=false;
  BEGIN
    UPDATE public.landing_pages SET owner_id=f.other_user_id WHERE id=f.subscribed_page_id;
    GET DIAGNOSTICS v_rows=ROW_COUNT;
    IF v_rows=0 THEN v_denied:=true; END IF;
  EXCEPTION WHEN OTHERS THEN v_denied:=true;
  END;
  IF NOT v_denied OR EXISTS(SELECT 1 FROM public.landing_pages WHERE id=f.subscribed_page_id AND owner_id IS DISTINCT FROM f.user_id) THEN
    RAISE EXCEPTION 'Owner changed the immutable landing-page owner_id';
  END IF;
END
$$;
RESET ROLE;

-- A public published page remains visible to anon after the account trial has
-- expired, while write gates remain enforced by the update policy and trigger.
SET LOCAL ROLE anon;
DO $$
DECLARE f record; v_count bigint;
BEGIN
  SELECT * INTO STRICT f FROM tpw_lp_trial_submit_fixture;
  SELECT count(*) INTO v_count FROM public.published_landing_pages WHERE id=f.trial_page_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Published page became inaccessible publicly after trial expiry';
  END IF;
END
$$;
RESET ROLE;
ROLLBACK;
