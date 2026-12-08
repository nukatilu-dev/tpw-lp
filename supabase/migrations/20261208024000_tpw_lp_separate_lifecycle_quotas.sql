BEGIN;

DO $preflight$
BEGIN
  IF to_regclass('public.landing_pages') IS NULL
     OR to_regclass('public.user_notifications') IS NULL
     OR to_regclass('public.admin_audit_logs') IS NULL
     OR to_regclass('public.memberships') IS NULL
     OR to_regprocedure('public.submit_landing_page(uuid)') IS NULL
     OR to_regprocedure('public.admin_publish_landing_page(uuid)') IS NULL
     OR to_regprocedure('public.delete_own_draft_landing_page(uuid)') IS NULL
     OR to_regprocedure('public.tpw_enforce_dashboard_workflow_quotas()') IS NULL
     OR to_regprocedure('public.is_admin()') IS NULL THEN
    RAISE EXCEPTION 'Lifecycle migration preflight failed: expected workflow contracts are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'public.landing_pages'::regclass
      AND tgname = 'tpw_lp_dashboard_workflow_quotas'
      AND tgfoid = to_regprocedure('public.tpw_enforce_dashboard_workflow_quotas()')
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Lifecycle migration preflight failed: atomic workflow quota trigger is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.landing_pages'::regclass
      AND conname = 'landing_pages_status_check'
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.user_notifications'::regclass
      AND conname = 'user_notifications_event_type_check'
  ) THEN
    RAISE EXCEPTION 'Lifecycle migration preflight failed: status or notification contract differs';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.landing_pages
    WHERE status NOT IN ('draft', 'pending_review', 'published', 'rejected', 'taken_down')
  ) THEN
    RAISE EXCEPTION 'Lifecycle migration preflight failed: unexpected historical landing-page status';
  END IF;
END
$preflight$;

ALTER TABLE public.landing_pages
  ADD COLUMN rejection_editable_paths text[] NOT NULL DEFAULT '{}',
  ADD COLUMN rejection_content_snapshot jsonb;

ALTER TABLE public.landing_pages
  DROP CONSTRAINT landing_pages_status_check,
  ADD CONSTRAINT landing_pages_status_check
    CHECK (status IN (
      'draft',
      'pending_review',
      'published',
      'rejected',
      'rejected_permanently',
      'taken_down'
    ));

ALTER TABLE public.user_notifications
  DROP CONSTRAINT user_notifications_event_type_check,
  ADD CONSTRAINT user_notifications_event_type_check
    CHECK (event_type IN (
      'website_submitted',
      'website_resubmitted',
      'website_rejected',
      'website_rejected_permanently',
      'website_deleted',
      'website_published',
      'website_taken_down',
      'payment_accepted',
      'payment_rejected',
      'payment_data_required',
      'membership_updated',
      'referral_payout_processed'
    ));

CREATE TABLE public.tpw_lp_repairable_fields (
  template_key text NOT NULL,
  path text NOT NULL,
  label text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('text', 'textarea', 'image', 'string_array', 'object_array')),
  PRIMARY KEY (template_key, path),
  CHECK (lower(split_part(path, '.', 1)) NOT IN (
    'title', 'slug', 'identity', 'contact', 'social', 'video', 'location',
    'embed', 'domain', 'businessname', 'restaurantname', 'brandname',
    'creatorname', 'fullname', 'photographername', 'profession',
    'ctahref', 'whatsappmarketing'
  ))
);

