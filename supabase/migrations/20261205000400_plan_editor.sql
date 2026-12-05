-- MTK Meds · Plan catalogue editor (roadmap: "other fields not yet editable").
-- `plan.update` (two-person) changes any of name, price, cycle, trial, grace, expiring window,
-- restricted-to-cancel, limits and entitlements. Like `plan.price_change` it never edits a plan in
-- place: it creates the next version and retires the old one; subscribers stay on their version
-- until they change plan. The same checks run in the app (packages/domain/src/plans.ts).

alter table public.approval_requests drop constraint approval_requests_action_check;
alter table public.approval_requests add constraint approval_requests_action_check check (action in (
  'tenant.delete', 'tenant.bulk_export', 'plan.price_change', 'plan.update', 'subscription.custom_price',
  'subscription.comp_period', 'subscription.suspend', 'subscription.reactivate', 'config.global_change',
  'support.break_glass', 'safety.recall_broadcast', 'safety.lasa_remove'));

create or replace function app.apply_plan_update(p_plan text, c jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v public.plans%rowtype;
  k text;
  val jsonb;
  allowed constant text[] := array['name', 'pricePaisa', 'cycle', 'trialDays', 'graceDays', 'expiringWindowDays',
                                   'restrictedToCancelDays', 'limits', 'entitlements'];
  v_limits jsonb;
  v_ent jsonb;
begin
  if c is null or jsonb_typeof(c) <> 'object' or c = '{}'::jsonb then raise exception 'nothing to change'; end if;
  for k in select jsonb_object_keys(c) loop
    if not k = any (allowed) then raise exception 'unknown plan field: %', k; end if;
  end loop;
  select * into v from public.plans where id = p_plan order by version desc limit 1 for update;
  if not found then raise exception 'plan % not found', p_plan; end if;

  v_limits := v.limits;
  if c ? 'limits' then
    if jsonb_typeof(c->'limits') <> 'object' then raise exception 'limits must be an object'; end if;
    for k, val in select * from jsonb_each(c->'limits') loop
      if not k = any (array['branches', 'registers', 'users']) then raise exception 'unknown limit: %', k; end if;
      if jsonb_typeof(val) <> 'number' or (val::text)::numeric <> floor((val::text)::numeric)
         or (val::text)::numeric not between 1 and 1000 then
        raise exception 'limit % must be a whole number from 1 to 1000', k;
      end if;
    end loop;
    v_limits := v_limits || (c->'limits');
  end if;
  v_ent := v.entitlements;
  if c ? 'entitlements' then
    if jsonb_typeof(c->'entitlements') <> 'object' then raise exception 'entitlements must be an object'; end if;
    for k, val in select * from jsonb_each(c->'entitlements') loop
      if not k = any (array['owner_mobile', 'transfers']) then raise exception 'unknown entitlement: %', k; end if;
      if jsonb_typeof(val) <> 'boolean' then raise exception 'entitlement % must be true or false', k; end if;
    end loop;
    v_ent := v_ent || (c->'entitlements');
  end if;
  if c ? 'trialDays' and (c->>'trialDays')::int not between 0 and 90 then raise exception 'trial days: 0 to 90'; end if;
  if c ? 'expiringWindowDays' and (c->>'expiringWindowDays')::int not between 0 and 60 then raise exception 'expiring window: 0 to 60 days'; end if;
  if c ? 'restrictedToCancelDays' and (c->>'restrictedToCancelDays')::int not between 1 and 365 then
    raise exception 'restricted-to-cancel: 1 to 365 days';
  end if;
  if c ? 'name' and length(trim(c->>'name')) not between 2 and 60 then raise exception 'name: 2 to 60 characters'; end if;

  insert into public.plans (id, version, name, price_paisa, cycle, trial_days, grace_days, restricted_to_cancel_days,
                            expiring_window_days, limits, entitlements, active)
  values (v.id, v.version + 1,
          coalesce(trim(c->>'name'), v.name),
          coalesce((c->>'pricePaisa')::bigint, v.price_paisa),
          coalesce(c->>'cycle', v.cycle),            -- the table checks the cycle, price and grace ranges
          coalesce((c->>'trialDays')::int, v.trial_days),
          coalesce((c->>'graceDays')::int, v.grace_days),
          coalesce((c->>'restrictedToCancelDays')::int, v.restricted_to_cancel_days),
          coalesce((c->>'expiringWindowDays')::int, v.expiring_window_days),
          v_limits, v_ent, true);
  update public.plans set active = false where id = v.id and version = v.version;
  return jsonb_build_object('planId', v.id, 'version', v.version + 1,
    'before', jsonb_build_object('name', v.name, 'pricePaisa', v.price_paisa, 'cycle', v.cycle, 'trialDays', v.trial_days,
      'graceDays', v.grace_days, 'expiringWindowDays', v.expiring_window_days, 'restrictedToCancelDays', v.restricted_to_cancel_days,
      'limits', v.limits, 'entitlements', v.entitlements));
end $$;
revoke execute on function app.apply_plan_update(text, jsonb) from public, anon, authenticated;

-- Same function as in 20261205000100_lasa_editor.sql, plus the `plan.update` case.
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
    when 'plan.update' then
      v_result := app.apply_plan_update(r.payload->>'planId', r.payload->'changes');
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
