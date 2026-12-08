BEGIN;

DO $preflight$
BEGIN
  IF to_regclass('public.landing_pages') IS NULL
     OR to_regclass('public.published_landing_pages') IS NULL THEN
    RAISE EXCEPTION 'Public tenant view grant requires landing_pages and published_landing_pages';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_class
    WHERE oid = 'public.landing_pages'::regclass
      AND relrowsecurity
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'landing_pages'
      AND policyname = 'landing_pages_public_published_read'
      AND cmd = 'SELECT'
      AND roles @> ARRAY['anon']::name[]
  ) THEN
    RAISE EXCEPTION 'Public tenant view grant requires the published-only anonymous RLS policy';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_class
    WHERE oid = 'public.published_landing_pages'::regclass
      AND reloptions @> ARRAY['security_invoker=true']
  ) THEN
    RAISE EXCEPTION 'Public tenant view is not using the expected security_invoker contract';
  END IF;
END;
$preflight$;

-- The invoker-secure public view evaluates its published/deleted filter as
-- anon, so these two predicate columns require explicit column-level SELECT.
-- RLS continues to limit returned rows to published, undeleted pages.
GRANT SELECT (status, deleted_at)
  ON public.landing_pages
  TO anon;

COMMIT;
