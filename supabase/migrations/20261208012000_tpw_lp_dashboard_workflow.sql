BEGIN;

DO $preflight$
BEGIN
  IF to_regclass('public.landing_pages') IS NULL
     OR to_regclass('public.subscription_orders') IS NULL
     OR to_regclass('public.subscription_payments') IS NULL
     OR to_regclass('public.payouts') IS NULL
     OR to_regprocedure('public.is_admin()') IS NULL
     OR to_regprocedure('public.create_business_profile_draft()') IS NULL
     OR to_regprocedure('public.check_landing_page_slug_availability(text,uuid)') IS NULL
     OR to_regprocedure('public.submit_landing_page(uuid)') IS NULL
     OR to_regprocedure('public.tpw_enforce_max_three_draft_slots()') IS NULL
     OR to_regprocedure('public.admin_reject_landing_page(uuid,text)') IS NULL THEN
    RAISE EXCEPTION 'Dashboard workflow preflight failed: active production contracts differ';
  END IF;

  IF to_regclass('public.user_notifications') IS NOT NULL
     OR to_regprocedure('public.create_landing_page_draft(text,text,text,text,jsonb)') IS NOT NULL
     OR to_regprocedure('public.mark_user_notification_read(uuid)') IS NOT NULL
     OR to_regprocedure('public.mark_all_user_notifications_read()') IS NOT NULL THEN
    RAISE EXCEPTION 'Dashboard workflow preflight failed: a new object name is already occupied';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'public.landing_pages'::regclass
      AND tgname = 'tpw_lp_max_three_draft_slots'
      AND tgfoid = to_regprocedure('public.tpw_enforce_max_three_draft_slots()')
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Dashboard workflow preflight failed: expected active quota trigger is missing';
  END IF;

  IF EXISTS (
    SELECT owner_id
    FROM public.landing_pages
    WHERE deleted_at IS NULL
      AND status IN ('draft', 'pending_review', 'rejected')
    GROUP BY owner_id
    HAVING count(*) > 5
       OR count(*) FILTER (WHERE status = 'pending_review') > 3
  ) THEN
    RAISE EXCEPTION 'Dashboard workflow preflight failed: existing records exceed the new reserved quota';
  END IF;
END
$preflight$;

CREATE TABLE public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  landing_page_id uuid REFERENCES public.landing_pages(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN (
    'website_submitted',
    'website_rejected',
    'website_published',
    'website_taken_down',
    'payment_accepted',
    'payment_rejected',
    'payment_data_required',
    'referral_payout_processed'
  )),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  message text NOT NULL CHECK (length(btrim(message)) BETWEEN 1 AND 2000),
  target_path text NOT NULL CHECK (
    target_path = '/dashboard'
    OR target_path LIKE '/dashboard/%'
    OR target_path LIKE '/dashboard?%'
  ),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  read_at timestamptz
);

CREATE INDEX user_notifications_user_created_idx
  ON public.user_notifications (user_id, created_at DESC);
CREATE INDEX user_notifications_user_unread_idx
  ON public.user_notifications (user_id, created_at DESC)
  WHERE read_at IS NULL;

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_notifications FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.user_notifications TO authenticated;

