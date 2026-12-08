BEGIN;
DROP POLICY IF EXISTS tpw_lp_trial_storage_delete_guard ON storage.objects;
DROP POLICY IF EXISTS tpw_lp_trial_storage_update_guard ON storage.objects;
DROP POLICY IF EXISTS tpw_lp_trial_storage_insert_guard ON storage.objects;
DROP POLICY IF EXISTS tpw_lp_trial_landing_update_guard ON public.landing_pages;
DROP POLICY IF EXISTS tpw_lp_trial_landing_insert_guard ON public.landing_pages;
DROP POLICY IF EXISTS tpw_lp_entitled_landing_update ON public.landing_pages;
DROP TRIGGER IF EXISTS tpw_lp_trial_write_guard ON public.landing_pages;
DROP FUNCTION IF EXISTS public.tpw_lp_enforce_landing_page_entitlement();
DROP FUNCTION IF EXISTS public.tpw_lp_can_edit_storage_object(text);
DROP FUNCTION IF EXISTS public.tpw_lp_can_edit_landing_page(uuid);
DROP FUNCTION IF EXISTS public.tpw_lp_my_trial_status();
DROP FUNCTION IF EXISTS public.tpw_lp_activate_my_trial();
DROP FUNCTION IF EXISTS public.tpw_lp_admin_list_trial_status();
-- Stage A tables and all audit/eligibility/grant evidence are retained.
COMMIT;
