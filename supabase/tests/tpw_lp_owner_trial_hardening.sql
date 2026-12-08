-- Run after the TPW-LP migrations in a local Supabase test database.
-- This script uses rollback-safe assertions and never creates production data.
BEGIN;
DO $$
DECLARE
  v_status text;
  v_influencer boolean;
  v_marketing text;
  v_domain boolean;
  v_owner uuid := '6d7c1a5c-429b-4109-a34d-44d9eb1296df';
  v_admin uuid := '10000000-0000-0000-0000-000000000001';
  v_client uuid := '20000000-0000-0000-0000-000000000001';
BEGIN
  -- The immutable Owner can switch Marketing both ways.
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  PERFORM public.admin_set_marketing_status(v_client, 'ON');
  SELECT marketing_status INTO v_status FROM public.profiles WHERE id = v_client;
  IF v_status <> 'ON' THEN RAISE EXCEPTION 'Owner could not switch Marketing ON'; END IF;
  PERFORM public.admin_set_marketing_status(v_client, 'OFF');
  SELECT marketing_status INTO v_status FROM public.profiles WHERE id = v_client;
  IF v_status <> 'OFF' THEN RAISE EXCEPTION 'Owner could not switch Marketing OFF'; END IF;

  -- An ordinary Admin cannot use the RPC or direct profile update.
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  BEGIN
    PERFORM public.admin_set_marketing_status(v_client, 'ON');
    RAISE EXCEPTION 'ASSERT_ADMIN_RPC_WAS_ALLOWED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'ASSERT_ADMIN_RPC_WAS_ALLOWED' THEN RAISE; END IF;
  END;
  BEGIN
    UPDATE public.profiles SET marketing_status = 'ON' WHERE id = v_client;
    RAISE EXCEPTION 'ASSERT_ADMIN_DIRECT_UPDATE_WAS_ALLOWED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'ASSERT_ADMIN_DIRECT_UPDATE_WAS_ALLOWED' THEN RAISE; END IF;
  END;

  -- A client cannot use either path.
  PERFORM set_config('request.jwt.claim.sub', v_client::text, true);
  BEGIN
    PERFORM public.admin_set_marketing_status(v_client, 'ON');
    RAISE EXCEPTION 'ASSERT_CLIENT_RPC_WAS_ALLOWED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'ASSERT_CLIENT_RPC_WAS_ALLOWED' THEN RAISE; END IF;
  END;
  BEGIN
    UPDATE public.profiles SET marketing_status = 'ON' WHERE id = v_client;
    RAISE EXCEPTION 'ASSERT_CLIENT_DIRECT_UPDATE_WAS_ALLOWED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'ASSERT_CLIENT_DIRECT_UPDATE_WAS_ALLOWED' THEN RAISE; END IF;
  END;
  -- Influencer LPF and Marketing can coexist. Disabling Marketing preserves LPF.
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  PERFORM public.admin_set_marketing_status(v_client, 'ON');
  PERFORM set_config('request.jwt.claim.sub', v_client::text, true);
  SELECT * INTO v_influencer, v_marketing, v_domain FROM public.get_my_lpf_entitlement();
  IF NOT v_influencer OR v_marketing <> 'ON' OR NOT v_domain THEN
    RAISE EXCEPTION 'Influencer LPF and Marketing did not remain active together';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  PERFORM public.admin_set_marketing_status(v_client, 'OFF');
  PERFORM set_config('request.jwt.claim.sub', v_client::text, true);
  SELECT * INTO v_influencer, v_marketing, v_domain FROM public.get_my_lpf_entitlement();
  IF NOT v_influencer OR v_marketing <> 'OFF' OR NOT v_domain THEN
    RAISE EXCEPTION 'Marketing OFF removed active Influencer LPF entitlement';
  END IF;

  -- Account trial activation, expiry and entitlement behavior are covered by
  -- the isolated rollback-safe supabase/tests/tpw_lp_account_trial.sql suite.

  -- The registry row cannot be updated, deleted, or replaced.
  BEGIN
    UPDATE public.tpw_lp_owner_registry SET owner_id = v_admin WHERE singleton;
    RAISE EXCEPTION 'ASSERT_OWNER_CHANGE_WAS_ALLOWED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'ASSERT_OWNER_CHANGE_WAS_ALLOWED' THEN RAISE; END IF;
  END;
  BEGIN
    DELETE FROM public.tpw_lp_owner_registry WHERE singleton;
    RAISE EXCEPTION 'ASSERT_OWNER_DELETE_WAS_ALLOWED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'ASSERT_OWNER_DELETE_WAS_ALLOWED' THEN RAISE; END IF;
  END;
END;
$$;

ROLLBACK;