INSERT INTO public.tpw_lp_repairable_fields (template_key, path, label, kind) VALUES
  ('business-profile', 'tagline', 'Tagline', 'text'),
  ('business-profile', 'headline', 'Headline', 'textarea'),
  ('business-profile', 'introduction', 'Ringkasan usaha', 'textarea'),
  ('business-profile', 'aboutTitle', 'Judul cerita', 'text'),
  ('business-profile', 'about', 'Cerita usaha', 'textarea'),
  ('business-profile', 'advantages', 'Keunggulan', 'object_array'),
  ('business-profile', 'services', 'Layanan', 'object_array'),
  ('business-profile', 'products', 'Produk', 'object_array'),
  ('business-profile', 'gallery', 'Galeri', 'string_array'),
  ('business-profile', 'images.hero', 'Foto utama', 'image'),
  ('business-profile', 'ctaLabel', 'Label CTA', 'text'),
  ('digital-menu', 'tagline', 'Tagline', 'text'),
  ('digital-menu', 'introduction', 'Pengantar menu', 'textarea'),
  ('digital-menu', 'categories', 'Kategori dan item menu', 'object_array'),
  ('digital-menu', 'gallery', 'Galeri foto', 'string_array'),
  ('digital-menu', 'images.hero', 'Foto suasana', 'image'),
  ('digital-menu', 'ctaLabel', 'Label CTA', 'text'),
  ('product-catalog', 'tagline', 'Tagline', 'text'),
  ('product-catalog', 'introduction', 'Pengantar katalog', 'textarea'),
  ('product-catalog', 'advantages', 'Keunggulan', 'object_array'),
  ('product-catalog', 'categories', 'Kategori produk', 'string_array'),
  ('product-catalog', 'gallery', 'Galeri produk', 'string_array'),
  ('product-catalog', 'products', 'Produk', 'object_array'),
  ('product-catalog', 'images.hero', 'Foto hero', 'image'),
  ('product-catalog', 'ctaLabel', 'Label CTA', 'text'),
  ('creative-portfolio', 'tagline', 'Pernyataan utama', 'textarea'),
  ('creative-portfolio', 'biography', 'Ringkasan kreator', 'textarea'),
  ('creative-portfolio', 'studioStoryTitle', 'Judul cerita studio', 'text'),
  ('creative-portfolio', 'studioStory', 'Cerita studio', 'textarea'),
  ('creative-portfolio', 'skills', 'Keahlian', 'string_array'),
  ('creative-portfolio', 'experiences', 'Pengalaman', 'object_array'),
  ('creative-portfolio', 'projects', 'Proyek pilihan', 'object_array'),
  ('creative-portfolio', 'gallery', 'Galeri tambahan', 'string_array'),
  ('creative-portfolio', 'images.hero', 'Visual hero', 'image'),
  ('creative-portfolio', 'ctaLabel', 'Label CTA', 'text'),
  ('personal-cv', 'headline', 'Headline', 'textarea'),
  ('personal-cv', 'biography', 'Profil profesional', 'textarea'),
  ('personal-cv', 'skills', 'Keahlian', 'string_array'),
  ('personal-cv', 'experiences', 'Pengalaman', 'object_array'),
  ('personal-cv', 'education', 'Pendidikan', 'object_array'),
  ('personal-cv', 'projects', 'Karya pilihan', 'object_array'),
  ('personal-cv', 'photo', 'Foto profil', 'image'),
  ('personal-cv', 'officePhoto', 'Foto aktivitas', 'image'),
  ('personal-cv', 'gallery', 'Galeri proses', 'string_array'),
  ('personal-cv', 'ctaLabel', 'Label CTA', 'text'),
  ('gallery-photo', 'tagline', 'Tagline', 'text'),
  ('gallery-photo', 'biography', 'Profil', 'textarea'),
  ('gallery-photo', 'images.hero', 'Foto hero', 'image'),
  ('gallery-photo', 'gallery', 'Foto galeri', 'string_array'),
  ('gallery-photo', 'collections', 'Koleksi', 'object_array');

REVOKE ALL ON TABLE public.tpw_lp_repairable_fields FROM PUBLIC, anon, authenticated, service_role;

DROP INDEX IF EXISTS public.landing_pages_owner_draft_slots_idx;
CREATE INDEX landing_pages_owner_draft_slots_idx
  ON public.landing_pages (owner_id)
  WHERE deleted_at IS NULL AND status = 'draft';
CREATE INDEX landing_pages_owner_pending_submissions_idx
  ON public.landing_pages (owner_id)
  WHERE deleted_at IS NULL AND status = 'pending_review';

