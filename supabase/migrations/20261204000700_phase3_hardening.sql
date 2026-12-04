-- MTK Meds · Phase 3 hardening: device health, review queue for refused
-- operations, purchase orders, supplier returns/credits/payments, gross profit.

-- ---------------------------------------------------------------- device health
alter table public.devices
  add column last_seen_at      timestamptz,
  add column pending_count     integer not null default 0 check (pending_count >= 0),
  add column oldest_pending_at timestamptz,
  add column rejected_count    integer not null default 0 check (rejected_count >= 0),
  add column storage_free_mb   integer;

/** Till check-in. Any member of the device's pharmacy may report for that device. */
create or replace function public.device_heartbeat(
  p_device uuid, p_version text, p_pending int, p_oldest timestamptz, p_rejected int, p_free_mb int)
returns void language plpgsql security definer set search_path = '' as $$
declare v_tenant uuid;
begin
  select tenant_id into v_tenant from public.devices where id = p_device and revoked_at is null;
  if v_tenant is null or not app.is_member(v_tenant) then
    raise exception 'not permitted' using errcode = 'insufficient_privilege';
  end if;
  update public.devices set last_seen_at = now(), app_version = left(p_version, 40), pending_count = greatest(p_pending, 0),
         oldest_pending_at = p_oldest, rejected_count = greatest(p_rejected, 0), storage_free_mb = p_free_mb
   where id = p_device;
end $$;

-- ---------------------------------------------------------------- review queue
alter table public.operation_conflicts
  add column status      text not null default 'open' check (status in ('open', 'resolved')),
  add column resolution  text,
  add column resolved_by uuid,
  add column resolved_at timestamptz;

