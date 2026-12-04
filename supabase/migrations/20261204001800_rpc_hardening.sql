-- MTK Meds · RPC hardening found by the Supabase security advisor on the first hosted deploy.
-- Supabase grants EXECUTE on every new public function to `anon` by default, which put all
-- privileged SECURITY DEFINER RPCs (create pharmacy, pay invoice, staff changes, …) on the
-- public REST API. Each one checks the caller's role and refuses anonymous callers, but they
-- should not be reachable at all. Only the three marketplace/guest functions stay public.

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end $$;

grant execute on function public.pharmacy_public_name(uuid) to anon, authenticated;
grant execute on function public.market_search(text, double precision, double precision, int) to anon, authenticated;
grant execute on function public.guest_complaint(uuid, text[], text, boolean, text, text, text) to anon, authenticated;

-- Future functions: no automatic anon grant (Supabase sets this default for `postgres`).
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'postgres') then
    alter default privileges for role postgres in schema public revoke execute on functions from anon, public;
  end if;
end $$;

-- Deploy bookkeeping table: not readable through the API.
alter table if exists public._mtk_migrations enable row level security;

-- Pin search_path on helper functions that have none (advisor: role-mutable search_path).
-- They are invoker-rights helpers; pg_catalog, public keeps every existing reference resolving.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('app', 'ops') and p.prokind = 'f'
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
  loop
    execute format('alter function %s set search_path = pg_catalog, public', f.sig);
  end loop;
end $$;
