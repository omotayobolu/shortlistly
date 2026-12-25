-- Lock the role must-have checklist on the job so every CV is scored against
-- the same requirement / short_label / is_core set.
-- NULL = not extracted yet; [] = extracted with no requirements; [...] = locked.
-- Safe to re-run.
BEGIN;

ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS must_have_checklist jsonb;

ALTER TABLE public.jobs
  ALTER COLUMN must_have_checklist DROP NOT NULL;

ALTER TABLE public.jobs
  ALTER COLUMN must_have_checklist DROP DEFAULT;

ALTER TABLE public.jobs
  ALTER COLUMN must_have_checklist SET DEFAULT NULL;

-- Prior NOT NULL DEFAULT '[]' rows were never extracted; reset so they lazy-extract.
UPDATE public.jobs
SET must_have_checklist = NULL
WHERE must_have_checklist = '[]'::jsonb;

ALTER TABLE public.jobs
  DROP CONSTRAINT IF EXISTS jobs_must_have_checklist_array;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'jobs_must_have_checklist_array'
      AND conrelid = 'public.jobs'::regclass
  ) THEN
    ALTER TABLE public.jobs
      ADD CONSTRAINT jobs_must_have_checklist_array
      CHECK (must_have_checklist IS NULL OR jsonb_typeof(must_have_checklist) = 'array');
  END IF;
END
$$;

COMMIT;