CREATE OR REPLACE FUNCTION public.tpw_enforce_dashboard_workflow_quotas()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_draft_count integer;
  v_pending_count integer;
BEGIN
  IF NEW.deleted_at IS NOT NULL
     OR NEW.status NOT IN ('draft', 'pending_review') THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(NEW.owner_id::text)::bigint);

  SELECT
    count(*) FILTER (WHERE status = 'draft')::integer,
    count(*) FILTER (WHERE status = 'pending_review')::integer
  INTO v_draft_count, v_pending_count
  FROM public.landing_pages
  WHERE owner_id = NEW.owner_id
    AND deleted_at IS NULL
    AND id IS DISTINCT FROM NEW.id;

  IF NEW.status = 'draft' AND v_draft_count >= 5 THEN
    RAISE EXCEPTION 'Maksimal lima draft aktif per client.';
  END IF;

  IF NEW.status = 'pending_review' AND v_pending_count >= 3 THEN
    RAISE EXCEPTION 'Maksimal tiga pengajuan dapat menunggu review.';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_enforce_dashboard_workflow_quotas() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_list_repairable_fields()
RETURNS TABLE(template_key text, path text, label text, kind text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin permission required';
  END IF;

  RETURN QUERY
  SELECT f.template_key, f.path, f.label, f.kind
  FROM public.tpw_lp_repairable_fields AS f
  ORDER BY f.template_key, f.label;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_list_repairable_fields() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_list_repairable_fields() TO authenticated;

CREATE TABLE public.landing_page_lifecycle_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  landing_page_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  page_title text NOT NULL,
  template_key text NOT NULL,
  slug text,
  domain_type text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN (
    'created',
    'submitted',
    'resubmitted',
    'rejected',
    'rejected_permanently',
    'published',
    'taken_down',
    'withdrawn',
    'deleted',
    'content_repaired'
  )),
  from_status text,
  to_status text,
  reason text,
  changed_paths text[] NOT NULL DEFAULT '{}',
  content_before jsonb,
  content_after jsonb,
  actor_id uuid,
  source_audit_id uuid UNIQUE,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

CREATE INDEX landing_page_lifecycle_owner_created_idx
  ON public.landing_page_lifecycle_history (owner_id, created_at DESC);
CREATE INDEX landing_page_lifecycle_page_created_idx
  ON public.landing_page_lifecycle_history (landing_page_id, created_at DESC);

ALTER TABLE public.landing_page_lifecycle_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.landing_page_lifecycle_history FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.landing_page_lifecycle_history TO authenticated;
CREATE POLICY landing_page_lifecycle_history_read_own_or_admin
  ON public.landing_page_lifecycle_history
  FOR SELECT
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin());

