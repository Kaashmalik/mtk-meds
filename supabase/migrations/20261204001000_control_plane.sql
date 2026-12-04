-- MTK Meds · Control plane (Phase 4 part 3; Master §6, D-19).
-- Tenant lifecycle with reasons, licence verification, feature flags, global
-- configuration, two-person execution, support elevation, tenant export and a
-- platform health view. Every admin action writes admin_audit_log.

-- ---------------------------------------------------------------- tenant lifecycle
alter table public.tenants drop constraint tenants_lifecycle_check;
alter table public.tenants add constraint tenants_lifecycle_check
  check (lifecycle in ('onboarding', 'pilot', 'live', 'suspended', 'offboarding', 'archived'));
alter table public.tenants
  add column lifecycle_reason     text,
  add column lifecycle_changed_at timestamptz,
  add column licence_verified_by  uuid,
  add column licence_verified_at  timestamptz;

/**
 * SECURITY FIX: the owner-update policy let a pharmacy owner change its own
 * lifecycle and licence dates (and so bypass the licence block on sales).
 * Pharmacy users may still rename their pharmacy; these columns change only
 * through the audited admin functions below (which run as the function owner).
 */
create or replace function app.guard_tenant_columns() returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and (
       new.lifecycle is distinct from old.lifecycle or new.lifecycle_reason is distinct from old.lifecycle_reason
    or new.licence_number is distinct from old.licence_number or new.licence_valid_until is distinct from old.licence_valid_until
    or new.licence_verified_by is distinct from old.licence_verified_by or new.licence_verified_at is distinct from old.licence_verified_at) then
    raise exception 'lifecycle and licence details are changed by MTK Meds verification, not by the pharmacy'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
create trigger tenants_guard_columns before update on public.tenants
  for each row execute function app.guard_tenant_columns();

/** Mirrors LIFECYCLE_TRANSITIONS in packages/domain/src/controlplane.ts. Null = not allowed. */
create or replace function app.tenant_transition_roles(p_from text, p_to text)
returns text[] language sql immutable as $$
  select case p_from || '>' || p_to
    when 'onboarding>pilot'     then array['verification', 'super_admin']
    when 'onboarding>live'      then array['verification', 'super_admin']
    when 'onboarding>offboarding' then array['super_admin']
    when 'pilot>live'           then array['verification', 'super_admin']
    when 'pilot>suspended'      then array['super_admin']
    when 'pilot>offboarding'    then array['super_admin']
    when 'live>suspended'       then array['super_admin']
    when 'live>offboarding'     then array['super_admin']
    when 'suspended>live'       then array['super_admin']
    when 'suspended>offboarding' then array['super_admin']
    when 'offboarding>live'     then array['super_admin']
  end;
$$;

create or replace function public.admin_set_tenant_lifecycle(p_tenant uuid, p_to text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t public.tenants%rowtype;
  v_roles text[];
begin
  if p_to = 'archived' then
    raise exception 'archiving needs an approved two-person request (tenant.delete)' using errcode = 'insufficient_privilege';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'give a reason'; end if;
  select * into t from public.tenants where id = p_tenant for update;
  if not found then raise exception 'pharmacy not found'; end if;
  v_roles := app.tenant_transition_roles(t.lifecycle, p_to);
  if v_roles is null then raise exception 'a pharmacy cannot move from % to %', t.lifecycle, p_to; end if;
  if not app.is_platform_admin(v_roles) then
    raise exception 'your admin role cannot move a pharmacy to %', p_to using errcode = 'insufficient_privilege';
  end if;
  if p_to in ('pilot', 'live') and (t.licence_verified_at is null or t.licence_valid_until < app.pakistan_today()) then
    raise exception 'verify a current drug-sale licence first';
  end if;
  update public.tenants set lifecycle = p_to, lifecycle_reason = trim(p_reason), lifecycle_changed_at = now() where id = p_tenant;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, before, after)
  values (auth.uid(), 'tenant.lifecycle', p_tenant, trim(p_reason),
          jsonb_build_object('lifecycle', t.lifecycle), jsonb_build_object('lifecycle', p_to));
