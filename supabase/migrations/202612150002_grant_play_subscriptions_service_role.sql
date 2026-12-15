-- The Edge Function verifies purchases with Google and writes using
-- the Supabase service-role client. Explicitly grant that role the
-- privileges required for the upsert.
grant select, insert, update, delete
  on table public.play_subscriptions
  to service_role;

grant usage, select, update
  on all sequences in schema public
  to service_role;
