-- Stage 5: AI coach usage cap + phone push notifications.
--
-- Run once in Supabase → SQL Editor. Safe to re-run.
--
-- How notifications work:
--   * Each device that turns notifications on stores its Web Push subscription here.
--   * The app copies the reminder schedule (and the device's time zone) here.
--   * Every 5 minutes pg_cron runs push_tick(), which finds reminders that are due in each
--     user's local time and sends them to the app's /api/push-send function (pg_net). That
--     function signs and delivers the pushes with the VAPID key kept in Vercel.
--   * A random secret generated below authenticates those calls; it never leaves the database
--     except inside those calls, and the Vercel function checks it with push_check_secret().

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- ------------------------------------------------------------ private config

create table if not exists public.app_config (
  key   text primary key,
  value text not null
);
alter table public.app_config enable row level security; -- no policies: unreadable via the API
revoke all on public.app_config from anon, authenticated;

insert into public.app_config (key, value)
values ('push_secret', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;
insert into public.app_config (key, value)
values ('push_url', 'https://ascend-ten-wheat.vercel.app/api/push-send')
on conflict (key) do nothing;

-- ------------------------------------------------------------ AI coach daily cap

create table if not exists public.coach_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  count   int  not null default 0,
  primary key (user_id, day)
);
alter table public.coach_usage enable row level security;
revoke all on public.coach_usage from anon, authenticated;

-- Called by the /api/coach function with the user's own token. Counts one message and returns
-- the new total for today (UTC). The function refuses once the total passes the limit.
create or replace function public.coach_take(daily_limit int)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  insert into public.coach_usage (user_id, day, count)
  values (auth.uid(), (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day) do update set count = public.coach_usage.count + 1
  returning count into n;
  return n;
end $$;
revoke all on function public.coach_take(int) from public, anon;
grant execute on function public.coach_take(int) to authenticated;

-- ------------------------------------------------------------ push subscriptions

create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "own subs: select" on public.push_subscriptions;
create policy "own subs: select" on public.push_subscriptions for select using (auth.uid() = user_id);
revoke insert, update, delete on public.push_subscriptions from anon, authenticated;

create table if not exists public.push_schedules (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  tz         text  not null,
  reminders  jsonb not null default '[]',
  updated_at timestamptz not null default now()
);
alter table public.push_schedules enable row level security;
drop policy if exists "own schedule: select" on public.push_schedules;
create policy "own schedule: select" on public.push_schedules for select using (auth.uid() = user_id);
revoke insert, update, delete on public.push_schedules from anon, authenticated;

create table if not exists public.push_log (
  user_id     uuid not null references auth.users (id) on delete cascade,
  reminder_id text not null,
  local_day   date not null,
  sent_at     timestamptz not null default now(),
  primary key (user_id, reminder_id, local_day)
);
alter table public.push_log enable row level security;
revoke all on public.push_log from anon, authenticated;

create or replace function public.push_subscribe(endpoint text, p256dh text, auth text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if endpoint !~ '^https://' then raise exception 'Invalid push endpoint'; end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (endpoint, auth.uid(), p256dh, auth)
  on conflict on constraint push_subscriptions_pkey do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

create or replace function public.push_unsubscribe(endpoint text)
returns void
language sql security definer set search_path = public
as $$
  delete from public.push_subscriptions s where s.endpoint = push_unsubscribe.endpoint and s.user_id = auth.uid();
$$;

-- The app sends the whole reminder list whenever it changes.
create or replace function public.push_set_schedule(tz text, reminders jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from pg_timezone_names where name = tz) then raise exception 'Unknown time zone %', tz; end if;
  if jsonb_typeof(reminders) <> 'array' or jsonb_array_length(reminders) > 40 then raise exception 'Invalid reminders'; end if;
  insert into public.push_schedules (user_id, tz, reminders, updated_at)
  values (auth.uid(), tz, reminders, now())
  on conflict (user_id) do update set tz = excluded.tz, reminders = excluded.reminders, updated_at = now();
end $$;

revoke all on function public.push_subscribe(text, text, text) from public, anon;
revoke all on function public.push_unsubscribe(text) from public, anon;
revoke all on function public.push_set_schedule(text, jsonb) from public, anon;
grant execute on function public.push_subscribe(text, text, text) to authenticated;
grant execute on function public.push_unsubscribe(text) to authenticated;
grant execute on function public.push_set_schedule(text, jsonb) to authenticated;

-- ------------------------------------------------------------ server-to-server helpers

-- Lets /api/push-send confirm a call really came from push_tick().
create or replace function public.push_check_secret(secret text)
returns boolean
language sql security definer set search_path = public
as $$
  select exists (select 1 from public.app_config where key = 'push_secret' and value = secret);
$$;

-- Lets /api/push-send remove subscriptions the push service says are gone.
create or replace function public.push_drop(secret text, endpoints text[])
returns int
language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  if not public.push_check_secret(secret) then raise exception 'forbidden'; end if;
  delete from public.push_subscriptions where endpoint = any(endpoints);
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.push_check_secret(text) from public;
revoke all on function public.push_drop(text, text[]) from public;
grant execute on function public.push_check_secret(text) to anon, authenticated;
grant execute on function public.push_drop(text, text[]) to anon, authenticated;

-- ------------------------------------------------------------ the 5-minute tick

-- Sends every reminder whose time has arrived in the user's local time (within the last 15
-- minutes, to ride out a late tick) and that hasn't gone out today. At most 8 per user per day.
create or replace function public.push_tick()
returns int
language plpgsql security definer set search_path = public, extensions
as $$
declare
  items jsonb;
  url    text := (select value from public.app_config where key = 'push_url');
  secret text := (select value from public.app_config where key = 'push_secret');
begin
  with due as (
    select s.user_id, r ->> 'id' as reminder_id, r ->> 'type' as type, r ->> 'label' as label,
           (now() at time zone s.tz)::date as local_day
    from public.push_schedules s
    cross join lateral jsonb_array_elements(s.reminders) r
    where coalesce((r ->> 'enabled')::boolean, false)
      and (r ->> 'time') ~ '^\d{2}:\d{2}$'
      and r -> 'days' @> to_jsonb(extract(dow from now() at time zone s.tz)::int)
      and (now() at time zone s.tz)::time >= (r ->> 'time')::time
      and (now() at time zone s.tz)::time <  (r ->> 'time')::time + interval '15 minutes'
      and (r ->> 'time')::time < time '23:45'
  ),
  fresh as (
    select d.* from due d
    where not exists (select 1 from public.push_log l where l.user_id = d.user_id and l.reminder_id = d.reminder_id and l.local_day = d.local_day)
      and (select count(*) from public.push_log l where l.user_id = d.user_id and l.local_day = d.local_day) < 8
  ),
  logged as (
    insert into public.push_log (user_id, reminder_id, local_day)
    select user_id, reminder_id, local_day from fresh
    on conflict do nothing
    returning user_id, reminder_id
  )
  select jsonb_agg(jsonb_build_object(
           'endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth,
           'type', f.type, 'label', f.label, 'reminder_id', f.reminder_id))
    into items
  from fresh f
  join logged g on g.user_id = f.user_id and g.reminder_id = f.reminder_id
  join public.push_subscriptions p on p.user_id = f.user_id;

  if items is null then return 0; end if;
  perform net.http_post(
    url := url,
    body := jsonb_build_object('items', items),
    headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', secret),
    timeout_milliseconds := 20000
  );
  return jsonb_array_length(items);
end $$;
revoke all on function public.push_tick() from public, anon, authenticated;

-- Old log rows aren't needed after a few days.
create or replace function public.push_log_trim()
returns void language sql security definer set search_path = public
as $$ delete from public.push_log where local_day < (now() at time zone 'utc')::date - 3; $$;
revoke all on function public.push_log_trim() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname in ('ascend-push', 'ascend-push-trim');
select cron.schedule('ascend-push', '*/5 * * * *', 'select public.push_tick()');
select cron.schedule('ascend-push-trim', '17 3 * * *', 'select public.push_log_trim()');

-- Delete-my-data also removes coach usage and push settings.
create or replace function public.delete_my_data()
returns void language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  delete from public.records where user_id = auth.uid();
  delete from public.push_subscriptions where user_id = auth.uid();
  delete from public.push_schedules where user_id = auth.uid();
  delete from public.push_log where user_id = auth.uid();
  delete from public.coach_usage where user_id = auth.uid();
end $$;
revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;