end $$;

/** Verification team records the checked drug-sale licence (D-14). */
create or replace function public.admin_verify_licence(p_tenant uuid, p_number text, p_valid_until date, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.tenants%rowtype;
begin
  if not app.is_platform_admin(array['verification', 'super_admin']) then
    raise exception 'only verification admins record licences' using errcode = 'insufficient_privilege';
  end if;
  if length(trim(coalesce(p_number, ''))) < 3 then raise exception 'licence number is required'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'give a reason'; end if;
  select * into t from public.tenants where id = p_tenant for update;
  if not found then raise exception 'pharmacy not found'; end if;
  update public.tenants
     set licence_number = trim(p_number), licence_valid_until = p_valid_until,
         licence_verified_by = auth.uid(), licence_verified_at = now()
   where id = p_tenant;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, before, after)
  values (auth.uid(), 'tenant.licence_verified', p_tenant, trim(p_reason),
          jsonb_build_object('number', t.licence_number, 'valid_until', t.licence_valid_until),
          jsonb_build_object('number', trim(p_number), 'valid_until', p_valid_until));
end $$;

-- ---------------------------------------------------------------- feature flags
create table public.feature_flags (
  key              text primary key check (key ~ '^[a-z][a-z0-9_.]{2,60}$'),
  description      text not null,
  enabled          boolean not null default false,
  killed           boolean not null default false,
  rollout_percent  integer not null default 0 check (rollout_percent between 0 and 100),
  updated_at       timestamptz not null default now()
);

create table public.feature_flag_overrides (
  flag_key  text not null references public.feature_flags (key) on delete cascade,
  scope     text not null check (scope in ('plan', 'tenant', 'branch')),
  scope_id  text not null,
  enabled   boolean not null,
  primary key (flag_key, scope, scope_id)
);

/** Every flag change is audited (who, what, before/after). */
create or replace function app.audit_flag_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_row jsonb := coalesce(v_new, v_old);
begin
  insert into public.admin_audit_log (actor, action, tenant_id, reason, before, after)
  values (auth.uid(), 'flag.' || lower(tg_op) || '.' || tg_table_name,
          case when v_row->>'scope' = 'tenant' then (v_row->>'scope_id')::uuid end,
          'feature flag change', v_old, v_new);
  return null;
end $$;
create trigger feature_flags_audit after insert or update or delete on public.feature_flags
  for each row execute function app.audit_flag_change();
create trigger feature_flag_overrides_audit after insert or update or delete on public.feature_flag_overrides
  for each row execute function app.audit_flag_change();

