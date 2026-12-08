BEGIN;

-- REVIEW DRAFT ONLY. Template guide content is public seed content; writes
-- remain restricted by the existing Admin-only policy.
DO $$
BEGIN
  IF to_regclass('public.template_guides') IS NULL THEN
    RAISE EXCEPTION 'public.template_guides does not exist';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'template_guides'
      AND policyname = 'template_guides_authenticated_read'
  ) THEN
    CREATE POLICY template_guides_authenticated_read
    ON public.template_guides
    FOR SELECT TO authenticated
    USING (true);
  END IF;
END;
$$;

COMMIT;