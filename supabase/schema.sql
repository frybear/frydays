-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.

create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Which list the task is in: a date ("2026-12-15") or a someday list ("someday:ideas").
  list_key    text not null,
  -- Sort order within the list. A float, so a dragged task can be placed
  -- between two others (midpoint) without renumbering the list.
  position    double precision not null,
  text        text not null default '',
  done        boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists tasks_user_list_idx on public.tasks (user_id, list_key, position);

-- Let signed-in users reach the table at all (newer Supabase projects don't
-- grant this automatically). Row-level security below still limits each
-- user to their own rows; anonymous visitors get no access.
grant select, insert, update, delete on table public.tasks to authenticated;

-- Row-level security: each signed-in user can only see and change their own tasks.
alter table public.tasks enable row level security;

drop policy if exists "Users manage their own tasks" on public.tasks;
create policy "Users manage their own tasks" on public.tasks
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Keep updated_at current.
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists tasks_touch_updated_at on public.tasks;
create trigger tasks_touch_updated_at before update on public.tasks
  for each row execute function public.touch_updated_at();

-- Optional task color: a palette name such as "red" or "blue" (null = none).
alter table public.tasks add column if not exists color text;

-- Optional longer notes for a task, shown in its Notes panel (null = none).
alter table public.tasks add column if not exists notes text;

-- File attachments --------------------------------------------------------
-- Each task keeps a small list of its files: [{ path, name, size, type }].
alter table public.tasks add column if not exists files jsonb not null default '[]'::jsonb;

-- A private storage bucket (50 MB per file, the free plan's maximum).
insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 52428800)
on conflict (id) do nothing;

-- Files live under "<user id>/<task id>/...": each user can only reach their own folder.
drop policy if exists "Users manage their own attachments" on storage.objects;
create policy "Users manage their own attachments" on storage.objects
  for all to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);

-- Timed tasks ---------------------------------------------------------------
-- Optional start and end time on a day's task (local time of day).
alter table public.tasks add column if not exists start_time time;
alter table public.tasks add column if not exists end_time time;

-- Reminders (push notifications) ---------------------------------------------
-- remind_offset: minutes before the start time (0 = at the start), or null.
-- remind_at: when to notify (computed in the app from the day, time and offset).
-- reminded_at: set by the send-reminders function once the notification went out.
alter table public.tasks add column if not exists remind_offset integer;
alter table public.tasks add column if not exists remind_at timestamptz;
alter table public.tasks add column if not exists reminded_at timestamptz;
create index if not exists tasks_due_reminders_idx on public.tasks (remind_at) where reminded_at is null;

-- The devices (browsers / home-screen apps) each user turned notifications on for.
create table if not exists public.push_subscriptions (
  endpoint    text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;
drop policy if exists "Users manage their own devices" on public.push_subscriptions;
create policy "Users manage their own devices" on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- The keys that sign notifications. Created by the send-reminders function on
-- first use. No access rules on purpose: only that server function can read it.
create table if not exists public.push_keys (
  id           integer primary key check (id = 1),
  public_key   text not null,
  private_key  text not null
);
alter table public.push_keys enable row level security;
revoke all on table public.push_keys from anon, authenticated;

-- The send-reminders function signs in as the service role. It skips the
-- access rules above, but newer Supabase projects still need these grants.
grant select, insert on table public.push_keys to service_role;
grant select, update on table public.tasks to service_role;
grant select, delete on table public.push_subscriptions to service_role;

-- Run the send-reminders function every minute.
-- If you use a different Supabase project, change the URL to your project's.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule(
  'send-reminders',
  '* * * * *',
  $$ select net.http_post(
       url := 'https://cgloahsgpcjgruovzoev.supabase.co/functions/v1/send-reminders',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{}'::jsonb
     ) $$
);

-- ---------------------------------------------------------------------------
-- Custom undated lists (the row below the week): rename, add, delete, reorder.
-- Tasks point at a list by its key ("someday:..."), which never changes, so
-- renaming a list doesn't touch its tasks. The app creates the four built-in
-- lists (Someday, Ideas, Shopping, Notes) the first time it finds none.
-- ---------------------------------------------------------------------------
create table if not exists public.lists (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key         text not null,
  name        text not null,
  position    double precision not null,
  created_at  timestamptz not null default now(),
  unique (user_id, key)
);

grant select, insert, update, delete on table public.lists to authenticated;

alter table public.lists enable row level security;

drop policy if exists "Users manage their own lists" on public.lists;
create policy "Users manage their own lists" on public.lists
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Calendar subscriptions: iCal links (Google Calendar, iCloud, Outlook, ...)
-- whose events are shown, read-only, in the planner's days. The links are
-- private (anyone with one can read that calendar), so each user only sees
-- their own. The calendar-events Edge Function reads them as that user.
-- ---------------------------------------------------------------------------
create table if not exists public.calendars (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null,
  url         text not null,
  -- A task color name (red, orange, ...), so events match the palette.
  color       text not null default 'blue',
  created_at  timestamptz not null default now()
);

grant select, insert, update, delete on table public.calendars to authenticated;

alter table public.calendars enable row level security;

drop policy if exists "Users manage their own calendars" on public.calendars;
create policy "Users manage their own calendars" on public.calendars
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Repeating tasks: a series holds the rule and what each copy starts with.
-- Each day it falls on gets an ordinary task (series_id + series_date), made
-- by the app when that day is first shown. Days whose copy was deleted are
-- kept in `skipped` so they don't come back. See lib/repeat.ts.
-- ---------------------------------------------------------------------------
create table if not exists public.task_series (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  text           text not null default '',
  color          text,
  notes          text,
  start_time     time,
  end_time       time,
  remind_offset  integer,
  -- Every `every` days / weeks / months / years from starts_on; weekly
  -- rules on `weekdays` (0 = Monday ... 6 = Sunday).
  freq           text not null check (freq in ('day', 'week', 'month', 'year')),
  every          integer not null default 1 check (every between 1 and 99),
  weekdays       smallint[],
  starts_on      date not null,
  ends_on        date,
  skipped        date[] not null default '{}',
  created_at     timestamptz not null default now()
);
grant select, insert, update, delete on table public.task_series to authenticated;
alter table public.task_series enable row level security;
drop policy if exists "Users manage their own repeating tasks" on public.task_series;
create policy "Users manage their own repeating tasks" on public.task_series
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

alter table public.tasks add column if not exists series_id uuid references public.task_series (id) on delete set null;
alter table public.tasks add column if not exists series_date date;
-- One copy per series and day.
create unique index if not exists tasks_series_day_idx on public.tasks (series_id, series_date);
