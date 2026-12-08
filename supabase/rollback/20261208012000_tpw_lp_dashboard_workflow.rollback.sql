BEGIN;

DO $preflight$
BEGIN
  IF to_regclass('public.user_notifications') IS NULL
     OR to_regprocedure('public.create_landing_page_draft(text,text,text,text,jsonb)') IS NULL
     OR to_regprocedure('public.tpw_enforce_dashboard_workflow_quotas()') IS NULL THEN
    RAISE EXCEPTION 'Dashboard workflow rollback preflight failed: workflow migration is not active';
  END IF;

  IF EXISTS (SELECT 1 FROM public.user_notifications) THEN
    RAISE EXCEPTION 'Dashboard workflow rollback blocked: notification history exists';
  END IF;

  IF EXISTS (
    SELECT owner_id
    FROM public.landing_pages
    WHERE deleted_at IS NULL
      AND status IN ('draft', 'pending_review', 'rejected')
    GROUP BY owner_id
    HAVING count(*) > 3
  ) THEN
    RAISE EXCEPTION 'Dashboard workflow rollback blocked: existing records exceed the legacy three-slot quota';
  END IF;
END
$preflight$;

DROP TRIGGER tpw_lp_notify_landing_page_change ON public.landing_pages;
DROP TRIGGER tpw_lp_notify_payment_change ON public.subscription_payments;
DROP TRIGGER tpw_lp_notify_payout_change ON public.payouts;
DROP TRIGGER tpw_lp_dashboard_workflow_quotas ON public.landing_pages;

DROP FUNCTION public.tpw_lp_notify_landing_page_change();
DROP FUNCTION public.tpw_lp_notify_payment_change();
DROP FUNCTION public.tpw_lp_notify_payout_change();
DROP FUNCTION public.tpw_enforce_dashboard_workflow_quotas();
DROP FUNCTION public.create_landing_page_draft(text,text,text,text,jsonb);
DROP FUNCTION public.mark_user_notification_read(uuid);
DROP FUNCTION public.mark_all_user_notifications_read();
DROP TABLE public.user_notifications;

CREATE TRIGGER tpw_lp_max_three_draft_slots
  BEFORE INSERT OR UPDATE OF owner_id, status, deleted_at
  ON public.landing_pages
  FOR EACH ROW
  EXECUTE FUNCTION public.tpw_enforce_max_three_draft_slots();

CREATE OR REPLACE FUNCTION public.admin_reject_landing_page(p_page_id uuid, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    v_page public.landing_pages%ROWTYPE;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Admin permission required';
    END IF;

    IF NULLIF(TRIM(p_reason), '') IS NULL THEN
        RAISE EXCEPTION 'Rejection reason is required';
    END IF;

    SELECT *
    INTO v_page
    FROM public.landing_pages
    WHERE id = p_page_id
    FOR UPDATE;

    IF NOT FOUND OR v_page.status <> 'pending_review' THEN
        RAISE EXCEPTION 'Page is not waiting for review';
    END IF;

    UPDATE public.landing_pages
    SET
        status = 'rejected',
        reviewer_id = auth.uid(),
        reviewed_at = NOW(),
        review_note = TRIM(p_reason)
    WHERE id = p_page_id;

    INSERT INTO public.admin_audit_logs (
        actor_id,
        landing_page_id,
        action,
        reason
    )
    VALUES (
        auth.uid(),
        p_page_id,
        'rejected',
        TRIM(p_reason)
    );

    RETURN jsonb_build_object(
        'id', p_page_id,
        'owner_id', v_page.owner_id,
        'status', 'rejected',
        'reason', TRIM(p_reason)
    );
END;
$$;
REVOKE ALL ON FUNCTION public.admin_reject_landing_page(uuid,text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reject_landing_page(uuid,text) TO authenticated;

COMMIT;
