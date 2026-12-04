-- MTK Meds · Phase 3 operations: job runs (incl. backups and restore drills),
-- error events, alert log, and a restore fingerprint for drills.
-- Everything lives in schema `ops`, which pharmacy users (authenticated) cannot
-- reach. Only the platform's own jobs (service_role) read or write it.

create schema if not exists ops;
revoke all on schema ops from public, anon, authenticated;
grant usage on schema ops to service_role;

-- ---------------------------------------------------------------- job runs
create table ops.job_runs (
  id          bigint generated always as identity primary key,
  job         text not null check (job ~ '^[a-z][a-z0-9_]{1,40}$'),
  status      text not null check (status in ('ok', 'failed')),
  started_at  timestamptz not null default now(),
  finished_at timestamptz not null default now(),
  detail      text check (length(detail) <= 2000)
);
create index job_runs_job_finished on ops.job_runs (job, finished_at desc);

create or replace function ops.record_job_run(p_job text, p_status text, p_started timestamptz default null, p_detail text default null)
returns void language sql as $$
  insert into ops.job_runs (job, status, started_at, detail)
  values (p_job, p_status, coalesce(p_started, now()), left(p_detail, 2000));
$$;

-- ---------------------------------------------------------------- error events
create table ops.error_events (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  source text not null check (length(source) between 1 and 60),
  detail text check (length(detail) <= 2000)
);
create index error_events_at on ops.error_events (at desc);

-- ---------------------------------------------------------------- alert log
-- One row per alert key. Re-firing updates the row; resolution stamps it. Never deleted.
create table ops.alert_log (
  key           text primary key,
  level         text not null check (level in ('critical', 'warning')),
  message       text not null,
  first_seen_at timestamptz not null,
  last_seen_at  timestamptz not null,
  last_sent_at  timestamptz,
  send_count    integer not null default 0,
  resolved_at   timestamptz
);

-- ---------------------------------------------------------------- restore fingerprint
-- Row count + content hash of every business table. A restore is good only when
-- the restored copy's fingerprint equals the source's at the same moment.
create or replace function ops.restore_fingerprint()
returns table (table_name text, row_count bigint, content_md5 text)
language plpgsql stable as $$
declare t text;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and c.relname not like '\_%' order by c.relname
  loop
    return query execute format(
      'select %L::text, count(*)::bigint, md5(coalesce(string_agg(x::text, E''\n'' order by x::text), '''')) from public.%I x', t, t);
  end loop;
end $$;

revoke all on all tables in schema ops from public, anon, authenticated;
revoke execute on all functions in schema ops from public, anon, authenticated;
grant select, insert, update on all tables in schema ops to service_role;
grant usage on all sequences in schema ops to service_role;
grant execute on all functions in schema ops to service_role;
