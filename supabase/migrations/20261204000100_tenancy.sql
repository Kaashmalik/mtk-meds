-- MTK Meds · Tenancy, roles and platform admins (Master §4, §6; D-19)
-- Every tenant table carries tenant_id and is protected by RLS.
-- Platform admins are separate identities; they do NOT get blanket access to
-- tenant sales, stock or patient data (no silent access, D-19).

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated, service_role;

-- ---------------------------------------------------------------- platform admins
create table public.platform_admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  role        text not null check (role in (
                'super_admin', 'verification', 'support', 'billing',
                'catalogue_steward', 'safety_officer', 'auditor')),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- tenants
create table public.tenants (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (length(trim(name)) > 0),
  lifecycle           text not null default 'onboarding' check (lifecycle in (
                        'onboarding', 'pilot', 'live', 'offboarding', 'archived')),
  licence_number      text,
  licence_valid_until date,
  created_at          timestamptz not null default now()
);

create table public.branches (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete restrict,
  name        text not null,
  city        text,
  created_at  timestamptz not null default now(),
  unique (tenant_id, id)
);

create table public.memberships (
  user_id     uuid not null references auth.users (id) on delete cascade,
  tenant_id   uuid not null references public.tenants (id) on delete restrict,
  role        text not null check (role in ('owner', 'pharmacist', 'cashier', 'buyer', 'accountant')),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  primary key (user_id, tenant_id)
);

create table public.devices (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete restrict,
  branch_id   uuid not null,
  name        text not null,
  app_version text,
  enrolled_at timestamptz not null default now(),
  revoked_at  timestamptz,
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id)
);

-- ---------------------------------------------------------------- helpers
create or replace function app.is_member(p_tenant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = auth.uid() and m.tenant_id = p_tenant and m.active);
$$;

create or replace function app.has_role(p_tenant uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = auth.uid() and m.tenant_id = p_tenant and m.active and m.role = any (p_roles));
$$;

create or replace function app.is_platform_admin(p_roles text[] default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.platform_admins a
    where a.user_id = auth.uid() and a.active
      and (p_roles is null or a.role = any (p_roles) or a.role = 'super_admin'));
$$;

grant execute on function app.is_member(uuid), app.has_role(uuid, text[]), app.is_platform_admin(text[])
  to authenticated, service_role;

-- ---------------------------------------------------------------- RLS
alter table public.platform_admins enable row level security;
alter table public.tenants         enable row level security;
alter table public.branches        enable row level security;
alter table public.memberships     enable row level security;
alter table public.devices         enable row level security;

create policy admins_read_self on public.platform_admins for select to authenticated
  using (user_id = auth.uid() or app.is_platform_admin(array['super_admin']));

create policy tenants_member_read on public.tenants for select to authenticated
  using (app.is_member(id) or app.is_platform_admin(array['verification', 'support', 'billing', 'safety_officer', 'auditor']));
create policy tenants_owner_update on public.tenants for update to authenticated
  using (app.has_role(id, array['owner'])) with check (app.has_role(id, array['owner']));

create policy branches_member_read on public.branches for select to authenticated
  using (app.is_member(tenant_id) or app.is_platform_admin(array['support', 'safety_officer', 'auditor']));
create policy branches_owner_write on public.branches for all to authenticated
  using (app.has_role(tenant_id, array['owner'])) with check (app.has_role(tenant_id, array['owner']));

create policy memberships_read on public.memberships for select to authenticated
  using (user_id = auth.uid() or app.has_role(tenant_id, array['owner']) or app.is_platform_admin(array['support', 'auditor']));
create policy memberships_owner_write on public.memberships for all to authenticated
  using (app.has_role(tenant_id, array['owner'])) with check (app.has_role(tenant_id, array['owner']));

create policy devices_member_read on public.devices for select to authenticated
  using (app.is_member(tenant_id) or app.is_platform_admin(array['support', 'auditor']));
create policy devices_owner_write on public.devices for all to authenticated
  using (app.has_role(tenant_id, array['owner'])) with check (app.has_role(tenant_id, array['owner']));

grant select, insert, update, delete on public.tenants, public.branches, public.memberships, public.devices to authenticated;
grant select on public.platform_admins to authenticated;
