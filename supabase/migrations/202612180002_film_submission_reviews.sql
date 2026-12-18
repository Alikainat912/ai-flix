-- AI FLIX Independent Cinema founder review fields and secure admin permissions.
ALTER TABLE public.film_submissions
  ADD COLUMN IF NOT EXISTS review_scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS review_notes text;

-- Table privileges are required in addition to Row Level Security policies.
-- Existing RLS policies continue to restrict SELECT and UPDATE to authorised admins.
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.film_submissions TO authenticated;
