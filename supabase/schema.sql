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

-- ---------- Upload links for the parent's AI agent ----------
-- A secret link that can only ADD a report for one child: it never shows reports, history, other children or who the
-- parent is, and it cannot delete. The secret itself (the token) is never stored, only its SHA-256 hash.
-- One link per child: a new one replaces it. It ends after 90 days, or when the parent or the child is deleted.
create table if not exists public.agent_links (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  parent_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kid_id     text not null check (char_length(kid_id) between 1 and 64), -- not a foreign key: the child may not have a report yet
  child      jsonb not null check (jsonb_typeof(child) = 'object' and octet_length(child::text) <= 2000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '90 days',
  saves_on   date,                               -- the day (UTC) that `saves` counts
  saves      int not null default 0,
  unique (parent_id, kid_id)
);

alter table public.agent_links enable row level security;
drop policy if exists "own agent links" on public.agent_links;
create policy "own agent links" on public.agent_links for all to authenticated
  using (parent_id = (select auth.uid())) with check (parent_id = (select auth.uid()));

-- Nothing for a visitor without a login. A parent sets only these three columns, so the 90 days are always ours.
revoke all on public.agent_links from public, anon, authenticated;
grant select, delete on public.agent_links to authenticated;
grant insert (token_hash, kid_id, child), update (token_hash, kid_id, child) on public.agent_links to authenticated;

-- A new token starts a new 90 days; saving the same token again does not make it live longer
create or replace function public.agent_link_new_token() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.token_hash is distinct from old.token_hash then
    new.created_at := now();
    new.expires_at := now() + interval '90 days';
  end if;
  return new;
end $$;
drop trigger if exists agent_link_new_token on public.agent_links;
create trigger agent_link_new_token before update on public.agent_links
  for each row execute function public.agent_link_new_token();

-- Deleting a child ends the child's link, so the agent cannot bring the child back
create or replace function public.agent_link_end_with_kid() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.agent_links where parent_id = old.parent_id and kid_id = old.id;
  return old;
end $$;
drop trigger if exists agent_link_end_with_kid on public.kids;
create trigger agent_link_end_with_kid after delete on public.kids
  for each row execute function public.agent_link_end_with_kid();

-- What the link may know about its child: name, gender and age (counted from the birthday, when there is one)
create or replace function public.agent_child_details(child jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  born date;
begin
  if child->>'birthday' ~ '^\d{4}-\d{2}-\d{2}$' then
    begin
      born := (child->>'birthday')::date;
    exception when others then
      born := null;
    end;
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'name', child->'name', 'gender', child->'gender', 'birthday', child->'birthday',
    'age', case when born <= current_date then to_jsonb(extract(year from age(current_date, born))::int) else child->'age' end));
end $$;

