-- Enforce one active AI FLIX playback session per signed-in account.
create table if not exists public.playback_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  session_id text not null,
  video_uid text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.playback_sessions enable row level security;
revoke all on public.playback_sessions from anon, authenticated;
grant all on public.playback_sessions to service_role;

-- Only the server-side service role can reserve a playback session.
-- An active session can be renewed by the same app tab, or replaced after its lease expires.
create or replace function public.acquire_playback_session(
  p_user_id uuid,
  p_session_id text,
  p_video_uid text,
  p_expires_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  acquired_user_id uuid;
begin
  insert into public.playback_sessions (user_id, session_id, video_uid, expires_at, updated_at)
  values (p_user_id, p_session_id, p_video_uid, p_expires_at, now())
  on conflict (user_id) do update
    set session_id = excluded.session_id,
        video_uid = excluded.video_uid,
        expires_at = excluded.expires_at,
        updated_at = now()
    where public.playback_sessions.expires_at <= now()
       or public.playback_sessions.session_id = excluded.session_id
  returning user_id into acquired_user_id;

  return acquired_user_id is not null;
end;
$$;

revoke all on function public.acquire_playback_session(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.acquire_playback_session(uuid, text, text, timestamptz) to service_role;
