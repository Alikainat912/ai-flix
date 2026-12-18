-- Private audit trail for automated filmmaker status emails.
CREATE TABLE IF NOT EXISTS public.film_submission_email_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.film_submissions(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  recipient text NOT NULL,
  delivery_status text NOT NULL DEFAULT 'pending',
  provider_message_id text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  CONSTRAINT film_submission_email_log_event_unique UNIQUE (submission_id, event_type)
);

ALTER TABLE public.film_submission_email_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view film submission email logs" ON public.film_submission_email_log;
CREATE POLICY "Admins can view film submission email logs"
ON public.film_submission_email_log
FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.admins
  WHERE admins.user_id = auth.uid()
));

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT ON TABLE public.film_submission_email_log TO authenticated;
