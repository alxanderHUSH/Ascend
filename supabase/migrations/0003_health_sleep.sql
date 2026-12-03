-- Stage 4: optional sleep total from the Apple Health Shortcut.
--
-- Adds a `sleep_hours` field to ingest_health. Shortcuts that don't send it keep working.
-- It is stored as a `healthDaily` record (metric "sleep_hours") dated the morning the sleep
-- ended. Your own sleep check-in for that morning always takes priority in the app.
--
-- Run once in Supabase → SQL Editor. Safe to re-run.

drop function if exists public.ingest_health(text, text, numeric, numeric, numeric, numeric, numeric);

create or replace function public.ingest_health(
  token        text,
  day          text,
  steps        numeric default null,
  active_kcal  numeric default null,
  exercise_min numeric default null,
  resting_hr   numeric default null,
  hrv_ms       numeric default null,
  sleep_hours  numeric default null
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
      ('hrv_ms',       hrv_ms,       1,          500),
      ('sleep_hours',  sleep_hours,  0,          24)
    ) as t(metric, val, lo, hi)
  loop
    -- Skip missing values; ignore readings that can't be real rather than storing them.
    continue when m.val is null or m.val < m.lo or m.val > m.hi;
    -- Days with no heart or sleep readings come through as 0 from Shortcuts: don't store them.
    continue when m.metric in ('resting_hr', 'hrv_ms', 'sleep_hours') and m.val = 0;

    insert into public.records (user_id, collection, id, data, client_updated_at, deleted)
    values (
      uid,
      'healthDaily',
      'hk_' || day || '_' || m.metric,
      jsonb_build_object(
        'id', 'hk_' || day || '_' || m.metric,
        'date', day,
        'metric', m.metric,
        'value', round(m.val, 2),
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

revoke all on function public.ingest_health(text, text, numeric, numeric, numeric, numeric, numeric, numeric) from public;
grant execute on function public.ingest_health(text, text, numeric, numeric, numeric, numeric, numeric, numeric) to anon, authenticated;
