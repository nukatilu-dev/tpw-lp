BEGIN;

-- REVIEW DRAFT ONLY. Public URLs are consumed by preview and published pages.
-- Applying this intentionally makes uploaded website assets publicly readable.

DO $$
BEGIN
  IF to_regprocedure('public.is_admin()') IS NULL THEN
    RAISE EXCEPTION 'Cannot prepare Admin Storage policies: public.is_admin() is missing';
  END IF;
END;
$$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'website-assets',
  'website-assets',
  true,
  20971520,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DO $$
BEGIN
  -- Production has equivalent tpw_lp_* owner policies already. Recognize them
  -- so this migration does not add duplicate permissive policies (PostgreSQL
  -- combines permissive policies with OR). Public bucket reads remain public;
  -- no additional object-list or Admin write access is introduced here.
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname IN ('website_assets_owner_insert','tpw_lp_upload_own_images')) THEN
    CREATE POLICY website_assets_owner_insert ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'website-assets' AND (storage.foldername(name))[1] = auth.uid()::text);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname IN ('website_assets_owner_update','tpw_lp_update_own_images')) THEN
    CREATE POLICY website_assets_owner_update ON storage.objects FOR UPDATE TO authenticated
    USING (bucket_id = 'website-assets' AND (storage.foldername(name))[1] = auth.uid()::text)
    WITH CHECK (bucket_id = 'website-assets' AND (storage.foldername(name))[1] = auth.uid()::text);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname IN ('website_assets_owner_delete','tpw_lp_delete_own_images')) THEN
    CREATE POLICY website_assets_owner_delete ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'website-assets' AND (storage.foldername(name))[1] = auth.uid()::text);
  END IF;
END;
$$;

COMMIT;