/** Kill switch: super admin or safety officer, immediate, single person (stopping harm must be fast). */
create or replace function public.admin_kill_feature(p_key text, p_killed boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_platform_admin(array['super_admin', 'safety_officer']) then
    raise exception 'only super admins or safety officers use the kill switch' using errcode = 'insufficient_privilege';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'give a reason'; end if;
  update public.feature_flags set killed = p_killed, updated_at = now() where key = p_key;
  if not found then raise exception 'unknown feature %', p_key; end if;
  insert into public.admin_audit_log (actor, action, reason, after)
  values (auth.uid(), case when p_killed then 'flag.kill' else 'flag.unkill' end, trim(p_reason), jsonb_build_object('key', p_key));
end $$;

-- ---------------------------------------------------------------- global configuration
create table public.global_config (
  key         text primary key,
  value       jsonb not null,
  version     integer not null default 1,
  updated_by  uuid,
  updated_at  timestamptz not null default now()
);
insert into public.global_config (key, value) values
  ('safety_staleness_hours', '24'),
  ('schedule_classes', '["schedule-controlled", "schedule-narcotic"]'),
  ('units', '["box", "strip", "tablet", "capsule", "bottle", "sachet", "vial", "ampoule", "tube", "piece"]'),
  ('receipt_footer', '{"en": "Thank you. Keep this receipt for returns.", "ur": "شکریہ۔ واپسی کے لیے یہ رسید سنبھال کر رکھیں۔"}');

-- ---------------------------------------------------------------- two-person execution
alter table public.approval_requests drop constraint approval_requests_action_check;
alter table public.approval_requests add constraint approval_requests_action_check check (action in (
  'tenant.delete', 'tenant.bulk_export', 'plan.price_change', 'subscription.custom_price',
  'subscription.comp_period', 'subscription.suspend', 'subscription.reactivate', 'config.global_change',
  'support.break_glass', 'safety.recall_broadcast'));
alter table public.approval_requests add column executed_at timestamptz, add column result jsonb;

-- ---------------------------------------------------------------- support elevation
create table public.support_elevations (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null references public.tenants (id),
  admin_id           uuid not null,
  reason             text not null check (length(trim(reason)) >= 3),
  minutes            integer not null check (minutes between 5 and 240),
  break_glass        boolean not null default false,
  requested_at       timestamptz not null default now(),
  approved_by_owner  uuid,
  approved_at        timestamptz,
  expires_at         timestamptz,
  revoked_at         timestamptz,
  revoked_by         uuid
);
create index support_elevations_active on public.support_elevations (tenant_id, admin_id) where revoked_at is null;

create or replace function app.has_support_access(p_tenant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select app.is_platform_admin(array['support', 'super_admin']) and exists (
    select 1 from public.support_elevations e
     where e.tenant_id = p_tenant and e.admin_id = auth.uid()
       and e.approved_at is not null and e.revoked_at is null and e.expires_at > now());
$$;
grant execute on function app.has_support_access(uuid) to authenticated;

create or replace function public.request_support_access(p_tenant uuid, p_reason text, p_minutes int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not app.is_platform_admin(array['support', 'super_admin']) then
    raise exception 'only support admins ask for access' using errcode = 'insufficient_privilege';
  end if;
  insert into public.support_elevations (tenant_id, admin_id, reason, minutes)
  values (p_tenant, auth.uid(), trim(p_reason), p_minutes) returning id into v_id;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, after)
  values (auth.uid(), 'support.access_requested', p_tenant, trim(p_reason), jsonb_build_object('id', v_id, 'minutes', p_minutes));
  return v_id;
end $$;

/** The pharmacy owner approves or declines; access starts at approval and ends by itself. */
create or replace function public.owner_decide_support_access(p_elevation uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare e public.support_elevations%rowtype;
begin
  select * into e from public.support_elevations where id = p_elevation for update;
  if not found or not app.has_role(e.tenant_id, array['owner']) then
    raise exception 'only the owner decides support access' using errcode = 'insufficient_privilege';
  end if;
  if e.approved_at is not null or e.revoked_at is not null then raise exception 'already decided'; end if;
  if p_approve then
    update public.support_elevations set approved_by_owner = auth.uid(), approved_at = now(),
           expires_at = now() + make_interval(mins => e.minutes) where id = p_elevation;
  else
    update public.support_elevations set revoked_at = now(), revoked_by = auth.uid() where id = p_elevation;
  end if;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, after)
  values (auth.uid(), case when p_approve then 'support.access_approved' else 'support.access_declined' end,
          e.tenant_id, 'owner decision', jsonb_build_object('id', p_elevation));
end $$;

/** The owner or the admin can end access early. */
create or replace function public.revoke_support_access(p_elevation uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare e public.support_elevations%rowtype;
begin
  select * into e from public.support_elevations where id = p_elevation for update;
  if not found or not (app.has_role(e.tenant_id, array['owner']) or e.admin_id = auth.uid()) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  update public.support_elevations set revoked_at = now(), revoked_by = auth.uid() where id = p_elevation and revoked_at is null;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, after)
  values (auth.uid(), 'support.access_revoked', e.tenant_id, 'access ended', jsonb_build_object('id', p_elevation));
end $$;

-- Elevated support may READ operational records of that one pharmacy (no customers/patient data).
create policy sales_support_read on public.sales for select to authenticated using (app.has_support_access(tenant_id));
create policy lots_support_read on public.lots for select to authenticated using (app.has_support_access(tenant_id));
create policy operations_support_read on public.operations for select to authenticated using (app.has_support_access(tenant_id));
create policy conflicts_support_read on public.operation_conflicts for select to authenticated using (app.has_support_access(tenant_id));
create policy movements_support_read on public.stock_movements for select to authenticated using (app.has_support_access(tenant_id));

-- ---------------------------------------------------------------- tenant export / offboarding
create table public.tenant_exports (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants (id),
  requested_by  uuid,
  status        text not null default 'requested' check (status in ('requested', 'ready', 'failed')),
  file_path     text,
  row_counts    jsonb,
  detail        text,
  created_at    timestamptz not null default now(),
  completed_at  timestamptz
);

/** Owners can always export their own records, whatever the subscription state (records are never locked). */
create or replace function public.owner_request_export(p_tenant uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not app.has_role(p_tenant, array['owner']) then
    raise exception 'only the owner can export the pharmacy' using errcode = 'insufficient_privilege';
  end if;
  insert into public.tenant_exports (tenant_id, requested_by) values (p_tenant, auth.uid()) returning id into v_id;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, after)
  values (auth.uid(), 'tenant.export_requested', p_tenant, 'owner export', jsonb_build_object('id', v_id));
  return v_id;
end $$;

-- ---------------------------------------------------------------- execute an approved request
create or replace function public.execute_request(p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.approval_requests%rowtype;
  v_result jsonb := '{}';
  v_plan public.plans%rowtype;
  v_old jsonb;
  v_id uuid;
  v_n integer;
begin
  select * into r from public.approval_requests where id = p_request for update;
  if not found then raise exception 'request not found'; end if;
  if r.status <> 'approved' then raise exception 'request is %, not approved', r.status; end if;
  if auth.uid() is distinct from r.requested_by and auth.uid() is distinct from r.approved_by then
    raise exception 'only the requester or approver executes' using errcode = 'insufficient_privilege';
  end if;
  if not app.is_platform_admin() then raise exception 'admins only' using errcode = 'insufficient_privilege'; end if;
  if r.decided_at < now() - interval '7 days' then raise exception 'approval expired; ask again'; end if;

  case r.action
    when 'tenant.delete' then
      -- Soft delete: archived, never physically removed (records retained by law).
      update public.tenants set lifecycle = 'archived', lifecycle_reason = r.reason, lifecycle_changed_at = now()
       where id = r.tenant_id and lifecycle = 'offboarding';
      if not found then raise exception 'only an offboarding pharmacy can be archived'; end if;
      update public.subscriptions set manual_state = 'archived', state = 'archived', updated_at = now() where tenant_id = r.tenant_id;
      update public.devices set revoked_at = now() where tenant_id = r.tenant_id and revoked_at is null;
    when 'tenant.bulk_export' then
      insert into public.tenant_exports (tenant_id, requested_by) values (r.tenant_id, r.requested_by) returning id into v_id;
      v_result := jsonb_build_object('exportId', v_id);
    when 'plan.price_change' then
      select * into v_plan from public.plans where id = r.payload->>'planId' order by version desc limit 1 for update;
      if not found then raise exception 'plan not found'; end if;
      insert into public.plans (id, version, name, price_paisa, cycle, trial_days, grace_days, restricted_to_cancel_days,
                                expiring_window_days, limits, entitlements, active)
      values (v_plan.id, v_plan.version + 1, v_plan.name, (r.payload->>'pricePaisa')::bigint, v_plan.cycle, v_plan.trial_days,
              v_plan.grace_days, v_plan.restricted_to_cancel_days, v_plan.expiring_window_days, v_plan.limits, v_plan.entitlements, true);
      update public.plans set active = false where id = v_plan.id and version = v_plan.version;
      v_result := jsonb_build_object('planId', v_plan.id, 'version', v_plan.version + 1);
    when 'subscription.custom_price' then
      update public.subscriptions set custom_price_paisa = (r.payload->>'pricePaisa')::bigint, updated_at = now() where tenant_id = r.tenant_id;
    when 'subscription.comp_period' then
      update public.subscriptions set period_end = period_end + (r.payload->>'days')::int, updated_at = now()
       where tenant_id = r.tenant_id and manual_state is null;
      if not found then raise exception 'no running subscription to extend'; end if;
    when 'subscription.suspend' then
      update public.subscriptions set manual_state = 'suspended', state = 'suspended', updated_at = now() where tenant_id = r.tenant_id;
    when 'subscription.reactivate' then
      update public.subscriptions set manual_state = null,
             state = app.subscription_state(period_end, is_trial, null, app.pakistan_today()), updated_at = now()
       where tenant_id = r.tenant_id and manual_state = 'suspended';
      if not found then raise exception 'subscription is not suspended'; end if;
    when 'config.global_change' then
      select value into v_old from public.global_config where key = r.payload->>'key';
      insert into public.global_config as g (key, value, updated_by) values (r.payload->>'key', r.payload->'value', r.requested_by)
        on conflict (key) do update set value = excluded.value, version = g.version + 1, updated_by = excluded.updated_by, updated_at = now();
      v_result := jsonb_build_object('before', v_old);
    when 'support.break_glass' then
      -- Emergency access without owner approval: still time-limited, bannered and visible to the owner.
      insert into public.support_elevations (tenant_id, admin_id, reason, minutes, break_glass, approved_at, expires_at)
      values (r.tenant_id, r.requested_by, r.reason, least(coalesce((r.payload->>'minutes')::int, 60), 240), true, now(),
              now() + make_interval(mins => least(coalesce((r.payload->>'minutes')::int, 60), 240)))
      returning id into v_id;
      v_result := jsonb_build_object('elevationId', v_id);
    when 'safety.recall_broadcast' then
      -- Platform-wide recall: every pharmacy's matching batch is marked recalled; tills receive it on next sync.
      with target as (
        select l.id, l.tenant_id, l.status from public.lots l
         where l.pack_id = (r.payload->>'packId')::uuid
           and (r.payload->>'batch' is null or l.batch = r.payload->>'batch') and l.status <> 'recalled'
         for update
      ), hit as (
        update public.lots l set status = 'recalled' from target where l.id = target.id
        returning l.id, l.tenant_id, target.status as from_status
      ), logged as (
        insert into public.lot_status_log (tenant_id, lot_id, from_status, to_status, reason, changed_by)
        select tenant_id, id, from_status, 'recalled', 'regulator recall: ' || r.reason, r.requested_by from hit
        returning 1
      ) select count(*) into v_n from logged;
      v_result := jsonb_build_object('lotsRecalled', v_n);
  end case;

  update public.approval_requests set status = 'executed', executed_at = now(), result = v_result where id = p_request;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, before, after)
  values (auth.uid(), 'executed.' || r.action, r.tenant_id, r.reason, r.payload, v_result);
  return v_result;
end $$;

/** Approvers may also refuse. */
create or replace function public.reject_request(p_request uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.approval_requests%rowtype;
begin
  if not app.is_platform_admin(array['super_admin']) then
    raise exception 'only super admins decide' using errcode = 'insufficient_privilege';
  end if;
  select * into r from public.approval_requests where id = p_request for update;
  if r.status <> 'pending' then raise exception 'request is already %', r.status; end if;
  update public.approval_requests set status = 'rejected', approved_by = null, decided_at = now(),
         result = jsonb_build_object('rejectedBy', auth.uid(), 'why', p_reason) where id = p_request;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, after)
  values (auth.uid(), 'rejected.' || r.action, r.tenant_id, coalesce(nullif(trim(p_reason), ''), 'rejected'), r.payload);
end $$;

-- ---------------------------------------------------------------- platform health
create or replace function public.admin_platform_health()
returns table (tenant_id uuid, tenant_name text, lifecycle text, subscription_state text, devices integer,
               silent_devices integer, pending_bills integer, oldest_pending_at timestamptz, open_conflicts integer,
               last_seen_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_platform_admin(array['super_admin', 'support', 'auditor']) then
    raise exception 'admins only' using errcode = 'insufficient_privilege';
  end if;
  return query
  select t.id, t.name, t.lifecycle, s.state,
         count(d.id)::int,
         count(d.id) filter (where d.last_seen_at is null or d.last_seen_at < now() - interval '2 hours')::int,
         coalesce(sum(d.pending_count), 0)::int,
         min(d.oldest_pending_at),
         (select count(*)::int from public.operation_conflicts c where c.tenant_id = t.id and c.status = 'open'),
         max(d.last_seen_at)
    from public.tenants t
    left join public.subscriptions s on s.tenant_id = t.id
    left join public.devices d on d.tenant_id = t.id and d.revoked_at is null
   group by t.id, t.name, t.lifecycle, s.state
   order by min(d.oldest_pending_at) nulls last, t.name;
end $$;

-- ---------------------------------------------------------------- RLS and grants
-- Super admins see the pharmacy directory (name, lifecycle, licence) — not sales or stock.
create policy tenants_super_read on public.tenants for select to authenticated using (app.is_platform_admin(array['super_admin']));
create policy subs_super_read on public.subscriptions for select to authenticated using (app.is_platform_admin(array['super_admin']));
alter table public.feature_flags          enable row level security;
alter table public.feature_flag_overrides enable row level security;
alter table public.global_config          enable row level security;
alter table public.support_elevations     enable row level security;
alter table public.tenant_exports         enable row level security;

create policy flags_read on public.feature_flags for select to authenticated using (true);
create policy flags_write on public.feature_flags for all to authenticated
  using (app.is_platform_admin(array['super_admin'])) with check (app.is_platform_admin(array['super_admin']));
create policy flag_overrides_read on public.feature_flag_overrides for select to authenticated using (app.is_platform_admin());
create policy flag_overrides_write on public.feature_flag_overrides for all to authenticated
  using (app.is_platform_admin(array['super_admin'])) with check (app.is_platform_admin(array['super_admin']));
create policy global_config_read on public.global_config for select to authenticated using (true);
create policy elevations_read on public.support_elevations for select to authenticated
  using (admin_id = auth.uid() or app.has_role(tenant_id, array['owner']) or app.is_platform_admin(array['super_admin', 'auditor']));
create policy exports_read on public.tenant_exports for select to authenticated
  using (app.has_role(tenant_id, array['owner']) or app.is_platform_admin(array['super_admin', 'auditor']));

grant select, insert, update, delete on public.feature_flags, public.feature_flag_overrides to authenticated;
grant select on public.global_config, public.support_elevations, public.tenant_exports to authenticated;
grant execute on function
  public.admin_set_tenant_lifecycle(uuid, text, text), public.admin_verify_licence(uuid, text, date, text),
  public.admin_kill_feature(text, boolean, text), public.request_support_access(uuid, text, int),
  public.owner_decide_support_access(uuid, boolean), public.revoke_support_access(uuid),
  public.owner_request_export(uuid), public.execute_request(uuid), public.reject_request(uuid, text),
  public.admin_platform_health()
  to authenticated;
