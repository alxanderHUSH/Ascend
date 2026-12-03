-- Stage 3: Apple Health via an iPhone Shortcut.
--
-- The Shortcut can't sign in, so each user creates a private "connection code" in
-- Ascend (Profile → Apple Health). Only a SHA-256 hash of the code is stored. The
-- Shortcut calls ingest_health(code, ...) once or more per day; the function looks up
-- the owner by hash and upserts that day's totals into public.records as
-- `healthDaily` rows, which the app pulls in with its normal sync.
--
-- Run once in Supabase → SQL Editor (Database mode). Safe to re-run.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.health_tokens (
  user_id      uuid        primary key references auth.users (id) on delete cascade,
  token_hash   text        not null unique,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.health_tokens enable row level security;
drop policy if exists "own token: select" on public.health_tokens;
create policy "own token: select" on public.health_tokens for select using (auth.uid() = user_id);
-- No insert/update/delete policies: only the functions below (security definer) write here.

-- Create (or replace) the signed-in user's connection code. Returns the plain code once.
create or replace function public.create_health_token()
returns text
language plpgsql security definer set search_path = public, extensions
as $$
declare
  tok text;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  tok := 'asc_' || encode(gen_random_bytes(24), 'hex');
  insert into public.health_tokens (user_id, token_hash)
  values (auth.uid(), encode(digest(tok, 'sha256'), 'hex'))
  on conflict (user_id) do update
    set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
  return tok;
end $$;

create or replace function public.revoke_health_token()
returns void
language sql security definer set search_path = public
as $$
  delete from public.health_tokens where user_id = auth.uid();
$$;

-- Called by the Shortcut with the publishable (anon) key. Every metric is optional.
create or replace function public.ingest_health(
  token        text,
  day          text,
  steps        numeric default null,
  active_kcal  numeric default null,
  exercise_min numeric default null,
  resting_hr   numeric default null,
  hrv_ms       numeric default null
)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  uid    uuid;
  now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  saved  int := 0;
  m      record;
begin
  select h.user_id into uid
  from public.health_tokens h
  where h.token_hash = encode(digest(coalesce(trim(token), ''), 'sha256'), 'hex');
  if uid is null then
    raise exception 'Invalid connection code. Create a new one in Ascend → Profile → Apple Health.';
  end if;

  day := trim(day);
  if day !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'day must look like 2026-12-03 (Format Date → Custom → yyyy-MM-dd)';
  end if;

  update public.health_tokens set last_used_at = now() where user_id = uid;

  for m in
    select * from (values
      ('steps',        steps,        0::numeric, 200000::numeric),
      ('active_kcal',  active_kcal,  0,          20000),
      ('exercise_min', exercise_min, 0,          1440),
      ('resting_hr',   resting_hr,   20,         250),
      ('hrv_ms',       hrv_ms,       1,          500)
    ) as t(metric, val, lo, hi)
  loop
    -- Skip missing values; ignore readings that can't be real rather than storing them.
    continue when m.val is null or m.val < m.lo or m.val > m.hi;
    -- A day with no heart readings comes through as 0 from Shortcuts: don't store it.
    continue when m.metric in ('resting_hr', 'hrv_ms') and m.val = 0;

    insert into public.records (user_id, collection, id, data, client_updated_at, deleted)
    values (
      uid,
      'healthDaily',
      'hk_' || day || '_' || m.metric,
      jsonb_build_object(
        'id', 'hk_' || day || '_' || m.metric,
        'date', day,
        'metric', m.metric,
        'value', round(m.val, 1),
        'source', 'apple_health',
        'createdAt', now_ms,
        'updatedAt', now_ms
      ),
      now_ms,
      false
    )
    on conflict (user_id, collection, id) do update
      set data = excluded.data, client_updated_at = excluded.client_updated_at, deleted = false;
    saved := saved + 1;
  end loop;

  return jsonb_build_object('ok', true, 'day', day, 'saved', saved);
end $$;

revoke all on function public.create_health_token() from public, anon;
revoke all on function public.revoke_health_token() from public, anon;
grant execute on function public.create_health_token() to authenticated;
grant execute on function public.revoke_health_token() to authenticated;
revoke all on function public.ingest_health(text, text, numeric, numeric, numeric, numeric, numeric) from public;
grant execute on function public.ingest_health(text, text, numeric, numeric, numeric, numeric, numeric) to anon, authenticated;
