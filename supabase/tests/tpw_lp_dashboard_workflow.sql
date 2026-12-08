BEGIN;

DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM auth.users
    WHERE id IN (
      'a9000000-0000-4000-8000-000000000001',
      'a9000000-0000-4000-8000-000000000002',
      'a9000000-0000-4000-8000-000000000003'
    )
       OR email IN (
         'qa-dashboard-owner@example.invalid',
         'qa-dashboard-other@example.invalid',
         'qa-dashboard-admin@example.invalid'
       )
  ) THEN
    RAISE EXCEPTION 'Dashboard workflow test fixture already exists';
  END IF;
END
$preflight$;

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, created_at, updated_at)
VALUES
  ('a9000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'qa-dashboard-owner@example.invalid', now(), now(), now()),
  ('a9000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'qa-dashboard-other@example.invalid', now(), now(), now()),
  ('a9000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'qa-dashboard-admin@example.invalid', now(), now(), now());

INSERT INTO public.profiles (id)
VALUES
  ('a9000000-0000-4000-8000-000000000001'),
  ('a9000000-0000-4000-8000-000000000002'),
  ('a9000000-0000-4000-8000-000000000003')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.admin_users (user_id)
VALUES ('a9000000-0000-4000-8000-000000000003');

CREATE TEMP TABLE workflow_test_pages (
  page_key text PRIMARY KEY,
  page_id uuid NOT NULL
);
CREATE TEMP TABLE workflow_test_orders (
  order_key text PRIMARY KEY,
  order_id uuid NOT NULL
);
CREATE TEMP TABLE workflow_test_notifications (
  notification_id uuid PRIMARY KEY
);
CREATE TEMP TABLE workflow_test_payouts (
  payout_id uuid PRIMARY KEY
);
GRANT SELECT, INSERT ON workflow_test_pages TO authenticated;
GRANT SELECT, INSERT ON workflow_test_orders TO authenticated;
GRANT SELECT, INSERT ON workflow_test_notifications TO authenticated;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000001', true);

DO $owner_workflow$
DECLARE
  v_page_id uuid;
  v_count integer;
  v_lpf_allowed boolean;
  v_i integer;
BEGIN
  IF auth.uid() <> 'a9000000-0000-4000-8000-000000000001'::uuid THEN
    RAISE EXCEPTION 'Test authentication claim was not applied';
  END IF;

  SELECT can_use_lpf_domain INTO v_lpf_allowed
  FROM public.get_my_lpf_entitlement();
  IF v_lpf_allowed THEN
    RAISE EXCEPTION 'Fresh test user unexpectedly has LPF entitlement';
  END IF;

  BEGIN
    SELECT page_id INTO v_page_id
    FROM public.create_landing_page_draft(
      'QA LPF entitlement check', 'qa-lpf-deny', 'business-profile', 'lpf', '{}'::jsonb
    );
    RAISE EXCEPTION 'QA_EXPECTED_LPF_DENIAL';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'QA_EXPECTED_LPF_DENIAL' THEN
      RAISE;
    END IF;
    IF SQLERRM NOT LIKE '%LPF domain requires active Influencer or Marketing entitlement%' THEN
      RAISE;
    END IF;
  END;

  FOR v_i IN 1..5 LOOP
    SELECT page_id INTO v_page_id
    FROM public.create_landing_page_draft(
      'QA Workflow ' || v_i,
      'qa-workflow-' || v_i,
      'business-profile',
      'lp',
      jsonb_build_object('qa', true, 'index', v_i, 'about', 'Original story')
    );
    INSERT INTO pg_temp.workflow_test_pages (page_key, page_id)
    VALUES ('page-' || v_i, v_page_id);
  END LOOP;

  BEGIN
    PERFORM page_id
    FROM public.create_landing_page_draft(
      'QA Workflow Overflow', 'qa-workflow-overflow', 'business-profile', 'lp', '{}'::jsonb
    );
    RAISE EXCEPTION 'QA_EXPECTED_DRAFT_LIMIT';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'QA_EXPECTED_DRAFT_LIMIT' THEN
      RAISE;
    END IF;
    IF SQLERRM NOT LIKE '%Maksimal lima draft aktif per client%' THEN
      RAISE;
    END IF;
  END;

  FOR v_i IN 1..3 LOOP
    SELECT page_id INTO v_page_id
    FROM pg_temp.workflow_test_pages
    WHERE page_key = 'page-' || v_i;
    PERFORM public.submit_landing_page(v_page_id);
  END LOOP;

  SELECT page_id INTO v_page_id
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'page-4';
  BEGIN
    PERFORM public.submit_landing_page(v_page_id);
    RAISE EXCEPTION 'QA_EXPECTED_SUBMISSION_LIMIT';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'QA_EXPECTED_SUBMISSION_LIMIT' THEN
      RAISE;
    END IF;
    IF SQLERRM NOT LIKE '%Maksimal tiga pengajuan dapat menunggu review%' THEN
      RAISE;
    END IF;
  END;

  SELECT count(*) INTO v_count
  FROM public.landing_pages
  WHERE owner_id = auth.uid()
    AND deleted_at IS NULL
    AND status = 'pending_review';
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'Expected three pending submissions, found %', v_count;
  END IF;

  FOR v_i IN 6..8 LOOP
    SELECT page_id INTO v_page_id
    FROM public.create_landing_page_draft(
      'QA Workflow ' || v_i,
      'qa-workflow-' || v_i,
      'business-profile',
      'lp',
      jsonb_build_object('qa', true, 'index', v_i, 'about', 'Original story')
    );
    INSERT INTO pg_temp.workflow_test_pages (page_key, page_id)
    VALUES ('page-' || v_i, v_page_id);
  END LOOP;

  SELECT count(*) INTO v_count
  FROM public.landing_pages
  WHERE owner_id = auth.uid() AND deleted_at IS NULL AND status = 'draft';
  IF v_count <> 5 THEN
    RAISE EXCEPTION 'Pending submissions consumed draft quota; expected five drafts, found %', v_count;
  END IF;

  BEGIN
    PERFORM page_id
    FROM public.create_landing_page_draft(
      'QA Workflow Draft Overflow', 'qa-workflow-draft-overflow', 'business-profile', 'lp', '{}'::jsonb
    );
    RAISE EXCEPTION 'QA_EXPECTED_DRAFT_LIMIT_WITH_PENDING';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'QA_EXPECTED_DRAFT_LIMIT_WITH_PENDING' THEN
      RAISE;
    END IF;
    IF SQLERRM NOT LIKE '%Maksimal lima draft aktif per client%' THEN
      RAISE;
    END IF;
  END;

END
$owner_workflow$;

SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000003', true);

DO $admin_workflow$
DECLARE
  v_page_id uuid;
  v_result jsonb;
  v_status text;
  v_review_note text;
  v_count integer;
BEGIN
  SELECT page_id INTO v_page_id
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'page-1';
  SELECT public.admin_reject_landing_page(
    v_page_id,
    'QA rejection; update the story',
    ARRAY['about']::text[]
  )
  INTO v_result;
  IF v_result->>'status' <> 'rejected' OR v_result->>'outcome' <> 'rejected' THEN
    RAISE EXCEPTION 'Rejection did not retain the rejected status';
  END IF;

  SELECT status, review_note INTO v_status, v_review_note
  FROM public.landing_pages
  WHERE id = v_page_id;
  IF v_status <> 'rejected' OR v_review_note <> 'QA rejection; update the story' THEN
    RAISE EXCEPTION 'Rejected website did not retain its status and review note';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.admin_list_repairable_fields()
    WHERE template_key = 'business-profile' AND path = 'about' AND kind = 'textarea'
  ) OR EXISTS (
    SELECT 1
    FROM public.admin_list_repairable_fields()
    WHERE template_key = 'business-profile' AND path IN ('title', 'slug', 'contact.whatsapp')
  ) THEN
    RAISE EXCEPTION 'Admin repair fields do not match the protected content contract';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.landing_pages
  WHERE owner_id = 'a9000000-0000-4000-8000-000000000001'
    AND deleted_at IS NULL
    AND status = 'pending_review';
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Rejection did not free a submission slot';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.landing_pages
  WHERE owner_id = 'a9000000-0000-4000-8000-000000000001'
    AND deleted_at IS NULL
    AND status = 'draft';
  IF v_count <> 5 THEN
    RAISE EXCEPTION 'Rejection changed the independent draft quota';
  END IF;

  BEGIN
    PERFORM public.admin_reject_landing_page(
      v_page_id, 'QA duplicate rejection must fail', ARRAY['about']
    );
    RAISE EXCEPTION 'QA_EXPECTED_ALREADY_REJECTED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'QA_EXPECTED_ALREADY_REJECTED' THEN
      RAISE;
    END IF;
    IF SQLERRM NOT LIKE '%Page is not waiting for review%' THEN
      RAISE;
    END IF;
  END;
EXCEPTION WHEN OTHERS THEN
  RAISE;
END
$admin_workflow$;

SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000001', true);

DO $owner_resubmit$
DECLARE
  v_page_id uuid;
  v_result jsonb;
  v_rows integer;
BEGIN
  SELECT page_id INTO v_page_id
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'page-1';
  BEGIN
    PERFORM public.repair_rejected_landing_page_content(
      v_page_id,
      '{"title":"Not allowed"}'::jsonb
    );
    RAISE EXCEPTION 'QA_EXPECTED_FORBIDDEN_REPAIR_FIELD';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'QA_EXPECTED_FORBIDDEN_REPAIR_FIELD' THEN
      RAISE;
    END IF;
    IF SQLERRM NOT LIKE '%Field title tidak diizinkan%' THEN
      RAISE;
    END IF;
  END;

  UPDATE public.landing_pages
  SET content = content || '{"title":"Direct change forbidden"}'::jsonb
  WHERE id = v_page_id
    AND owner_id = auth.uid();
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'Owner directly edited a rejected page outside the repair RPC';
  END IF;

  BEGIN
    PERFORM public.submit_landing_page(v_page_id);
    RAISE EXCEPTION 'QA_EXPECTED_UNCHANGED_REJECTED_SUBMIT';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'QA_EXPECTED_UNCHANGED_REJECTED_SUBMIT' THEN
      RAISE;
    END IF;
    IF SQLERRM NOT LIKE '%Perbaiki minimal satu field%' THEN
      RAISE;
    END IF;
  END;

  PERFORM public.repair_rejected_landing_page_content(
    v_page_id,
    '{"about":"Corrected story"}'::jsonb
  );
  PERFORM public.submit_landing_page(v_page_id);
END
$owner_resubmit$;

SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000003', true);

DO $admin_publish$
DECLARE
  v_page_id uuid;
  v_result jsonb;
  v_count integer;
BEGIN
  SELECT page_id INTO v_page_id
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'page-1';
  SELECT public.admin_reject_landing_page_permanently(
    v_page_id,
    'QA permanent rejection'
  ) INTO v_result;
  IF v_result->>'status' <> 'rejected_permanently' THEN
    RAISE EXCEPTION 'Permanent rejection did not set its terminal status';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.landing_pages
  WHERE owner_id = 'a9000000-0000-4000-8000-000000000001'
    AND deleted_at IS NULL AND status = 'pending_review';
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Permanent rejection did not free a pending slot';
  END IF;

  SELECT page_id INTO v_page_id
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'page-2';
  SELECT public.admin_publish_landing_page(v_page_id) INTO v_result;

  SELECT count(*) INTO v_count
  FROM public.landing_pages
  WHERE owner_id = 'a9000000-0000-4000-8000-000000000001'
    AND deleted_at IS NULL
  AND status = 'draft';
  IF v_count <> 5 THEN
  RAISE EXCEPTION 'Published website changed the independent draft quota';
  END IF;
  SELECT count(*) INTO v_count
  FROM public.landing_pages
  WHERE owner_id = 'a9000000-0000-4000-8000-000000000001'
  AND deleted_at IS NULL AND status = 'published';
  IF v_count <> 1 THEN
  RAISE EXCEPTION 'Published website is missing from lifecycle history';
  END IF;
END
$admin_publish$;

SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000001', true);

DO $owner_permanent_rejection$
DECLARE
  v_page_id uuid;
BEGIN
  SELECT page_id INTO v_page_id
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'page-1';
  BEGIN
  PERFORM public.repair_rejected_landing_page_content(
    v_page_id, '{"about":"No longer editable"}'::jsonb
  );
  RAISE EXCEPTION 'QA_EXPECTED_PERMANENT_REJECTION';
  EXCEPTION WHEN OTHERS THEN
  IF SQLERRM = 'QA_EXPECTED_PERMANENT_REJECTION' THEN
    RAISE;
  END IF;
  IF SQLERRM NOT LIKE '%tidak ditemukan atau tidak dapat diperbaiki%' THEN
    RAISE;
  END IF;
  END;
  BEGIN
  PERFORM public.submit_landing_page(v_page_id);
  RAISE EXCEPTION 'QA_EXPECTED_PERMANENT_SUBMIT_DENIAL';
  EXCEPTION WHEN OTHERS THEN
  IF SQLERRM = 'QA_EXPECTED_PERMANENT_SUBMIT_DENIAL' THEN
    RAISE;
  END IF;
  IF SQLERRM NOT LIKE '%Page cannot be submitted in current status%' THEN
    RAISE;
  END IF;
  END;
END
$owner_permanent_rejection$;

SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000003', true);

DO $admin_reject_page_three$
DECLARE
  v_page_id uuid;
BEGIN
  SELECT page_id INTO v_page_id
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'page-3';
  PERFORM public.admin_reject_landing_page(
    v_page_id, 'QA delete rejected', ARRAY['about']
  );
END
$admin_reject_page_three$;

SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000001', true);

DO $owner_delete$
DECLARE
  v_page_id uuid;
  v_created record;
  v_count integer;
BEGIN
  SELECT page_id INTO v_page_id
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'page-8';
  PERFORM public.delete_own_draft_landing_page(v_page_id);

  SELECT created.page_id, created.allocated_slug
  INTO v_created
  FROM public.create_landing_page_draft(
  'QA Workflow Nine', 'qa-workflow-nine', 'business-profile', 'lp', '{}'::jsonb
  ) AS created;
  INSERT INTO pg_temp.workflow_test_pages VALUES ('page-9', v_created.page_id);

  SELECT count(*) INTO v_count
  FROM public.landing_pages
  WHERE owner_id = auth.uid()
    AND deleted_at IS NULL
  AND status = 'draft';
  IF v_count <> 5 THEN
  RAISE EXCEPTION 'Soft-deleted draft did not release its draft slot';
  END IF;

  SELECT page_id INTO v_page_id
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'page-3';
  PERFORM public.delete_own_draft_landing_page(v_page_id);

  IF NOT EXISTS (
  SELECT 1 FROM public.landing_pages
  WHERE id = v_page_id AND status = 'rejected' AND deleted_at IS NOT NULL
  ) THEN
  RAISE EXCEPTION 'Rejected website could not be soft-deleted';
  END IF;
  IF NOT EXISTS (
  SELECT 1 FROM public.landing_page_lifecycle_history
  WHERE landing_page_id = v_page_id AND event_type = 'deleted'
  ) THEN
  RAISE EXCEPTION 'Rejected website deletion was not retained in lifecycle history';
  END IF;
END
$owner_delete$;

SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000002', true);

DO $other_owner_setup$
DECLARE
  v_page_id uuid;
BEGIN
  SELECT page_id INTO v_page_id
  FROM public.create_landing_page_draft(
    'QA Other Owner', 'qa-other-owner', 'business-profile', 'lp', '{}'::jsonb
  );
  INSERT INTO pg_temp.workflow_test_pages VALUES ('other-owner-page', v_page_id);
END
$other_owner_setup$;

SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000001', true);

DO $ownership_check$
DECLARE
  v_page_id uuid;
  v_count integer;
BEGIN
  SELECT page_id INTO v_page_id
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'other-owner-page';

  SELECT count(*) INTO v_count
  FROM public.landing_pages
  WHERE id = v_page_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'A user can read another user''s landing page';
  END IF;

  BEGIN
    PERFORM public.submit_landing_page(v_page_id);
    RAISE EXCEPTION 'QA_EXPECTED_OWNERSHIP_DENIAL';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'QA_EXPECTED_OWNERSHIP_DENIAL' THEN
      RAISE;
    END IF;
  END;

  BEGIN
    PERFORM * FROM public.admin_list_repairable_fields();
    RAISE EXCEPTION 'QA_EXPECTED_ADMIN_FIELD_ACCESS_DENIAL';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'QA_EXPECTED_ADMIN_FIELD_ACCESS_DENIAL' THEN
      RAISE;
    END IF;
    IF SQLERRM NOT LIKE '%Admin permission required%' THEN
      RAISE;
    END IF;
  END;
END
$ownership_check$;

RESET ROLE;

WITH inserted AS (
  INSERT INTO public.subscription_orders (user_id, landing_page_id, duration_months, amount, status)
  SELECT 'a9000000-0000-4000-8000-000000000001', page_id, 1, 10000, 'payment_submitted'
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'page-2'
  RETURNING id
)
INSERT INTO pg_temp.workflow_test_orders (order_key, order_id)
SELECT 'approved', id FROM inserted;

WITH inserted AS (
  INSERT INTO public.subscription_orders (user_id, landing_page_id, duration_months, amount, status)
  SELECT 'a9000000-0000-4000-8000-000000000001', page_id, 1, 10000, 'payment_submitted'
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'page-2'
  RETURNING id
)
INSERT INTO pg_temp.workflow_test_orders (order_key, order_id)
SELECT 'rejected', id FROM inserted;

INSERT INTO public.subscription_payments (order_id, user_id, payment_method, proof_path, status)
SELECT order_id, 'a9000000-0000-4000-8000-000000000001', 'bank_transfer', 'qa/approved-proof.png', 'submitted'
FROM pg_temp.workflow_test_orders
WHERE order_key = 'approved';

INSERT INTO public.subscription_payments (order_id, user_id, payment_method, proof_path, status)
SELECT order_id, 'a9000000-0000-4000-8000-000000000001', 'bank_transfer', 'qa/rejected-proof.png', 'submitted'
FROM pg_temp.workflow_test_orders
WHERE order_key = 'rejected';

UPDATE public.subscription_payments
SET status = 'approved'
WHERE order_id = (SELECT order_id FROM pg_temp.workflow_test_orders WHERE order_key = 'approved');

UPDATE public.subscription_payments
SET status = 'rejected',
    rejection_note = 'Upload bukti pembayaran yang lebih jelas'
WHERE order_id = (SELECT order_id FROM pg_temp.workflow_test_orders WHERE order_key = 'rejected');

WITH inserted AS (
  INSERT INTO public.payouts (user_id, amount, method, destination, status)
  VALUES ('a9000000-0000-4000-8000-000000000001', 1000, 'bank', 'QA wallet', 'requested')
  RETURNING id
)
INSERT INTO pg_temp.workflow_test_payouts (payout_id)
SELECT id FROM inserted;

UPDATE public.payouts
SET status = 'paid', note = 'QA payout processed'
WHERE id = (SELECT payout_id FROM pg_temp.workflow_test_payouts);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000001', true);

DO $notification_workflow$
DECLARE
  v_count integer;
  v_notification_id uuid;
  v_target_path text;
BEGIN
  IF has_table_privilege('authenticated', 'public.user_notifications', 'INSERT') THEN
    RAISE EXCEPTION 'Authenticated users must not be able to insert system notifications';
  END IF;

  FOREACH v_target_path IN ARRAY ARRAY[
    'website_submitted',
    'website_rejected',
    'website_rejected_permanently',
    'website_published',
    'payment_accepted',
    'payment_rejected',
    'payment_data_required',
    'referral_payout_processed'
  ] LOOP
    SELECT count(*) INTO v_count
    FROM public.user_notifications
    WHERE user_id = auth.uid()
      AND event_type = v_target_path;
    IF v_count = 0 THEN
      RAISE EXCEPTION 'Expected notification event % was not recorded', v_target_path;
    END IF;
  END LOOP;

  SELECT target_path INTO v_target_path
  FROM public.user_notifications
  WHERE user_id = auth.uid()
    AND event_type = 'website_published'
  ORDER BY created_at DESC
  LIMIT 1;
  IF v_target_path NOT LIKE '/dashboard?tab=My%20Domains&page=%' THEN
    RAISE EXCEPTION 'Publish notification does not target My Domains detail';
  END IF;

  SELECT id INTO v_notification_id
  FROM public.user_notifications
  WHERE user_id = auth.uid()
    AND event_type = 'website_published'
  ORDER BY created_at DESC
  LIMIT 1;
  INSERT INTO pg_temp.workflow_test_notifications VALUES (v_notification_id);

  IF NOT public.mark_user_notification_read(v_notification_id) THEN
    RAISE EXCEPTION 'Owner could not mark a notification as read';
  END IF;
END
$notification_workflow$;

SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000002', true);

DO $notification_isolation$
DECLARE
  v_count integer;
  v_notification_id uuid;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.user_notifications
  WHERE user_id = 'a9000000-0000-4000-8000-000000000001';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'A user can read another user''s notifications';
  END IF;

  SELECT notification_id INTO v_notification_id
  FROM pg_temp.workflow_test_notifications
  LIMIT 1;
  IF public.mark_user_notification_read(v_notification_id) THEN
    RAISE EXCEPTION 'A user can mark another user''s notification as read';
  END IF;
END
$notification_isolation$;

SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000001', true);
SELECT public.mark_all_user_notifications_read();

DO $notification_read_state$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.user_notifications
  WHERE user_id = auth.uid()
    AND read_at IS NULL;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Mark-all-read left unread notifications';
  END IF;
END
$notification_read_state$;

SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000003', true);

DO $admin_takedown$
DECLARE
  v_page_id uuid;
BEGIN
  SELECT page_id INTO v_page_id
  FROM pg_temp.workflow_test_pages
  WHERE page_key = 'page-2';
  PERFORM public.admin_takedown_landing_page(v_page_id, 'QA takedown history');

  IF NOT EXISTS (
    SELECT 1
    FROM public.landing_page_lifecycle_history
    WHERE landing_page_id = v_page_id AND event_type = 'taken_down'
  ) THEN
    RAISE EXCEPTION 'Takedown was not retained in lifecycle history';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.user_notifications
    WHERE user_id = 'a9000000-0000-4000-8000-000000000001'
      AND landing_page_id = v_page_id
      AND event_type = 'website_taken_down'
  ) THEN
    RAISE EXCEPTION 'Takedown notification was not recorded';
  END IF;
END
$admin_takedown$;

ROLLBACK;
