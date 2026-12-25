-- Lock the role must-have checklist on the job so every CV is scored against
-- the same requirement / short_label / is_core set. Safe to re-run.
BEGIN;

ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS must_have_checklist jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'jobs_must_have_checklist_array'
      AND conrelid = 'public.jobs'::regclass
  ) THEN
    ALTER TABLE public.jobs
      ADD CONSTRAINT jobs_must_have_checklist_array
      CHECK (jsonb_typeof(must_have_checklist) = 'array');
  END IF;
END
$$;

COMMIT;
