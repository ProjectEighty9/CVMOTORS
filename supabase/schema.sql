-- CV Motors Ltd: cars for sale, admin login, photo storage.
-- Run once in the Supabase SQL editor (Dashboard > SQL Editor > New query).
-- Safe to re-run: it creates things only if they are missing and replaces the policies.

-- ---------- Cars ----------

create table if not exists public.vehicles (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  status         text not null default 'for_sale'
                   check (status in ('draft', 'for_sale', 'reserved', 'sold')),
  sort_order     integer not null default 0,          -- lower shows first
  reg            text,                                -- "WR16 ZLV"
  title          text not null,                       -- "Hyundai i10 Go"
  variant        text,                                -- "1.0 petrol, Apple CarPlay"
  year           integer check (year between 1950 and 2100),
  colour         text,
  fuel           text,                                -- Petrol, Diesel, Hybrid, Electric
  transmission   text not null default 'manual' check (transmission in ('manual', 'automatic')),
  gears          integer check (gears between 1 and 12),
  seats          integer check (seats between 1 and 20),
  body           text not null default 'other'
                   check (body in ('small', 'hatchback', 'saloon', 'estate', 'suv', 'mpv', 'van', 'other')),
  mileage        integer check (mileage >= 0),
  price          integer check (price >= 0),          -- whole pounds
  tags           text[] not null default '{}',        -- "ULEZ", "4WD"
  description    text,
  video_id       text,                                -- YouTube id, the part after watch?v=
  video_duration text,                                -- "13:06"
  photos         text[] not null default '{}'         -- paths in the vehicle-photos bucket
);

create index if not exists vehicles_public_order on public.vehicles (status, sort_order, created_at desc);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists vehicles_touch on public.vehicles;
create trigger vehicles_touch before update on public.vehicles
  for each row execute function public.touch_updated_at();

-- ---------- Who may edit ----------
-- Add a person by creating their login (Authentication > Users > Add user),
-- then: insert into public.admins (user_id) select id from auth.users where email = 'them@example.com';

create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;
-- No policies on admins: nobody can read or change it through the website, only in the dashboard.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- Rules for the cars table ----------

alter table public.vehicles enable row level security;

drop policy if exists "Visitors see cars on sale" on public.vehicles;
create policy "Visitors see cars on sale" on public.vehicles
  for select to anon, authenticated
  using (status in ('for_sale', 'reserved') or (select public.is_admin()));

drop policy if exists "Admins add cars" on public.vehicles;
create policy "Admins add cars" on public.vehicles
  for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "Admins edit cars" on public.vehicles;
create policy "Admins edit cars" on public.vehicles
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Admins delete cars" on public.vehicles;
create policy "Admins delete cars" on public.vehicles
  for delete to authenticated
  using ((select public.is_admin()));

-- Which roles may reach the tables at all (the policies above then decide the rows)
revoke all on public.vehicles from anon, authenticated;
grant select on public.vehicles to anon;
grant select, insert, update, delete on public.vehicles to authenticated;
revoke all on public.admins from anon, authenticated;

-- ---------- Photos ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vehicle-photos', 'vehicle-photos', true, 5242880, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The bucket is public, so photos load by URL without a policy.
-- Only admins can upload, replace or delete.

drop policy if exists "Admins upload car photos" on storage.objects;
create policy "Admins upload car photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'vehicle-photos' and (select public.is_admin()));

drop policy if exists "Admins replace car photos" on storage.objects;
create policy "Admins replace car photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'vehicle-photos' and (select public.is_admin()))
  with check (bucket_id = 'vehicle-photos' and (select public.is_admin()));

drop policy if exists "Admins delete car photos" on storage.objects;
create policy "Admins delete car photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'vehicle-photos' and (select public.is_admin()));

drop policy if exists "Admins list car photos" on storage.objects;
create policy "Admins list car photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'vehicle-photos' and (select public.is_admin()));
