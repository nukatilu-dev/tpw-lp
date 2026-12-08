BEGIN;

-- REVIEW ONLY: This migration is prepared for non-production testing.
-- It has not been applied to local or remote Supabase.

DO $$
BEGIN
  IF to_regprocedure('public.is_admin()') IS NULL THEN
    RAISE EXCEPTION 'Cannot prepare landing_pages RLS: public.is_admin() is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'landing_pages'
      AND column_name = 'owner_id'
  ) THEN
    RAISE EXCEPTION 'Cannot prepare landing_pages RLS: owner_id column is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'landing_pages'
      AND column_name = 'status'
  ) THEN
    RAISE EXCEPTION 'Cannot prepare landing_pages RLS: status column is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'landing_pages'
      AND column_name = 'deleted_at'
  ) THEN
    RAISE EXCEPTION 'Cannot prepare landing_pages RLS: deleted_at column is missing';
  END IF;

  IF to_regclass('public.published_landing_pages') IS NULL THEN
    RAISE EXCEPTION 'Cannot prepare public access: public.published_landing_pages is missing';
  END IF;
END;
$$;

GRANT SELECT (id, title, slug, domain_type, template_key, content)
ON public.landing_pages TO anon, authenticated;
GRANT SELECT ON public.published_landing_pages TO anon, authenticated;

ALTER TABLE public.landing_pages ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- Production already has landing_pages_read, which grants the intended
  -- owner/published/Admin SELECT paths. Do not add another permissive policy
  -- when that broader reviewed policy is present.
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'landing_pages' AND policyname IN ('landing_pages_owner_select','landing_pages_read')) THEN
    CREATE POLICY landing_pages_owner_select ON public.landing_pages
    FOR SELECT TO authenticated
    USING (owner_id = auth.uid() AND deleted_at IS NULL);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'landing_pages' AND policyname IN ('landing_pages_owner_insert','landing_pages_create_own')) THEN
    CREATE POLICY landing_pages_owner_insert ON public.landing_pages
    FOR INSERT TO authenticated
    WITH CHECK (owner_id = auth.uid() AND status = 'draft' AND deleted_at IS NULL);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'landing_pages' AND policyname IN ('landing_pages_owner_update','landing_pages_update_own')) THEN
    CREATE POLICY landing_pages_owner_update ON public.landing_pages
    FOR UPDATE TO authenticated
    USING (owner_id = auth.uid() AND deleted_at IS NULL AND status IN ('draft', 'rejected'))
    WITH CHECK (owner_id = auth.uid() AND deleted_at IS NULL AND status IN ('draft', 'rejected'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'landing_pages' AND policyname IN ('landing_pages_authenticated_published_read','landing_pages_read')) THEN
    CREATE POLICY landing_pages_authenticated_published_read ON public.landing_pages
    FOR SELECT TO authenticated
    USING (status = 'published' AND deleted_at IS NULL);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'landing_pages' AND policyname = 'landing_pages_public_published_read') THEN
    CREATE POLICY landing_pages_public_published_read ON public.landing_pages
    FOR SELECT TO anon
    USING (status = 'published' AND deleted_at IS NULL);
  END IF;
END;
$$;

-- Preserve owner_id even if a browser sends it in an update payload.
CREATE OR REPLACE FUNCTION public.prevent_landing_page_owner_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'landing_page owner_id is immutable';
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.landing_pages'::regclass
      AND tgname = 'landing_pages_prevent_owner_change'
      AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER landing_pages_prevent_owner_change
    BEFORE UPDATE ON public.landing_pages
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_landing_page_owner_change();
  END IF;
END;
$$;

COMMIT;
