-- FeedBack database: paste this whole file into Supabase → SQL Editor → Run. Safe to run again.
-- Each parent sees only their own children and reports (Row Level Security on auth.uid()).
-- Only finished, analyzed reports are stored here. Never the export file itself.

create table if not exists public.kids (
  parent_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         text not null,                      -- the app's own id for the child
  child      jsonb not null,                     -- { name, gender, age, ... }
  platform   text,
  from_file  boolean not null default false,     -- false = the sample report
  prefs      jsonb,                              -- the child's settings
  history    jsonb not null default '[]'::jsonb, -- one short summary per uploaded week, for trends
  updated_at timestamptz not null default now(),
  primary key (parent_id, id)
);

-- One row per analyzed report. A new upload for the same end date replaces that row,
-- so older weeks stay and the backend can compare them.
create table if not exists public.reports (
  parent_id  uuid not null default auth.uid(),
  kid_id     text not null,
  period     text not null check (period in ('week', 'month')),
  range_from date,
  range_to   date not null,
  report     jsonb not null,                     -- the full report (contract 2)
  created_at timestamptz not null default now(),
  primary key (parent_id, kid_id, period, range_to),
  foreign key (parent_id, kid_id) references public.kids (parent_id, id) on delete cascade
);
create index if not exists reports_latest on public.reports (parent_id, kid_id, period, range_to desc);

alter table public.kids enable row level security;
alter table public.reports enable row level security;

drop policy if exists "own kids" on public.kids;
create policy "own kids" on public.kids for all to authenticated
  using (parent_id = (select auth.uid())) with check (parent_id = (select auth.uid()));

drop policy if exists "own reports" on public.reports;
create policy "own reports" on public.reports for all to authenticated
  using (parent_id = (select auth.uid())) with check (parent_id = (select auth.uid()));
