-- MTK Meds · Post sale stock movements and stock exceptions (Master §3; D-06)
-- A physically completed sale is ALWAYS recorded. If stock is insufficient the
-- sale still posts once and a stock exception is queued for reconciliation.

create table public.stock_exceptions (
  id          bigint generated always as identity primary key,
  tenant_id   uuid not null references public.tenants (id),
  branch_id   uuid not null,
  op_id       uuid not null,
  pack_id     uuid,
  lot_id      uuid,
  kind        text not null check (kind in ('negative_balance', 'unallocated_quantity', 'unknown_lot')),
  quantity    bigint not null,
  status      text not null default 'open' check (status in ('open', 'resolved')),
  created_at  timestamptz not null default now()
);
alter table public.stock_exceptions enable row level security;
create policy exceptions_read on public.stock_exceptions for select to authenticated using (app.is_member(tenant_id));
create policy exceptions_resolve on public.stock_exceptions for update to authenticated
  using (app.has_role(tenant_id, array['owner', 'pharmacist'])) with check (app.has_role(tenant_id, array['owner', 'pharmacist']));
grant select, update on public.stock_exceptions to authenticated;

/**
 * Replaces the Phase-1 version: now SECURITY DEFINER so a cashier's sale can post
 * stock movements, with EXPLICIT tenant/role/device checks (Master §4: privileged
 * paths still need explicit tenant checks).
 */
create or replace function public.ingest_operation(
  p_op_id uuid, p_tenant uuid, p_branch uuid, p_device uuid, p_seq bigint,
  p_type text, p_payload jsonb, p_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_prior public.operations%rowtype;
  a jsonb;
  v_lot public.lots%rowtype;
  v_balance bigint;
begin
  if not app.has_role(p_tenant, array['owner', 'pharmacist', 'cashier', 'buyer']) then
    raise exception 'not a member of this pharmacy' using errcode = 'insufficient_privilege';
  end if;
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

      for a in select * from jsonb_array_elements(coalesce(p_payload -> 'allocations', '[]'::jsonb)) loop
        select * into v_lot from public.lots
         where id = (a ->> 'lotId')::uuid and tenant_id = p_tenant and branch_id = p_branch;
        if not found then
          insert into public.stock_exceptions (tenant_id, branch_id, op_id, pack_id, kind, quantity)
          values (p_tenant, p_branch, p_op_id, (a ->> 'packId')::uuid, 'unknown_lot', (a ->> 'quantity')::bigint);
          continue;
        end if;
        insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason, op_id, created_by)
        values (p_tenant, v_lot.id, -((a ->> 'quantity')::bigint), 'sale', p_op_id, auth.uid());
        select coalesce(sum(qty_delta), 0) into v_balance from public.stock_movements where lot_id = v_lot.id;
        if v_balance < 0 then
          insert into public.stock_exceptions (tenant_id, branch_id, op_id, pack_id, lot_id, kind, quantity)
          values (p_tenant, p_branch, p_op_id, v_lot.pack_id, v_lot.id, 'negative_balance', -v_balance);
        end if;
      end loop;

      for a in select * from jsonb_array_elements(coalesce(p_payload -> 'unallocated', '[]'::jsonb)) loop
        insert into public.stock_exceptions (tenant_id, branch_id, op_id, pack_id, kind, quantity)
        values (p_tenant, p_branch, p_op_id, (a ->> 'packId')::uuid, 'unallocated_quantity', (a ->> 'quantity')::bigint);
      end loop;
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

revoke execute on function public.ingest_operation(uuid, uuid, uuid, uuid, bigint, text, jsonb, text) from public;
grant execute on function public.ingest_operation(uuid, uuid, uuid, uuid, bigint, text, jsonb, text) to authenticated;
