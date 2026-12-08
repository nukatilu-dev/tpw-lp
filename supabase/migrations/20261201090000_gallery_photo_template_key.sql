BEGIN;

-- REVIEW DRAFT ONLY. Do not apply to production without approval.
-- Adds Gallery Photo as a distinct template key. Product Catalog remains supported.

DO $$
DECLARE
  column_type text;
  unexpected_constraint text;
  unexpected_theme_constraint text;
BEGIN
  SELECT data_type INTO column_type
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'landing_pages'
    AND column_name = 'template_key';

  IF column_type IS NULL THEN
    RAISE EXCEPTION 'public.landing_pages.template_key was not found';
  END IF;

  IF column_type NOT IN ('text', 'character varying') THEN
    RAISE EXCEPTION 'Unexpected landing_pages.template_key type: %; review this draft before applying', column_type;
  END IF;

  SELECT string_agg(conname, ', ')
  INTO unexpected_constraint
  FROM pg_constraint
  WHERE conrelid = 'public.landing_pages'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%template_key%'
    AND conname <> 'landing_pages_template_key_check';

  IF unexpected_constraint IS NOT NULL THEN
    RAISE EXCEPTION 'Unreviewed template_key check constraint(s): %. Amend the draft to preserve their semantics.', unexpected_constraint;
  END IF;

  SELECT string_agg(conname, ', ')
  INTO unexpected_theme_constraint
  FROM pg_constraint
  WHERE conrelid = 'public.template_guides'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%theme_key%'
    AND conname <> 'template_guides_theme_key_check';

  IF unexpected_theme_constraint IS NOT NULL THEN
    RAISE EXCEPTION 'Unreviewed template_guides.theme_key check constraint(s): %. Amend the draft to preserve their semantics.', unexpected_theme_constraint;
  END IF;
END;
$$;

-- The initial template_guides migration defines this named CHECK constraint.
ALTER TABLE public.template_guides
  DROP CONSTRAINT IF EXISTS template_guides_template_key_check;
ALTER TABLE public.template_guides
  ADD CONSTRAINT template_guides_template_key_check
  CHECK (template_key IN (
    'business-profile',
    'personal-cv',
    'digital-menu',
    'product-catalog',
    'gallery-photo',
    'creative-portfolio'
  ));

ALTER TABLE public.template_guides
  DROP CONSTRAINT IF EXISTS template_guides_theme_key_check;
ALTER TABLE public.template_guides
  ADD CONSTRAINT template_guides_theme_key_check
  CHECK (theme_key IN (
    'dark',
    'light',
    'colorful',
    'botanical',
    'editorial',
    'coffeehouse',
    'showcase',
    'expedition'
  ));

-- Replaces only the conventional single-column allowlist if present; creates it
-- if absent. The preflight above rejects differently named CHECK constraints.
ALTER TABLE public.landing_pages
  DROP CONSTRAINT IF EXISTS landing_pages_template_key_check;
ALTER TABLE public.landing_pages
  ADD CONSTRAINT landing_pages_template_key_check
  CHECK (template_key IN (
    'business-profile',
    'personal-cv',
    'digital-menu',
    'product-catalog',
    'gallery-photo',
    'creative-portfolio'
  ));

COMMIT;