create or replace function public.resolve_conflict(p_id bigint, p_resolution text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.operation_conflicts%rowtype;
begin
  select * into c from public.operation_conflicts where id = p_id for update;
  if not found or not app.has_role(c.tenant_id, array['owner', 'pharmacist']) then
    raise exception 'not permitted' using errcode = 'insufficient_privilege';
  end if;
  if length(trim(coalesce(p_resolution, ''))) < 5 then raise exception 'explain the resolution'; end if;
  -- Never deleted: the original payload stays for audit.
  update public.operation_conflicts set status = 'resolved', resolution = trim(p_resolution), resolved_by = auth.uid(), resolved_at = now()
   where id = p_id;
end $$;

-- ---------------------------------------------------------------- purchasing
create table public.purchase_orders (
  id          uuid primary key,
  tenant_id   uuid not null references public.tenants (id),
  branch_id   uuid not null,
  supplier_id uuid not null,
  op_id       uuid not null unique references public.operations (op_id),
  lines       jsonb not null,
  status      text not null default 'open' check (status in ('open', 'received', 'closed')),
  created_at  timestamptz not null default now(),
  foreign key (tenant_id, supplier_id) references public.suppliers (tenant_id, id)
);
alter table public.goods_receipts add column po_id uuid references public.purchase_orders (id);

alter table public.purchase_orders enable row level security;
create policy purchase_orders_read on public.purchase_orders for select to authenticated using (app.is_member(tenant_id));
grant select on public.purchase_orders to authenticated;

-- ---------------------------------------------------------------- dispatcher v2
create or replace function app.required_roles(p_type text) returns text[] language sql immutable as $$
  select case p_type
    when 'sale.completed'           then array['owner', 'pharmacist', 'cashier']
    when 'sale.returned'            then array['owner', 'pharmacist']
    when 'stock.received'           then array['owner', 'pharmacist', 'buyer']
    when 'stock.counted'            then array['owner', 'pharmacist', 'cashier', 'buyer']
    when 'complaint.registered'     then array['owner', 'pharmacist', 'cashier', 'buyer', 'accountant']
    when 'credit.payment'           then array['owner', 'pharmacist', 'cashier']
    when 'lot.hold'                 then array['owner', 'pharmacist']
    when 'qr.verified'              then array['owner', 'pharmacist', 'cashier']
    when 'shift.closed'             then array['owner', 'pharmacist', 'cashier']
    when 'purchase.ordered'         then array['owner', 'pharmacist', 'buyer']
    when 'supplier.returned'        then array['owner', 'pharmacist', 'buyer']
    when 'supplier.credit_received' then array['owner', 'buyer', 'accountant']
    when 'supplier.payment'         then array['owner', 'buyer', 'accountant']
    else null end;
$$;

create or replace function app.apply_supplier_op(p_tenant uuid, p_branch uuid, p_op uuid, p_type text, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_supplier uuid := (p ->> 'supplierId')::uuid; v_lot public.lots%rowtype; v_balance bigint;
begin
  if not exists (select 1 from public.suppliers where id = v_supplier and tenant_id = p_tenant) then
    raise exception 'unknown supplier';
  end if;
  case p_type
  when 'purchase.ordered' then
    insert into public.purchase_orders (id, tenant_id, branch_id, supplier_id, op_id, lines)
    values ((p ->> 'poId')::uuid, p_tenant, p_branch, v_supplier, p_op, p -> 'lines');
    return jsonb_build_object('poId', p ->> 'poId');
  when 'supplier.returned' then
    select * into v_lot from public.lots where id = (p ->> 'lotId')::uuid and tenant_id = p_tenant;
    if not found then raise exception 'unknown lot'; end if;
    insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason, op_id, note, created_by)
    values (p_tenant, v_lot.id, -((p ->> 'quantity')::bigint), 'supplier_return', p_op, p ->> 'reason', auth.uid());
    select coalesce(sum(qty_delta), 0) into v_balance from public.stock_movements where lot_id = v_lot.id;
    if v_balance < 0 then
      insert into public.stock_exceptions (tenant_id, branch_id, op_id, pack_id, lot_id, kind, quantity)
      values (p_tenant, p_branch, p_op, v_lot.pack_id, v_lot.id, 'negative_balance', -v_balance);
    end if;
    if (p ->> 'expectedCredit')::bigint > 0 then
      insert into public.supplier_ledger (tenant_id, supplier_id, kind, amount_paisa, ref, op_id)
      values (p_tenant, v_supplier, 'credit_expected', (p ->> 'expectedCredit')::bigint, v_lot.batch, p_op);
    end if;
    return '{}'::jsonb;
  when 'supplier.credit_received' then
    insert into public.supplier_ledger (tenant_id, supplier_id, kind, amount_paisa, ref, op_id)
    values (p_tenant, v_supplier, 'credit_received', (p ->> 'amount')::bigint, p ->> 'ref', p_op);
    return '{}'::jsonb;
  when 'supplier.payment' then
    insert into public.supplier_ledger (tenant_id, supplier_id, kind, amount_paisa, ref, op_id)
    values (p_tenant, v_supplier, 'payment', (p ->> 'amount')::bigint, p ->> 'ref', p_op);
    return '{}'::jsonb;
  end case;
end $$;

-- Receipts may now reference a purchase order (mark it received).
create or replace function app.apply_receipt(p_tenant uuid, p_branch uuid, p_op uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare l jsonb; v_lot uuid; v_lots jsonb := '[]'; v_po uuid := nullif(p ->> 'poId', '')::uuid;
begin
  if not exists (select 1 from public.suppliers where id = (p ->> 'supplierId')::uuid and tenant_id = p_tenant) then
    raise exception 'unknown supplier';
  end if;
  if v_po is not null and not exists (select 1 from public.purchase_orders where id = v_po and tenant_id = p_tenant) then
    raise exception 'unknown purchase order';
  end if;
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    insert into public.lots (tenant_id, branch_id, pack_id, batch, expiry, unit_cost_paisa)
    values (p_tenant, p_branch, (l ->> 'packId')::uuid, l ->> 'batch', (l ->> 'expiry')::date, (l ->> 'unitCostPerBase')::bigint)
    on conflict (branch_id, pack_id, batch) do update set unit_cost_paisa = excluded.unit_cost_paisa
    returning id into v_lot;
    insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason, op_id, created_by)
    values (p_tenant, v_lot, (l ->> 'totalBaseUnits')::bigint, 'receipt', p_op, auth.uid());
    v_lots := v_lots || jsonb_build_object('lotId', v_lot, 'batch', l ->> 'batch');
  end loop;
  insert into public.goods_receipts (tenant_id, branch_id, supplier_id, op_id, invoice_no, invoice_total_paisa, lines, po_id)
  values (p_tenant, p_branch, (p ->> 'supplierId')::uuid, p_op, p ->> 'invoiceNo', (p ->> 'invoiceTotal')::bigint, p -> 'lines', v_po);
  if v_po is not null then update public.purchase_orders set status = 'received' where id = v_po; end if;
  if (p ->> 'invoiceTotal')::bigint > 0 then
    insert into public.supplier_ledger (tenant_id, supplier_id, kind, amount_paisa, ref, op_id)
    values (p_tenant, (p ->> 'supplierId')::uuid, 'invoice', (p ->> 'invoiceTotal')::bigint, p ->> 'invoiceNo', p_op);
  end if;
  return jsonb_build_object('lots', v_lots);
end $$;

create or replace function app.apply_operation(p_tenant uuid, p_branch uuid, p_device uuid, p_op uuid, p_type text, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_ref text; v_lot public.lots%rowtype; v_expected bigint; v_tags text[];
begin
  case p_type
  when 'sale.completed' then return app.apply_sale(p_tenant, p_branch, p_device, p_op, p);
  when 'stock.received' then return app.apply_receipt(p_tenant, p_branch, p_op, p);
  when 'sale.returned'  then return app.apply_return(p_tenant, p_branch, p_op, p);
  when 'purchase.ordered', 'supplier.returned', 'supplier.credit_received', 'supplier.payment' then
    return app.apply_supplier_op(p_tenant, p_branch, p_op, p_type, p);
  when 'stock.counted' then
    select * into v_lot from public.lots where id = (p ->> 'lotId')::uuid and tenant_id = p_tenant;
    if not found then raise exception 'unknown lot'; end if;
    select coalesce(sum(qty_delta), 0) into v_expected from public.stock_movements where lot_id = v_lot.id;
    insert into public.stock_counts (tenant_id, branch_id, lot_id, op_id, expected, counted, counted_by, status)
    values (p_tenant, p_branch, v_lot.id, p_op, v_expected, (p ->> 'counted')::bigint, auth.uid(),
            case when v_expected = (p ->> 'counted')::bigint then 'no_difference' else 'pending' end);
    return jsonb_build_object('difference', (p ->> 'counted')::bigint - v_expected);
  when 'complaint.registered' then
    v_ref := app.new_case_ref();
    select coalesce(array_agg(x), '{}') into v_tags from jsonb_array_elements_text(p -> 'tags') x;
    insert into public.complaints (case_ref, tenant_id, branch_id, op_id, tags, severity, possible_harm, description, sale_ref, batch, contact, language)
    values (v_ref, p_tenant, p_branch, p_op, v_tags, app.complaint_severity(v_tags, coalesce((p ->> 'possibleHarm')::boolean, false)),
            coalesce((p ->> 'possibleHarm')::boolean, false), p ->> 'description', p ->> 'saleRef', p ->> 'batch', p ->> 'contact',
            coalesce(p ->> 'language', 'en'));
    return jsonb_build_object('caseRef', v_ref);
  when 'credit.payment' then
    insert into public.customer_ledger (tenant_id, customer_id, kind, amount_paisa, op_id)
    values (p_tenant, (p ->> 'customerId')::uuid, 'payment', (p ->> 'amount')::bigint, p_op);
    return '{}'::jsonb;
  when 'lot.hold' then
    select * into v_lot from public.lots where id = (p ->> 'lotId')::uuid and tenant_id = p_tenant for update;
    if not found then raise exception 'unknown lot'; end if;
    update public.lots set status = p ->> 'status' where id = v_lot.id;
    insert into public.lot_status_log (tenant_id, lot_id, from_status, to_status, reason, changed_by, op_id)
    values (p_tenant, v_lot.id, v_lot.status, p ->> 'status', p ->> 'reason', auth.uid(), p_op);
    return jsonb_build_object('status', p ->> 'status');
  when 'qr.verified' then
    insert into public.qr_verifications (tenant_id, sale_op_id, amount_paisa, verified_by, op_id)
    values (p_tenant, (p ->> 'saleOpId')::uuid, (p ->> 'amount')::bigint, auth.uid(), p_op);
    return '{}'::jsonb;
  when 'shift.closed' then
    insert into public.shift_closes (tenant_id, branch_id, device_id, op_id, figures, closed_by)
    values (p_tenant, p_branch, p_device, p_op, p, auth.uid());
    return '{}'::jsonb;
  else
    raise exception 'unsupported operation type %', p_type;
  end case;
end $$;

-- ---------------------------------------------------------------- gross profit
/**
 * Gross profit for a period (Master §1 workflow 5). Revenue is net of refunds.
 * COGS uses each sold lot's unit cost; units from lots without a cost are counted
 * separately so the report can say "estimated". Returns are not added back to
 * stock value (they sit in quarantine), which is the conservative choice.
 */
create or replace function public.gross_profit(p_tenant uuid, p_from date, p_to date)
returns table (revenue bigint, refunds bigint, cogs bigint, gross_profit bigint, uncosted_units bigint, bills bigint)
language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role(p_tenant, array['owner', 'accountant', 'pharmacist']) then
    raise exception 'not permitted' using errcode = 'insufficient_privilege';
  end if;
  return query
  with s as (
    select coalesce(sum(total_paisa), 0)::bigint as rev, count(*)::bigint as n from public.sales
     where tenant_id = p_tenant and (sold_at at time zone 'Asia/Karachi')::date between p_from and p_to
  ), r as (
    select coalesce(sum(refund_paisa), 0)::bigint as ref from public.sale_returns
     where tenant_id = p_tenant and (created_at at time zone 'Asia/Karachi')::date between p_from and p_to
  ), c as (
    select coalesce(sum(-m.qty_delta * l.unit_cost_paisa) filter (where l.unit_cost_paisa is not null), 0)::bigint as cost,
           coalesce(sum(-m.qty_delta) filter (where l.unit_cost_paisa is null), 0)::bigint as uncosted
      from public.stock_movements m join public.lots l on l.id = m.lot_id
      join public.sales sa on sa.op_id = m.op_id
     where m.tenant_id = p_tenant and m.reason = 'sale'
       and (sa.sold_at at time zone 'Asia/Karachi')::date between p_from and p_to
  )
  select s.rev, r.ref, c.cost, s.rev - r.ref - c.cost, c.uncosted, s.n from s, r, c;
end $$;

grant execute on function public.device_heartbeat(uuid, text, int, timestamptz, int, int), public.resolve_conflict(bigint, text),
  public.gross_profit(uuid, date, date) to authenticated;
revoke execute on function app.apply_supplier_op(uuid, uuid, uuid, text, jsonb) from public, authenticated;