-- The child of a working link, or null for a wrong, ended or cancelled one
create or replace function public.agent_link_child(token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.agent_child_details(coalesce(k.child, l.child))
  from public.agent_links l
  left join public.kids k on k.parent_id = l.parent_id and k.id = l.kid_id
  where l.token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex') and l.expires_at > now()
$$;

-- Is this a report the app can show? The size, the dates and the parts the report screen reads.
create or replace function public.agent_report_ok(rep jsonb, want text, max_days int) returns boolean
language plpgsql stable set search_path = '' as $$
declare
  first_day date;
  last_day date;
begin
  if jsonb_typeof(rep) is distinct from 'object' or octet_length(rep::text) > 300000
    or rep->>'period' is distinct from want then return false; end if;
  if coalesce(rep #>> '{range,from}', '') !~ '^\d{4}-\d{2}-\d{2}$'
    or coalesce(rep #>> '{range,to}', '') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
  first_day := (rep #>> '{range,from}')::date;
  last_day := (rep #>> '{range,to}')::date;
  -- not in the future: a report from 2099 would hide every real one after it
  if first_day > last_day or last_day - first_day >= max_days
    or first_day < date '2015-01-01' or last_day > current_date + 1 then return false; end if;

  if jsonb_typeof(rep->'summary') is distinct from 'string'
    or jsonb_typeof(rep->'safetyScore') is distinct from 'number'
    or jsonb_typeof(rep->'areas') is distinct from 'object'
    or jsonb_typeof(rep #> '{stats,videos}') is distinct from 'number'
    or jsonb_typeof(rep #> '{stats,minutes}') is distinct from 'number'
    or jsonb_typeof(rep #> '{stats,nightPercent}') is distinct from 'number'
    or jsonb_typeof(rep #> '{stats,messages}') is distinct from 'number'
    or jsonb_typeof(rep #> '{stats,minutesPerDay}') is distinct from 'array'
    or jsonb_typeof(rep #> '{stats,daily}') is distinct from 'array'
    or jsonb_typeof(rep #> '{stats,hours}') is distinct from 'array'
    or jsonb_typeof(rep #> '{patterns,authors}') is distinct from 'array'
    or jsonb_typeof(rep #> '{patterns,contacts}') is distinct from 'array'
    or jsonb_typeof(rep->'topics') is distinct from 'array'
    or jsonb_typeof(rep->'searches') is distinct from 'array'
    or jsonb_typeof(rep->'alerts') is distinct from 'array' then return false; end if;
  if jsonb_typeof(rep->'platforms') is not null and (jsonb_typeof(rep->'platforms') <> 'array'
    or exists (select 1 from jsonb_array_elements(rep->'platforms') p where p not in ('"tiktok"', '"youtube"', '"instagram"')))
    then return false; end if;
  if coalesce(jsonb_typeof(rep->'compare'), 'null') <> 'null' and (
    jsonb_typeof(rep #> '{compare,cur}') is distinct from 'object'
    or jsonb_typeof(rep #> '{compare,prev}') is distinct from 'object') then return false; end if;

  if exists (select 1 from jsonb_array_elements(rep #> '{stats,hours}') h where jsonb_typeof(h) <> 'array') then return false; end if;
  if exists (select 1 from jsonb_array_elements(rep->'topics') t where jsonb_typeof(t->'name') is distinct from 'string'
    or jsonb_typeof(t->'percent') is distinct from 'number' or coalesce(t->>'level', '') not in ('green', 'yellow', 'red')
    or jsonb_typeof(t->'examples') is distinct from 'array') then return false; end if;
  if exists (select 1 from jsonb_array_elements(rep->'searches') s where jsonb_typeof(s->'text') is distinct from 'string'
    or jsonb_typeof(s->'count') is distinct from 'number' or coalesce(s->>'level', '') not in ('green', 'yellow', 'red')) then return false; end if;
  if exists (select 1 from jsonb_array_elements(rep->'alerts') a where jsonb_typeof(a->'title') is distinct from 'string'
    or coalesce(a->>'level', '') not in ('green', 'yellow', 'red') or jsonb_typeof(a->'highlight') is distinct from 'array') then return false; end if;
  if exists (select 1 from jsonb_array_elements(rep->'alerts') a, jsonb_array_elements(a->'highlight') w
    where jsonb_typeof(w) <> 'string') then return false; end if;
  return true;
exception when others then
  return false; -- e.g. 2026-02-31
end $$;

-- One week's line in the history (weekSummary in parsers/trends.js): the known fields only, or null when it is not one
create or replace function public.agent_week_summary(summary jsonb, week_to text) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(summary) is distinct from 'object' or octet_length(summary::text) > 20000
    or summary->>'to' is distinct from week_to
    or jsonb_typeof(summary->'minutes') is distinct from 'number'
    or coalesce(jsonb_typeof(summary->'score'), 'null') not in ('number', 'null')
    or coalesce(jsonb_typeof(summary->'nightPercent'), 'null') not in ('number', 'null')
    or jsonb_typeof(summary->'alerts') is distinct from 'array'
    or jsonb_typeof(summary->'authors') is distinct from 'array'
    or jsonb_typeof(summary->'contacts') is distinct from 'array' then return null; end if;
  if exists (select 1 from jsonb_array_elements(summary->'alerts') a where jsonb_typeof(a) <> 'object')
    or exists (select 1 from jsonb_array_elements((summary->'authors') || (summary->'contacts')) n where jsonb_typeof(n) <> 'string')
    then return null; end if;
  return jsonb_build_object('to', summary->'to', 'minutes', summary->'minutes', 'score', summary->'score',
    'nightPercent', summary->'nightPercent', 'alerts', summary->'alerts', 'authors', summary->'authors', 'contacts', summary->'contacts');
end $$;

-- Saves one finished report (its week and month) for the link's child. Answers only true, or an error:
-- invalid_link, daily_limit (20 a day) or bad_report.
create or replace function public.agent_save_report(token text, platform text, week jsonb, month jsonb, summary jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  link public.agent_links;
  details jsonb;
  line jsonb;
  today date := (now() at time zone 'utc')::date;
begin
  select * into link from public.agent_links l
    where l.token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex') and l.expires_at > now()
    for update; -- two uploads at once wait for each other, so the daily limit counts both
  if not found then raise exception 'invalid_link'; end if;
  if link.saves_on = today and link.saves >= 20 then raise exception 'daily_limit'; end if;

  if platform is null or platform not in ('tiktok', 'youtube', 'instagram', 'combined')
    or not public.agent_report_ok(week, 'week', 7) or not public.agent_report_ok(month, 'month', 30)
    then raise exception 'bad_report'; end if;
  line := public.agent_week_summary(summary, week #>> '{range,to}');
  if line is null then raise exception 'bad_report'; end if;

  update public.agent_links l set saves_on = today, saves = case when l.saves_on = today then l.saves + 1 else 1 end
    where l.token_hash = link.token_hash;

  -- a child who is already here keeps their details and settings; the week joins the history like addWeek in lib/savedKids.js
  insert into public.kids as k (parent_id, id, child, platform, from_file, history, updated_at)
    values (link.parent_id, link.kid_id, link.child, agent_save_report.platform, true, jsonb_build_array(line), now())
  on conflict (parent_id, id) do update set
    platform = excluded.platform,
    from_file = true,
    updated_at = now(),
    history = (
      select jsonb_agg(w.h order by w.h->>'to' collate "C") from (
        select x.h from (
          select e as h from jsonb_array_elements(case when jsonb_typeof(k.history) = 'array' then k.history else '[]'::jsonb end) e
            where e->>'to' is distinct from line->>'to'
          union all select line
        ) x order by x.h->>'to' collate "C" desc limit 12
      ) w)
  returning public.agent_child_details(k.child) into details;

  -- the report always carries this child's own details, whatever was sent
  insert into public.reports (parent_id, kid_id, period, range_from, range_to, report)
  select link.parent_id, link.kid_id, r.rep->>'period', (r.rep #>> '{range,from}')::date, (r.rep #>> '{range,to}')::date,
    r.rep || jsonb_build_object('child', details, 'fromFile', true, 'platform', agent_save_report.platform)
  from (values (week), (month)) r(rep)
  on conflict (parent_id, kid_id, period, range_to) do update set range_from = excluded.range_from, report = excluded.report;
  return true;
end $$;

-- Supabase lets everyone run a new function in `public`: close them all, then open only the two that the link uses
revoke execute on function public.agent_link_new_token(), public.agent_link_end_with_kid(), public.agent_child_details(jsonb),
  public.agent_report_ok(jsonb, text, int), public.agent_week_summary(jsonb, text), public.agent_link_child(text),
  public.agent_save_report(text, text, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.agent_link_child(text), public.agent_save_report(text, text, jsonb, jsonb, jsonb) to anon, authenticated;
