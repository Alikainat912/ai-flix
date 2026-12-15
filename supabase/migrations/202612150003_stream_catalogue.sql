-- AI FLIX private Cloudflare Stream catalogue.
create table if not exists public.stream_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  year integer not null default extract(year from now())::integer,
  duration text not null default '',
  genre text not null default 'Original Cinema',
  poster_url text not null default '',
  cloudflare_uid text not null unique,
  status text not null default 'ready' check (status in ('processing','ready','failed')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.stream_videos enable row level security;
drop policy if exists "Anyone can view ready Stream catalogue" on public.stream_videos;
create policy "Anyone can view ready Stream catalogue"
  on public.stream_videos for select
  to anon, authenticated
  using (status = 'ready');

revoke all on public.stream_videos from anon, authenticated;
grant select (id,title,description,year,duration,genre,poster_url,cloudflare_uid,status,created_at)
  on public.stream_videos to anon, authenticated;

create index if not exists stream_videos_created_at_idx
  on public.stream_videos (created_at desc);
