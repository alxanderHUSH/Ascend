-- Ascend cloud schema. Run in the Supabase SQL editor (or `supabase db push`).
-- Every row belongs to exactly one auth user; RLS guarantees no one can read another user's data.

create table if not exists public.records (
  user_id           uuid        not null references auth.users (id) on delete cascade,
  collection        text        not null,
  id                text        not null,
  data              jsonb,
  client_updated_at bigint      not null,
  deleted           boolean     not null default false,
  server_updated_at timestamptz not null default now(),
  primary key (user_id, collection, id)
);

create index if not exists records_pull_idx on public.records (user_id, server_updated_at);

-- The pull cursor must come from the server clock, never the client's.
create or replace function public.touch_server_updated_at()
returns trigger language plpgsql as $$
begin
  new.server_updated_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists records_touch on public.records;
create trigger records_touch
  before insert or update on public.records
  for each row execute function public.touch_server_updated_at();

alter table public.records enable row level security;

drop policy if exists "own rows: select" on public.records;
drop policy if exists "own rows: insert" on public.records;
drop policy if exists "own rows: update" on public.records;
drop policy if exists "own rows: delete" on public.records;

create policy "own rows: select" on public.records for select using (auth.uid() = user_id);
create policy "own rows: insert" on public.records for insert with check (auth.uid() = user_id);
create policy "own rows: update" on public.records for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows: delete" on public.records for delete using (auth.uid() = user_id);

-- Progress photos (Stage 4): private bucket, files stored under "<user_id>/...".
insert into storage.buckets (id, name, public)
values ('progress-photos', 'progress-photos', false)
on conflict (id) do update set public = false;

drop policy if exists "photos: own read" on storage.objects;
drop policy if exists "photos: own write" on storage.objects;
drop policy if exists "photos: own delete" on storage.objects;

create policy "photos: own read" on storage.objects for select
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: own write" on storage.objects for insert
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: own delete" on storage.objects for delete
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Lets a user erase every cloud record they own from Settings → Data.
create or replace function public.delete_my_data()
returns void language sql security invoker as $$
  delete from public.records where user_id = auth.uid();
$$;
