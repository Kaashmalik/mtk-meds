-- MTK Meds · Onboarding (production): a pharmacy could only be created by the demo seed.
-- Adds: admin creates a pharmacy with its owner, first branch, trial subscription and
-- first till (staff sign in on an enrolled till, and only an owner can enrol one, so the
-- first till must come with the pharmacy); owner adds, changes and deactivates staff.

-- Local/test shim only: Supabase's auth.users already has email. Skipped on Supabase.
do $$ begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'auth' and table_name = 'users' and column_name = 'email') then
    alter table auth.users add column email text;
  end if;
end $$;

-- ---------------------------------------------------------------- create a pharmacy
create or replace function public.admin_create_tenant(
  p_name text, p_branch text, p_city text, p_plan text, p_owner uuid, p_till text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_plan   public.plans%rowtype;
  v_tenant uuid;
  v_branch uuid;
  v_device uuid;
begin
  if not app.is_platform_admin(array['verification']) then
    raise exception 'only verification admins create pharmacies' using errcode = 'insufficient_privilege';
  end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'enter the pharmacy name'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'give a reason'; end if;
  if p_owner is null or not exists (select 1 from auth.users where id = p_owner) then
    raise exception 'owner account not found';
  end if;
  -- D-19: platform identities stay separate from pharmacy identities.
  if exists (select 1 from public.platform_admins where user_id = p_owner) then
    raise exception 'an MTK admin account cannot own a pharmacy; use a separate account';
  end if;
  select * into v_plan from public.plans where id = p_plan and active order by version desc limit 1;
  if not found then raise exception 'choose an active plan'; end if;

  insert into public.tenants (name) values (trim(p_name)) returning id into v_tenant;
  -- Subscription before anything else: the plan-limit triggers on branches, memberships and devices read it.
  insert into public.subscriptions (tenant_id, plan_id, plan_version, period_end, is_trial, state)
  values (v_tenant, v_plan.id, v_plan.version, app.pakistan_today() + v_plan.trial_days, true, 'trial');
  insert into public.branches (tenant_id, name, city)
  values (v_tenant, coalesce(nullif(trim(p_branch), ''), 'Main branch'), nullif(trim(p_city), ''))
  returning id into v_branch;
  insert into public.memberships (user_id, tenant_id, role) values (p_owner, v_tenant, 'owner');
  insert into public.devices (tenant_id, branch_id, name)
  values (v_tenant, v_branch, coalesce(nullif(trim(p_till), ''), 'Counter till 1'))
  returning id into v_device;

  insert into public.admin_audit_log (actor, action, tenant_id, reason, after)
  values (auth.uid(), 'tenant.created', v_tenant, trim(p_reason),
          jsonb_build_object('name', trim(p_name), 'plan', v_plan.id, 'planVersion', v_plan.version,
                             'owner', p_owner, 'branch', v_branch, 'device', v_device));
  return jsonb_build_object('tenantId', v_tenant, 'branchId', v_branch, 'deviceId', v_device);
end $$;

revoke all on function public.admin_create_tenant(text, text, text, text, uuid, text, text) from public;
grant execute on function public.admin_create_tenant(text, text, text, text, uuid, text, text) to authenticated;

-- ---------------------------------------------------------------- staff (owner only)
create or replace function public.owner_list_staff(p_tenant uuid)
returns table (user_id uuid, email text, role text, active boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.has_role(p_tenant, array['owner']) then
    raise exception 'only the owner manages staff' using errcode = 'insufficient_privilege';
  end if;
  return query
    select m.user_id, u.email::text, m.role, m.active, m.created_at
      from public.memberships m join auth.users u on u.id = m.user_id
     where m.tenant_id = p_tenant
     order by m.active desc, (m.role = 'owner') desc, m.role, u.email;
end $$;

/**
 * Add a staff member, change their role, or (de)activate them. Deactivating keeps every
 * record they made. The owner cannot demote or deactivate themselves, so a pharmacy
 * always keeps at least one active owner. Plan staff limits apply (billing triggers).
 */
create or replace function public.owner_set_staff(p_tenant uuid, p_user uuid, p_role text, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role(p_tenant, array['owner']) then
    raise exception 'only the owner manages staff' using errcode = 'insufficient_privilege';
  end if;
  if p_role is null or p_role not in ('owner', 'pharmacist', 'cashier', 'buyer', 'accountant') then
    raise exception 'choose a role';
  end if;
  if p_user is null or not exists (select 1 from auth.users where id = p_user) then
    raise exception 'account not found';
  end if;
  if exists (select 1 from public.platform_admins where user_id = p_user) then
    raise exception 'an MTK admin account cannot be pharmacy staff; use a separate account';
  end if;
  if p_user = auth.uid() and (p_role <> 'owner' or not coalesce(p_active, true)) then
    raise exception 'you cannot demote or deactivate yourself';
  end if;
  insert into public.memberships (user_id, tenant_id, role, active)
  values (p_user, p_tenant, p_role, coalesce(p_active, true))
  on conflict (user_id, tenant_id) do update set role = excluded.role, active = excluded.active;
end $$;

revoke all on function public.owner_list_staff(uuid) from public;
revoke all on function public.owner_set_staff(uuid, uuid, text, boolean) from public;
grant execute on function public.owner_list_staff(uuid), public.owner_set_staff(uuid, uuid, text, boolean) to authenticated;