WITH ordered_logs AS (
  SELECT
    a.*,
    p.owner_id,
    p.title AS current_title,
    p.template_key,
    p.slug,
    p.domain_type,
    sum((a.action = 'submitted')::integer) OVER (
      PARTITION BY a.landing_page_id
      ORDER BY a.created_at, a.id
      ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS submitted_count
  FROM public.admin_audit_logs AS a
  JOIN public.landing_pages AS p ON p.id = a.landing_page_id
  WHERE a.landing_page_id IS NOT NULL
    AND a.action IN (
      'submitted',
      'withdrawn_for_edit',
      'rejected',
      'rejected_permanently',
      'published',
      'taken_down',
      'owner_deleted_draft'
    )
)
INSERT INTO public.landing_page_lifecycle_history (
  landing_page_id, owner_id, page_title, template_key, slug, domain_type,
  event_type, from_status, to_status, reason, actor_id, source_audit_id, created_at
)
SELECT
  landing_page_id,
  owner_id,
  coalesce(metadata->>'title', current_title),
  template_key,
  coalesce(metadata->>'slug', slug),
  domain_type,
  CASE
    WHEN action = 'submitted' AND submitted_count > 1 THEN 'resubmitted'
    WHEN action = 'submitted' THEN 'submitted'
    WHEN action = 'withdrawn_for_edit' THEN 'withdrawn'
    WHEN action = 'owner_deleted_draft' THEN 'deleted'
    ELSE action
  END,
  NULL,
  CASE action
    WHEN 'submitted' THEN 'pending_review'
    WHEN 'withdrawn_for_edit' THEN 'draft'
    WHEN 'owner_deleted_draft' THEN 'deleted'
    WHEN 'rejected' THEN 'rejected'
    WHEN 'rejected_permanently' THEN 'rejected_permanently'
    WHEN 'published' THEN 'published'
    WHEN 'taken_down' THEN 'taken_down'
  END,
  reason,
  actor_id,
  id,
  created_at
FROM ordered_logs
ON CONFLICT (source_audit_id) DO NOTHING;

INSERT INTO public.landing_page_lifecycle_history (
  landing_page_id, owner_id, page_title, template_key, slug, domain_type,
  event_type, to_status, actor_id, created_at
)
SELECT
  p.id, p.owner_id, p.title, p.template_key, p.slug, p.domain_type,
  'created', 'draft', p.owner_id, p.created_at
FROM public.landing_pages AS p
WHERE NOT EXISTS (
  SELECT 1
  FROM public.landing_page_lifecycle_history AS h
  WHERE h.landing_page_id = p.id
    AND h.event_type = 'created'
);

CREATE FUNCTION public.tpw_lp_record_lifecycle_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_event_type text;
  v_reason text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_event_type := 'created';
  ELSIF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    v_event_type := 'deleted';
  ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
    v_event_type := CASE
      WHEN NEW.status = 'pending_review' AND OLD.status IN ('rejected', 'taken_down') THEN 'resubmitted'
      WHEN NEW.status = 'pending_review' THEN 'submitted'
      WHEN NEW.status = 'draft' AND OLD.status = 'pending_review' THEN 'withdrawn'
      ELSE NEW.status
    END;
  ELSE
    RETURN NEW;
  END IF;

  v_reason := CASE
    WHEN v_event_type = 'resubmitted' THEN OLD.review_note
    ELSE NEW.review_note
  END;

  INSERT INTO public.landing_page_lifecycle_history (
    landing_page_id, owner_id, page_title, template_key, slug, domain_type,
    event_type, from_status, to_status, reason, actor_id
  )
  VALUES (
    NEW.id, NEW.owner_id, NEW.title, NEW.template_key, NEW.slug, NEW.domain_type,
    v_event_type,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.status END,
    CASE WHEN v_event_type = 'deleted' THEN 'deleted' ELSE NEW.status END,
    v_reason,
    auth.uid()
  );

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_record_lifecycle_history() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER tpw_lp_record_lifecycle_insert
  AFTER INSERT ON public.landing_pages
  FOR EACH ROW
  EXECUTE FUNCTION public.tpw_lp_record_lifecycle_history();
CREATE TRIGGER tpw_lp_record_lifecycle_update
  AFTER UPDATE OF status, deleted_at ON public.landing_pages
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at)
  EXECUTE FUNCTION public.tpw_lp_record_lifecycle_history();

