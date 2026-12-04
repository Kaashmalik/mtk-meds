-- MTK Meds · Offline operation ingestion and sales (Master §3; D-06, D-22)
-- Exactly-once: the primary key on op_id makes concurrent retries safe.
-- Same op_id + same hash  => 'duplicate' (prior result returned)
-- Same op_id + other hash => 'integrity_conflict' (kept for review, never posted)
-- A device sequence number may only be used once per device.

create table public.operations (
  op_id         uuid primary key,
  tenant_id     uuid not null references public.tenants (id),
  branch_id     uuid not null,
  device_id     uuid not null references public.devices (id),
  device_seq    bigint not null check (device_seq > 0),
  type          text not null,
  payload       jsonb not null,
  payload_hash  text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  status        text not null default 'accepted' check (status in ('accepted', 'rejected')),
  result        jsonb,
  received_at   timestamptz not null default now(),
  unique (device_id, device_seq)
);

create table public.operation_conflicts (
  id            bigint generated always as identity primary key,
  op_id         uuid not null,
  tenant_id     uuid not null,
  device_id     uuid not null,
  payload       jsonb not null,
  payload_hash  text not null,
  reason        text not null,
  received_at   timestamptz not null default now()
);

create table public.sales (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenants (id),
  branch_id       uuid not null,
  device_id       uuid not null,
  op_id           uuid not null unique references public.operations (op_id),
  total_paisa     bigint not null check (total_paisa >= 0),
  qr_unverified_paisa bigint not null default 0 check (qr_unverified_paisa >= 0),
  lines           jsonb not null,    -- priced lines incl. snapshots (D-25)
  tenders         jsonb not null,
  sold_at         timestamptz not null,
  created_at      timestamptz not null default now()
);

create trigger sales_append_only before update or delete on public.sales
  for each row execute function app.forbid_mutation();
create trigger operations_append_only before delete on public.operations
  for each row execute function app.forbid_mutation();

/**
 * Ingest one operation. Called by the sync API with the CALLER's identity
 * (security invoker), so RLS still decides whether the user may write here.
 * The server recomputes and checks the hash in the API layer (domain/outbox.ts)
 * before calling this function.
 */
create or replace function public.ingest_operation(
  p_op_id uuid, p_tenant uuid, p_branch uuid, p_device uuid, p_seq bigint,
  p_type text, p_payload jsonb, p_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_prior public.operations%rowtype;
begin
  -- The device must be enrolled in this tenant and not revoked.
  -- (No subscription check here: bills already made must always sync, D-20.)
  if not exists (select 1 from public.devices d
                 where d.id = p_device and d.tenant_id = p_tenant and d.branch_id = p_branch and d.revoked_at is null) then
    raise exception 'device is not enrolled for this tenant and branch' using errcode = 'insufficient_privilege';
  end if;

  insert into public.operations (op_id, tenant_id, branch_id, device_id, device_seq, type, payload, payload_hash)
  values (p_op_id, p_tenant, p_branch, p_device, p_seq, p_type, p_payload, p_hash)
  on conflict do nothing;

  if found then
    if p_type = 'sale.completed' then
      insert into public.sales (tenant_id, branch_id, device_id, op_id, total_paisa, qr_unverified_paisa, lines, tenders, sold_at)
      values (p_tenant, p_branch, p_device, p_op_id,
              (p_payload ->> 'total')::bigint,
              coalesce((p_payload ->> 'unverifiedQr')::bigint, 0),
              p_payload -> 'lines', p_payload -> 'tenders',
              (p_payload ->> 'soldAt')::timestamptz);
    end if;
    update public.operations set result = jsonb_build_object('status', 'applied') where op_id = p_op_id;
    return jsonb_build_object('status', 'applied', 'op_id', p_op_id);
  end if;

  select * into v_prior from public.operations where op_id = p_op_id;
  if found and v_prior.payload_hash = p_hash and v_prior.device_id = p_device and v_prior.device_seq = p_seq then
    return jsonb_build_object('status', 'duplicate', 'op_id', p_op_id);
  end if;

  insert into public.operation_conflicts (op_id, tenant_id, device_id, payload, payload_hash, reason)
  values (p_op_id, p_tenant, p_device, p_payload, p_hash,
          case when found then 'same operation id with a different payload'
               else 'device sequence number already used by another operation' end);
  return jsonb_build_object('status', 'integrity_conflict', 'op_id', p_op_id);
end $$;

alter table public.operations          enable row level security;
alter table public.operation_conflicts enable row level security;
alter table public.sales               enable row level security;

create policy operations_member on public.operations for select to authenticated using (app.is_member(tenant_id));
create policy operations_insert on public.operations for insert to authenticated
  with check (app.has_role(tenant_id, array['owner', 'pharmacist', 'cashier', 'buyer']));
create policy operations_result on public.operations for update to authenticated
  using (app.is_member(tenant_id)) with check (app.is_member(tenant_id));

create policy conflicts_member on public.operation_conflicts for select to authenticated
  using (app.has_role(tenant_id, array['owner', 'pharmacist']));
create policy conflicts_insert on public.operation_conflicts for insert to authenticated
  with check (app.is_member(tenant_id));

create policy sales_member on public.sales for select to authenticated using (app.is_member(tenant_id));
create policy sales_insert on public.sales for insert to authenticated
  with check (app.has_role(tenant_id, array['owner', 'pharmacist', 'cashier']));

grant select, insert, update on public.operations to authenticated;
grant select, insert on public.operation_conflicts, public.sales to authenticated;
grant execute on function public.ingest_operation(uuid, uuid, uuid, uuid, bigint, text, jsonb, text) to authenticated;
