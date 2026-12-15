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
