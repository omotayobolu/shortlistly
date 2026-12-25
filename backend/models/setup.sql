-- Initialize an empty PostgreSQL database for Shortlistly.
-- Run with psql -v ON_ERROR_STOP=1 -f backend/models/setup.sql
-- Railway runs this on every deploy. CREATE TABLE IF NOT EXISTS does not
-- change tables that already exist, so every change below is also an
-- idempotent ALTER that is safe to run again.

BEGIN;

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email varchar NOT NULL,
  full_name varchar NOT NULL,
  password_hash text NOT NULL,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamp without time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_members (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  member_role text NOT NULL CHECK (member_role IN ('owner', 'admin', 'recruiter')),
  created_at timestamp without time zone DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);

CREATE INDEX IF NOT EXISTS workspace_members_user_id_idx
  ON public.workspace_members (user_id);

CREATE TABLE IF NOT EXISTS public.jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  job_title text,
  job_description text,
  location text,
  required_skills text[],
  job_status varchar,
  created_at timestamp without time zone,
  work_type varchar(10),
  summary text,
  workspace_id uuid REFERENCES public.workspaces(id) ON DELETE SET NULL,
  embedding_status text NOT NULL DEFAULT 'pending'
    CHECK (embedding_status IN ('pending', 'processing', 'completed', 'failed')),
  embedding_job_id uuid,
  embedding vector(768),
  -- NULL = not extracted yet; [] = extracted with no requirements.
  must_have_checklist jsonb,
  CONSTRAINT jobs_must_have_checklist_array
    CHECK (must_have_checklist IS NULL OR jsonb_typeof(must_have_checklist) = 'array')
);

-- Existing databases: CREATE TABLE IF NOT EXISTS does not add columns.
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS must_have_checklist jsonb;

ALTER TABLE public.jobs
  ALTER COLUMN must_have_checklist DROP NOT NULL;

ALTER TABLE public.jobs
  ALTER COLUMN must_have_checklist DROP DEFAULT;

ALTER TABLE public.jobs
  ALTER COLUMN must_have_checklist SET DEFAULT NULL;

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

CREATE INDEX IF NOT EXISTS jobs_workspace_id_idx
  ON public.jobs (workspace_id);

CREATE INDEX IF NOT EXISTS jobs_embedding_hnsw_idx
  ON public.jobs USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS public.candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  full_name text,
  email text,
  phone text,
  resume_s3_key text,
  resume_filename text,
  file_sha256 text,
  parsed_resume jsonb,
  embedding vector(768),
  processing_status text NOT NULL DEFAULT 'pending'
    CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed')),
  processing_token uuid,
  processing_job_id uuid,
  created_at timestamp without time zone DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS candidates_workspace_file_sha256_idx
  ON public.candidates (workspace_id, file_sha256)
  WHERE file_sha256 IS NOT NULL;

CREATE INDEX IF NOT EXISTS candidates_embedding_hnsw_idx
  ON public.candidates USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS public.upload_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  uploaded_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  total_files integer NOT NULL DEFAULT 0,
  processed_files integer NOT NULL DEFAULT 0,
  failed_files integer NOT NULL DEFAULT 0,
  skipped_files integer NOT NULL DEFAULT 0,
  created_at timestamp without time zone DEFAULT now(),
  completed_at timestamp without time zone
);

CREATE TABLE IF NOT EXISTS public.screenings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  candidate_id uuid NOT NULL REFERENCES public.candidates(id) ON DELETE CASCADE,
  batch_id uuid REFERENCES public.upload_batches(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'shortlisted', 'rejected', 'hired')),
  score double precision,
  reason_summary text,
  reason_strengths text[],
  reason_gaps text[],
  reason_status text NOT NULL DEFAULT 'pending'
    CHECK (reason_status IN ('pending', 'processing', 'completed', 'failed')),
  must_have_checks jsonb NOT NULL DEFAULT '[]'::jsonb,
  reason_token uuid,
  created_at timestamp without time zone DEFAULT now(),
  UNIQUE (job_id, candidate_id),
  CONSTRAINT screenings_must_have_checks_array CHECK (jsonb_typeof(must_have_checks) = 'array')
);

CREATE TABLE IF NOT EXISTS public.upload_batch_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.upload_batches(id) ON DELETE CASCADE,
  candidate_id uuid REFERENCES public.candidates(id) ON DELETE SET NULL,
  screening_id uuid REFERENCES public.screenings(id) ON DELETE SET NULL,
  filename text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'skipped')),
  reason text,
  created_at timestamp without time zone DEFAULT now()
);

CREATE INDEX IF NOT EXISTS upload_batch_files_batch_id_idx
  ON public.upload_batch_files (batch_id);

-- Existing databases still have the old users table: nullable email, role,
-- hasprofile, and created_at as timestamp without time zone. Bring that table
-- in line with the definition above. A fresh database already matches it.
UPDATE public.users SET created_at = now() WHERE created_at IS NULL;

DO $$
DECLARE
  col_type text;
BEGIN
  SELECT data_type INTO col_type
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'users'
    AND column_name = 'created_at';

  IF col_type = 'timestamp without time zone' THEN
    ALTER TABLE public.users
      ALTER COLUMN created_at TYPE timestamptz
      USING created_at AT TIME ZONE 'UTC';
  END IF;
END
$$;

ALTER TABLE public.users ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE public.users ALTER COLUMN created_at SET NOT NULL;

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS last_login_at timestamptz;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS updated_at timestamptz;

UPDATE public.users
SET updated_at = COALESCE(created_at, now())
WHERE updated_at IS NULL;

ALTER TABLE public.users ALTER COLUMN updated_at SET DEFAULT now();
ALTER TABLE public.users ALTER COLUMN updated_at SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.users
    WHERE email IS NULL OR btrim(email) = ''
       OR full_name IS NULL OR btrim(full_name) = ''
       OR password_hash IS NULL OR btrim(password_hash) = ''
  ) THEN
    RAISE EXCEPTION
      'users rows need email, full_name, and password_hash before those columns can be NOT NULL';
  END IF;
END
$$;

ALTER TABLE public.users ALTER COLUMN email SET NOT NULL;
ALTER TABLE public.users ALTER COLUMN full_name SET NOT NULL;
ALTER TABLE public.users ALTER COLUMN password_hash SET NOT NULL;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_email_key;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.users
    GROUP BY lower(email)
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'users.email is not unique case-insensitively';
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_key
  ON public.users (lower(email));

ALTER TABLE public.users DROP COLUMN IF EXISTS role;
ALTER TABLE public.users DROP COLUMN IF EXISTS hasprofile;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS users_set_updated_at ON public.users;
CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Recruiter profiles are gone. Signup stores an optional company name as the
-- workspace name. jobs.recruiter_id references users, so jobs, screenings, and
-- uploads do not use this table. CASCADE drops the table's indexes and
-- constraints, and any foreign key that still points at it.
DROP TABLE IF EXISTS public.recruiter CASCADE;

-- Job seeker accounts are gone. Screening uses candidates and screenings.
DROP TABLE IF EXISTS public.applications CASCADE;
DROP TABLE IF EXISTS public.job_seeker CASCADE;
DROP TYPE IF EXISTS public.application_status;

-- Recruiter notifications are unused. The dashboard no longer shows them.
DROP TABLE IF EXISTS public.notifications CASCADE;

COMMIT;
