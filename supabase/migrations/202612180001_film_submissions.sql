-- AI FLIX film submissions
create table if not exists public.film_submissions (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique default ('AIF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  filmmaker_name text not null,
  email text not null,
  phone text,
  film_title text not null,
  production_type text not null check (production_type in ('Traditional','AI-generated','Hybrid AI and traditional')),
  format text not null,
  genre text,
  runtime text,
  language text,
  country text,
  year integer,
  synopsis text not null,
  screening_url text not null,
  poster_url text,
  trailer_url text,
  ai_tools text,
  rights_confirmed boolean not null default false,
  privacy_confirmed boolean not null default false,
  status text not null default 'new' check (status in ('new','screening','awaiting_documents','founder_review','accepted','on_hold','declined','agreement_pending','ready_to_publish','published')),
  created_at timestamptz not null default now()
);

alter table public.film_submissions enable row level security;

drop policy if exists "Anyone can submit a film" on public.film_submissions;
create policy "Anyone can submit a film"
on public.film_submissions for insert
to anon, authenticated
with check (
  rights_confirmed = true
  and privacy_confirmed = true
  and length(trim(filmmaker_name)) > 1
  and length(trim(film_title)) > 1
  and length(trim(synopsis)) > 20
  and screening_url like 'https://%'
);

-- No public SELECT, UPDATE, or DELETE policies are created.
-- Review access must be granted only to the authorised AI FLIX founder/admin.