CREATE FUNCTION public.tpw_lp_jsonb_set_path(p_target jsonb, p_path text[], p_value jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_parent jsonb;
BEGIN
  IF cardinality(p_path) = 0 THEN
    RETURN p_value;
  END IF;
  IF jsonb_typeof(p_target) IS DISTINCT FROM 'object' THEN
    p_target := '{}'::jsonb;
  END IF;
  IF cardinality(p_path) = 1 THEN
    RETURN jsonb_set(p_target, p_path, p_value, true);
  END IF;

  v_parent := p_target -> p_path[1];
  IF jsonb_typeof(v_parent) IS DISTINCT FROM 'object' THEN
    v_parent := '{}'::jsonb;
  END IF;

  RETURN jsonb_set(
    p_target,
    ARRAY[p_path[1]],
    public.tpw_lp_jsonb_set_path(v_parent, p_path[2:cardinality(p_path)], p_value),
    true
  );
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_jsonb_set_path(jsonb,text[],jsonb) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.repair_rejected_landing_page_content(p_page_id uuid, p_patch jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_page public.landing_pages%ROWTYPE;
  v_next_content jsonb;
  v_key text;
  v_value jsonb;
  v_kind text;
  v_text text;
  v_changed_paths text[] := '{}';
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_patch) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Konten perbaikan tidak valid';
  END IF;

  SELECT *
  INTO v_page
  FROM public.landing_pages
  WHERE id = p_page_id
    AND owner_id = auth.uid()
    AND deleted_at IS NULL
    AND status = 'rejected'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pengajuan ditolak tidak ditemukan atau tidak dapat diperbaiki';
  END IF;

  v_next_content := v_page.content;
  FOR v_key, v_value IN
    SELECT key, value FROM jsonb_each(p_patch)
  LOOP
    IF NOT (v_key = ANY(v_page.rejection_editable_paths)) THEN
      RAISE EXCEPTION 'Field % tidak diizinkan untuk diperbaiki', v_key;
    END IF;

    SELECT f.kind
    INTO v_kind
    FROM public.tpw_lp_repairable_fields AS f
    WHERE f.template_key = v_page.template_key
      AND f.path = v_key;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Field % tidak tersedia untuk template ini', v_key;
    END IF;

    IF octet_length(v_value::text) > 262144 THEN
      RAISE EXCEPTION 'Ukuran konten perbaikan terlalu besar';
    END IF;

    IF v_kind IN ('text', 'textarea') THEN
      IF jsonb_typeof(v_value) IS DISTINCT FROM 'string'
         OR length(v_value #>> '{}') > 12000 THEN
        RAISE EXCEPTION 'Nilai teks untuk field % tidak valid', v_key;
      END IF;
    ELSIF v_kind = 'image' THEN
      v_text := v_value #>> '{}';
      IF jsonb_typeof(v_value) IS DISTINCT FROM 'string'
         OR length(v_text) > 2048
         OR NOT (
           v_text ~ '^https://[^[:space:]]+$'
           OR (left(v_text, 1) = '/' AND left(v_text, 2) <> '//')
         ) THEN
        RAISE EXCEPTION 'URL gambar untuk field % tidak valid', v_key;
      END IF;
    ELSIF v_kind = 'string_array' THEN
      IF jsonb_typeof(v_value) IS DISTINCT FROM 'array'
         OR jsonb_array_length(v_value) > 100
         OR EXISTS (
           SELECT 1
           FROM jsonb_array_elements(v_value) AS elements(item)
           WHERE jsonb_typeof(item) IS DISTINCT FROM 'string'
             OR length(item #>> '{}') > 2048
         ) THEN
        RAISE EXCEPTION 'Daftar konten untuk field % tidak valid', v_key;
      END IF;
    ELSIF v_kind = 'object_array' THEN
      IF jsonb_typeof(v_value) IS DISTINCT FROM 'array'
         OR jsonb_array_length(v_value) > 100
         OR EXISTS (
           SELECT 1
           FROM jsonb_array_elements(v_value) AS elements(item)
           WHERE jsonb_typeof(item) IS DISTINCT FROM 'object'
         ) THEN
        RAISE EXCEPTION 'Bagian konten untuk field % tidak valid', v_key;
      END IF;
    END IF;

    IF v_next_content #> string_to_array(v_key, '.') IS DISTINCT FROM v_value THEN
      v_next_content := public.tpw_lp_jsonb_set_path(
        v_next_content, string_to_array(v_key, '.'), v_value
      );
      v_changed_paths := array_append(v_changed_paths, v_key);
    END IF;
  END LOOP;

  IF cardinality(v_changed_paths) = 0 THEN
    RETURN jsonb_build_object('id', p_page_id, 'status', 'rejected', 'changed', false);
  END IF;

  UPDATE public.landing_pages
  SET content = v_next_content
  WHERE id = p_page_id
    AND owner_id = auth.uid()
    AND deleted_at IS NULL
    AND status = 'rejected';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pengajuan berubah status sebelum perbaikan tersimpan';
  END IF;

  INSERT INTO public.landing_page_lifecycle_history (
    landing_page_id, owner_id, page_title, template_key, slug, domain_type,
    event_type, from_status, to_status, reason, changed_paths,
    content_before, content_after, actor_id
  )
  VALUES (
    v_page.id, v_page.owner_id, v_page.title, v_page.template_key, v_page.slug, v_page.domain_type,
    'content_repaired', 'rejected', 'rejected', v_page.review_note, v_changed_paths,
    v_page.content, v_next_content, auth.uid()
  );

  RETURN jsonb_build_object(
    'id', p_page_id,
    'status', 'rejected',
    'changed', true,
    'changed_paths', to_jsonb(v_changed_paths)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.repair_rejected_landing_page_content(uuid,jsonb) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.repair_rejected_landing_page_content(uuid,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_reject_landing_page(
  p_page_id uuid,
  p_reason text,
  p_editable_paths text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_page public.landing_pages%ROWTYPE;
  v_path_count integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin permission required';
  END IF;
  IF nullif(btrim(p_reason), '') IS NULL OR length(btrim(p_reason)) > 1000 THEN
    RAISE EXCEPTION 'Rejection reason is required and must be at most 1000 characters';
  END IF;
  IF p_editable_paths IS NULL
     OR cardinality(p_editable_paths) < 1
     OR cardinality(p_editable_paths) > 20 THEN
    RAISE EXCEPTION 'Pilih minimal satu field konten yang boleh diperbaiki';
  END IF;
  SELECT count(DISTINCT editable.path) INTO v_path_count
  FROM unnest(p_editable_paths) AS editable(path);
  IF v_path_count <> cardinality(p_editable_paths)
     OR EXISTS (
       SELECT 1
       FROM unnest(p_editable_paths) AS editable(path)
       WHERE NOT EXISTS (
         SELECT 1
         FROM public.tpw_lp_repairable_fields AS f
         WHERE f.template_key = (
           SELECT template_key FROM public.landing_pages WHERE id = p_page_id
         )
           AND f.path = editable.path
       )
     ) THEN
    RAISE EXCEPTION 'Daftar field perbaikan tidak valid untuk template website';
  END IF;

  SELECT *
  INTO v_page
  FROM public.landing_pages
  WHERE id = p_page_id
    AND deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND OR v_page.status <> 'pending_review' THEN
    RAISE EXCEPTION 'Page is not waiting for review';
  END IF;

  UPDATE public.landing_pages
  SET status = 'rejected',
      reviewer_id = auth.uid(),
      reviewed_at = statement_timestamp(),
      review_note = btrim(p_reason),
      rejection_editable_paths = p_editable_paths,
      rejection_content_snapshot = v_page.content
  WHERE id = p_page_id;

  INSERT INTO public.admin_audit_logs (actor_id, landing_page_id, action, reason, metadata)
  VALUES (
    auth.uid(), p_page_id, 'rejected', btrim(p_reason),
    jsonb_build_object('editable_paths', p_editable_paths, 'title', v_page.title)
  );

  RETURN jsonb_build_object(
    'id', p_page_id,
    'owner_id', v_page.owner_id,
    'status', 'rejected',
    'reason', btrim(p_reason),
    'editable_paths', to_jsonb(p_editable_paths)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.admin_reject_landing_page(uuid,text,text[]) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reject_landing_page(uuid,text,text[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_reject_landing_page(p_page_id uuid, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin permission required';
  END IF;
  RAISE EXCEPTION 'Pilih field perbaikan pada antrean Admin yang diperbarui';
END;
$$;

CREATE FUNCTION public.admin_reject_landing_page_permanently(p_page_id uuid, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_page public.landing_pages%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin permission required';
  END IF;
  IF nullif(btrim(p_reason), '') IS NULL OR length(btrim(p_reason)) > 1000 THEN
    RAISE EXCEPTION 'Alasan penolakan permanen wajib diisi dan maksimal 1000 karakter';
  END IF;

  SELECT *
  INTO v_page
  FROM public.landing_pages
  WHERE id = p_page_id
    AND deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND OR v_page.status NOT IN ('pending_review', 'rejected') THEN
    RAISE EXCEPTION 'Page cannot be permanently rejected in current status';
  END IF;

  UPDATE public.landing_pages
  SET status = 'rejected_permanently',
      reviewer_id = auth.uid(),
      reviewed_at = statement_timestamp(),
      review_note = btrim(p_reason),
      rejection_editable_paths = '{}',
      rejection_content_snapshot = v_page.content
  WHERE id = p_page_id;

  INSERT INTO public.admin_audit_logs (actor_id, landing_page_id, action, reason, metadata)
  VALUES (
    auth.uid(), p_page_id, 'rejected_permanently', btrim(p_reason),
    jsonb_build_object('title', v_page.title, 'previous_status', v_page.status)
  );

  RETURN jsonb_build_object(
    'id', p_page_id,
    'owner_id', v_page.owner_id,
    'status', 'rejected_permanently',
    'reason', btrim(p_reason)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.admin_reject_landing_page_permanently(uuid,text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reject_landing_page_permanently(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_landing_page(p_page_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_page public.landing_pages%ROWTYPE;
  v_event text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_page
  FROM public.landing_pages
  WHERE id = p_page_id
    AND owner_id = auth.uid()
    AND deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Landing page not found';
  END IF;
  IF v_page.status NOT IN ('draft', 'rejected', 'taken_down') THEN
    RAISE EXCEPTION 'Page cannot be submitted in current status';
  END IF;
  IF v_page.status = 'rejected'
     AND v_page.rejection_content_snapshot IS NOT NULL
     AND v_page.content IS NOT DISTINCT FROM v_page.rejection_content_snapshot THEN
    RAISE EXCEPTION 'Perbaiki minimal satu field yang diminta Admin sebelum mengajukan ulang';
  END IF;
  IF v_page.slug IS NULL THEN
    RAISE EXCEPTION 'A slug is required before publishing';
  END IF;

  v_event := CASE WHEN v_page.status IN ('rejected', 'taken_down') THEN 'resubmitted' ELSE 'submitted' END;

  UPDATE public.landing_pages
  SET status = 'pending_review',
      review_note = NULL,
      rejection_editable_paths = '{}',
      rejection_content_snapshot = NULL
  WHERE id = p_page_id
    AND owner_id = auth.uid()
    AND deleted_at IS NULL;

  INSERT INTO public.admin_audit_logs (actor_id, landing_page_id, action, metadata)
  VALUES (
    auth.uid(), p_page_id, 'submitted',
    jsonb_build_object('title', v_page.title, 'submission_type', v_event)
  );

  RETURN jsonb_build_object('id', p_page_id, 'status', 'pending_review');
END;
$$;
REVOKE ALL ON FUNCTION public.submit_landing_page(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.submit_landing_page(uuid) TO authenticated;

DROP POLICY IF EXISTS landing_pages_update_own ON public.landing_pages;
CREATE POLICY landing_pages_update_own
  ON public.landing_pages
  FOR UPDATE
  TO authenticated
  USING (
    owner_id = auth.uid()
    AND deleted_at IS NULL
    AND status IN ('draft', 'taken_down')
  )
  WITH CHECK (
    owner_id = auth.uid()
    AND deleted_at IS NULL
    AND status IN ('draft', 'taken_down')
  );

REVOKE DELETE ON public.landing_pages FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tpw_lp_notify_landing_page_change()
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
    v_event_type := CASE
      WHEN OLD.status IN ('rejected', 'taken_down') THEN 'website_resubmitted'
      ELSE 'website_submitted'
    END;
    v_title := CASE
      WHEN v_event_type = 'website_resubmitted' THEN 'Pengajuan ulang berhasil'
      ELSE 'Website diajukan untuk review'
    END;
    v_message := format('Website "%s" sedang menunggu pemeriksaan Admin.', NEW.title);
    v_target_path := '/dashboard?tab=My%20Landing%20Pages';
  ELSIF NEW.status = 'rejected' THEN
    v_event_type := 'website_rejected';
    v_title := 'Website perlu diperbaiki';
    v_message := format('Website "%s": %s', NEW.title, coalesce(NEW.review_note, 'Periksa catatan Admin.'));
    v_target_path := '/dashboard/editor/' || NEW.id::text;
  ELSIF NEW.status = 'rejected_permanently' THEN
    v_event_type := 'website_rejected_permanently';
    v_title := 'Pengajuan ditolak permanen';
    v_message := format('Website "%s": %s', NEW.title, coalesce(NEW.review_note, 'Keputusan Admin bersifat final.'));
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

CREATE FUNCTION public.tpw_lp_notify_membership_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  IF NEW.membership_type IS NOT DISTINCT FROM OLD.membership_type
     AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.user_notifications (
    user_id, event_type, title, message, target_path
  )
  VALUES (
    NEW.user_id,
    'membership_updated',
    'Membership diperbarui',
    format('Membership akun Anda sekarang %s (%s).', NEW.membership_type, NEW.status),
    '/dashboard?tab=My%20Orders'
  );
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tpw_lp_notify_membership_change() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER tpw_lp_notify_membership_change
  AFTER UPDATE OF membership_type, status ON public.memberships
  FOR EACH ROW
  WHEN (
    OLD.membership_type IS DISTINCT FROM NEW.membership_type
    OR OLD.status IS DISTINCT FROM NEW.status
  )
  EXECUTE FUNCTION public.tpw_lp_notify_membership_change();

CREATE OR REPLACE FUNCTION public.admin_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin permission required';
  END IF;

  RETURN jsonb_build_object(
    'total_users', (SELECT count(*) FROM public.profiles),
    'total_lp', (SELECT count(*) FROM public.memberships WHERE membership_type = 'lp'),
    'total_lpf', (SELECT count(*) FROM public.memberships WHERE membership_type = 'lpf'),
    'total_websites', (SELECT count(*) FROM public.landing_pages WHERE deleted_at IS NULL),
    'published', (SELECT count(*) FROM public.landing_pages WHERE deleted_at IS NULL AND status = 'published'),
    'draft', (SELECT count(*) FROM public.landing_pages WHERE deleted_at IS NULL AND status = 'draft'),
    'pending_review', (SELECT count(*) FROM public.landing_pages WHERE deleted_at IS NULL AND status = 'pending_review'),
    'rejected', (SELECT count(*) FROM public.landing_pages WHERE deleted_at IS NULL AND status = 'rejected'),
    'rejected_permanently', (SELECT count(*) FROM public.landing_pages WHERE deleted_at IS NULL AND status = 'rejected_permanently'),
    'taken_down', (SELECT count(*) FROM public.landing_pages WHERE deleted_at IS NULL AND status = 'taken_down'),
    'deleted', (SELECT count(*) FROM public.landing_pages WHERE deleted_at IS NOT NULL),
    'pending_lpf', (SELECT count(*) FROM public.lpf_applications WHERE status = 'pending'),
    'orders_total', (SELECT count(*) FROM public.subscription_orders),
    'orders_paid', (SELECT count(*) FROM public.subscription_orders WHERE status = 'paid'),
    'revenue', (SELECT coalesce(sum(amount), 0) FROM public.subscription_orders WHERE status = 'paid'),
    'commission_total', (SELECT coalesce(sum(commission_amount), 0) FROM public.referral_commissions WHERE status <> 'void'),
    'payouts_requested', (SELECT count(*) FROM public.payouts WHERE status = 'requested'),
    'expired', (SELECT count(*) FROM public.subscriptions WHERE status = 'active' AND expires_at < now())
  );
END;
$$;

COMMIT;
