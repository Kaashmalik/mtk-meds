-- MTK Meds · Look-alike (LASA) list editor for catalogue stewards (roadmap: global configuration screens).
-- Adding a name, or correcting its Tall Man form, strengthens the check: a steward does it directly.
-- Moving a name to another group, or removing it, can weaken it: removal is a two-person request
-- (`safety.lasa_remove`), and a group change means remove (with approval) and add again.
-- Every change is written to the append-only admin audit log. Tills pick the list up on their next sync.

alter table public.lasa_entries add constraint lasa_group_not_blank check (length(trim(grp)) between 1 and 60);

create or replace function public.lasa_save(p_name text, p_display text, p_group text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_name text := lower(trim(p_name));
  v_display text := trim(p_display);
  v_group text := lower(trim(p_group));
  v_old public.lasa_entries%rowtype;
begin
  if not app.is_platform_admin(array['catalogue_steward']) then
    raise exception 'catalogue stewards only' using errcode = 'insufficient_privilege';
  end if;
  if length(coalesce(trim(p_reason), '')) < 3 then raise exception 'give a reason (at least 3 characters)'; end if;
  if v_name = '' or length(v_name) > 80 then raise exception 'enter a medicine name (up to 80 characters)'; end if;
  if lower(v_display) <> v_name then
    raise exception 'Tall Man form "%" must spell "%" (only capital letters may differ)', v_display, v_name;
  end if;
  if v_group = '' then raise exception 'enter a group name'; end if;
  select * into v_old from public.lasa_entries where name = v_name for update;
  if found and v_old.grp <> v_group then
    raise exception '% is already in group "%": moving it can weaken the check, so remove it (two-person request) and add it again',
      v_name, v_old.grp;
  end if;
  insert into public.lasa_entries (name, display, grp) values (v_name, v_display, v_group)
    on conflict (name) do update set display = excluded.display;
  insert into public.admin_audit_log (actor, action, reason, before, after)
  values (auth.uid(), case when v_old.name is null then 'catalogue.lasa_added' else 'catalogue.lasa_updated' end, trim(p_reason),
          case when v_old.name is null then null else jsonb_build_object('name', v_old.name, 'display', v_old.display, 'group', v_old.grp) end,
          jsonb_build_object('name', v_name, 'display', v_display, 'group', v_group));
end $$;

revoke execute on function public.lasa_save(text, text, text, text) from public, anon;
grant execute on function public.lasa_save(text, text, text, text) to authenticated;

-- Direct writes go through lasa_save (audited) or the two-person removal; stewards keep read access.
drop policy lasa_steward on public.lasa_entries;
revoke insert, update, delete on public.lasa_entries from authenticated;

alter table public.approval_requests drop constraint approval_requests_action_check;
alter table public.approval_requests add constraint approval_requests_action_check check (action in (
  'tenant.delete', 'tenant.bulk_export', 'plan.price_change', 'subscription.custom_price',
  'subscription.comp_period', 'subscription.suspend', 'subscription.reactivate', 'config.global_change',
  'support.break_glass', 'safety.recall_broadcast', 'safety.lasa_remove'));

-- Same function as in 20261204001000_control_plane.sql, plus the `safety.lasa_remove` case.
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
    when 'safety.lasa_remove' then
      -- Taking a name off the look-alike list weakens a safety check, so it is a two-person change.
      delete from public.lasa_entries where name = lower(trim(r.payload->>'name'))
        returning jsonb_build_object('name', name, 'display', display, 'group', grp) into v_old;
      if v_old is null then raise exception '% is not on the look-alike list', r.payload->>'name'; end if;
      v_result := jsonb_build_object('removed', v_old);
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

revoke execute on function public.execute_request(uuid) from public, anon;
grant execute on function public.execute_request(uuid) to authenticated;