CREATE POLICY user_notifications_read_own_or_admin
  ON public.user_notifications
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE FUNCTION public.mark_user_notification_read(p_notification_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.user_notifications
  SET read_at = coalesce(read_at, statement_timestamp())
  WHERE id = p_notification_id
    AND user_id = v_user_id;

  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_user_notification_read(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.mark_user_notification_read(uuid) TO authenticated;

CREATE FUNCTION public.mark_all_user_notifications_read()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_count integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.user_notifications
  SET read_at = statement_timestamp()
  WHERE user_id = v_user_id
    AND read_at IS NULL;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_all_user_notifications_read() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.mark_all_user_notifications_read() TO authenticated;

CREATE FUNCTION public.tpw_lp_notify_landing_page_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_event_type text;
  v_title text;
  v_message text;
  v_target_path text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'pending_review' THEN
    v_event_type := 'website_submitted';
    v_title := 'Website diajukan untuk review';
    v_message := format('Website "%s" sedang menunggu pemeriksaan Admin.', NEW.title);
    v_target_path := '/dashboard?tab=My%20Landing%20Pages';
  ELSIF OLD.status = 'pending_review' AND NEW.status = 'draft'
        AND nullif(btrim(NEW.review_note), '') IS NOT NULL THEN
    v_event_type := 'website_rejected';
    v_title := 'Website perlu diperbaiki';
    v_message := format('Website "%s": %s', NEW.title, NEW.review_note);
    v_target_path := '/dashboard?tab=My%20Landing%20Pages';
  ELSIF NEW.status = 'published' THEN
    v_event_type := 'website_published';
    v_title := 'Website berhasil dipublikasikan';
    v_message := format('Website "%s" kini dapat diakses di domain publik.', NEW.title);
    v_target_path := '/dashboard?tab=My%20Domains&page=' || NEW.id::text;
  ELSIF NEW.status = 'taken_down' THEN
    v_event_type := 'website_taken_down';
    v_title := 'Website diturunkan';
    v_message := format('Website "%s" sudah tidak aktif.', NEW.title);
    v_target_path := '/dashboard?tab=My%20Landing%20Pages';
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.user_notifications (
    user_id, landing_page_id, event_type, title, message, target_path
  )
  VALUES (
    NEW.owner_id, NEW.id, v_event_type, v_title, v_message, v_target_path
  );

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_notify_landing_page_change() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER tpw_lp_notify_landing_page_change
  AFTER UPDATE OF status ON public.landing_pages
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.tpw_lp_notify_landing_page_change();

CREATE FUNCTION public.tpw_lp_notify_payment_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_page_id uuid;
  v_page_title text;
  v_message text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  SELECT lp.id, lp.title
  INTO v_page_id, v_page_title
  FROM public.subscription_orders AS o
  LEFT JOIN public.landing_pages AS lp ON lp.id = o.landing_page_id
  WHERE o.id = NEW.order_id;

  IF NEW.status = 'approved' THEN
    INSERT INTO public.user_notifications (
      user_id, landing_page_id, event_type, title, message, target_path
    )
    VALUES (
      NEW.user_id,
      v_page_id,
      'payment_accepted',
      'Pembayaran diterima',
      format('Pembayaran untuk "%s" sudah dikonfirmasi.', coalesce(v_page_title, 'website Anda')),
      '/dashboard?tab=My%20Orders'
    );
  ELSIF NEW.status = 'rejected' THEN
    v_message := format(
      'Pembayaran untuk "%s" ditolak.%s',
      coalesce(v_page_title, 'website Anda'),
      CASE
        WHEN nullif(btrim(NEW.rejection_note), '') IS NULL THEN ''
        ELSE ' Catatan Admin: ' || NEW.rejection_note
      END
    );
    INSERT INTO public.user_notifications (
      user_id, landing_page_id, event_type, title, message, target_path
    )
    VALUES (
      NEW.user_id, v_page_id, 'payment_rejected', 'Pembayaran ditolak',
      v_message, '/dashboard?tab=My%20Orders'
    );

    IF nullif(btrim(NEW.rejection_note), '') IS NOT NULL THEN
      INSERT INTO public.user_notifications (
        user_id, landing_page_id, event_type, title, message, target_path
      )
      VALUES (
        NEW.user_id, v_page_id, 'payment_data_required',
        'Data pembayaran perlu dilengkapi', NEW.rejection_note,
        '/dashboard?tab=My%20Orders'
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_notify_payment_change() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER tpw_lp_notify_payment_change
  AFTER UPDATE OF status ON public.subscription_payments
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.tpw_lp_notify_payment_change();

CREATE FUNCTION public.tpw_lp_notify_payout_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('processing', 'paid', 'rejected') THEN
    INSERT INTO public.user_notifications (
      user_id, event_type, title, message, target_path
    )
    VALUES (
      NEW.user_id,
      'referral_payout_processed',
      'Pencairan referral diperbarui',
      format('Status pencairan referral Anda: %s.%s',
        NEW.status,
        CASE
          WHEN nullif(btrim(NEW.note), '') IS NULL THEN ''
          ELSE ' Catatan: ' || NEW.note
        END
      ),
      '/dashboard/referral'
    );
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_notify_payout_change() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER tpw_lp_notify_payout_change
  AFTER UPDATE OF status ON public.payouts
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.tpw_lp_notify_payout_change();

CREATE OR REPLACE FUNCTION public.tpw_enforce_dashboard_workflow_quotas()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_workflow_count integer;
  v_pending_count integer;
BEGIN
  IF NEW.deleted_at IS NOT NULL
     OR NEW.status NOT IN ('draft', 'pending_review', 'rejected') THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(NEW.owner_id::text)::bigint);

  SELECT
    count(*) FILTER (WHERE status IN ('draft', 'pending_review', 'rejected'))::integer,
    count(*) FILTER (WHERE status = 'pending_review')::integer
  INTO v_workflow_count, v_pending_count
  FROM public.landing_pages
  WHERE owner_id = NEW.owner_id
    AND deleted_at IS NULL
    AND id IS DISTINCT FROM NEW.id;

  IF v_workflow_count >= 5 THEN
    RAISE EXCEPTION 'Kapasitas draft dan pengajuan maksimal lima website.';
  END IF;

  IF NEW.status = 'pending_review' AND v_pending_count >= 3 THEN
    RAISE EXCEPTION 'Maksimal tiga website dapat menunggu review.';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_enforce_dashboard_workflow_quotas() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER tpw_lp_max_three_draft_slots ON public.landing_pages;
CREATE TRIGGER tpw_lp_dashboard_workflow_quotas
  BEFORE INSERT OR UPDATE OF owner_id, status, deleted_at
  ON public.landing_pages
  FOR EACH ROW
  EXECUTE FUNCTION public.tpw_enforce_dashboard_workflow_quotas();

CREATE OR REPLACE FUNCTION public.create_landing_page_draft(
  p_title text,
  p_slug text,
  p_template_key text,
  p_domain_type text,
  p_content jsonb
)
RETURNS TABLE(page_id uuid, allocated_slug text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_page_id uuid;
  v_generated_slug text;
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_slug_available boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF nullif(btrim(p_title), '') IS NULL THEN
    RAISE EXCEPTION 'Judul website wajib diisi';
  END IF;
  IF p_template_key IS NULL OR p_template_key NOT IN (
    'business-profile', 'personal-cv', 'digital-menu',
    'product-catalog', 'creative-portfolio'
  ) THEN
    RAISE EXCEPTION 'Template website tidak didukung';
  END IF;
  IF p_domain_type IS NULL OR p_domain_type NOT IN ('lp', 'lpf') THEN
    RAISE EXCEPTION 'Jenis domain tidak valid';
  END IF;
  IF jsonb_typeof(p_content) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Konten website tidak valid';
  END IF;
  IF length(v_slug) < 2 OR length(v_slug) > 40
     OR v_slug !~ '^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$'
     OR v_slug = ANY (ARRAY[
       'www', 'admin', 'api', 'dashboard', 'login', 'register',
       'support', 'mail', 'ftp', 'app', 'n8n', 'portainer', 'portal', 'waha'
     ]) THEN
    RAISE EXCEPTION 'Alamat website 2-40 karakter dan tidak boleh memakai subdomain layanan';
  END IF;

  SELECT is_available
  INTO v_slug_available
  FROM public.check_landing_page_slug_availability(v_slug, NULL);
  IF v_slug_available IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Alamat website sudah digunakan atau belum tersedia';
  END IF;

  SELECT created.page_id, created.allocated_slug
  INTO v_page_id, v_generated_slug
  FROM public.create_business_profile_draft() AS created;
  IF v_page_id IS NULL OR v_generated_slug IS NULL THEN
    RAISE EXCEPTION 'Draft website tidak berhasil dibuat';
  END IF;

  UPDATE public.landing_pages
  SET title = btrim(p_title),
      slug = v_slug,
      template_key = p_template_key,
      domain_type = p_domain_type,
      content = p_content
  WHERE id = v_page_id
    AND owner_id = v_user_id
    AND deleted_at IS NULL
    AND status = 'draft';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Draft website tidak dapat disiapkan untuk diedit';
  END IF;

  RETURN QUERY SELECT v_page_id, v_slug;
END;
$$;
REVOKE ALL ON FUNCTION public.create_landing_page_draft(text,text,text,text,jsonb) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.create_landing_page_draft(text,text,text,text,jsonb) TO authenticated;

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

  IF nullif(trim(p_reason), '') IS NULL THEN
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
  SET status = 'draft',
      reviewer_id = auth.uid(),
      reviewed_at = now(),
      review_note = trim(p_reason)
  WHERE id = p_page_id;

  INSERT INTO public.admin_audit_logs (actor_id, landing_page_id, action, reason)
  VALUES (auth.uid(), p_page_id, 'rejected', trim(p_reason));

  RETURN jsonb_build_object(
    'id', p_page_id,
    'owner_id', v_page.owner_id,
    'status', 'draft',
    'outcome', 'rejected',
    'reason', trim(p_reason)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.admin_reject_landing_page(uuid,text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reject_landing_page(uuid,text) TO authenticated;

COMMIT;
