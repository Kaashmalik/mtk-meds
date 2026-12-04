-- MTK Meds · Phase 2 back office: receiving, returns, counts, complaints,
-- customer credit (khata), lot holds, QR verification and shift closes.
-- Every offline operation goes through ONE dispatcher with a role matrix, so the
-- exactly-once guarantee and the authorization rule are in a single place.

-- ---------------------------------------------------------------- reference data
create table public.suppliers (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id),
  name        text not null check (length(trim(name)) > 0),
  phone       text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (tenant_id, id)
);

create table public.customers (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references public.tenants (id),
  name                text not null check (length(trim(name)) > 0),
  phone               text,
  credit_limit_paisa  bigint not null default 0 check (credit_limit_paisa >= 0),
  active              boolean not null default true,
  created_at          timestamptz not null default now(),
  unique (tenant_id, id)
);

-- ---------------------------------------------------------------- operational records
create table public.goods_receipts (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references public.tenants (id),
  branch_id           uuid not null,
  supplier_id         uuid not null,
  op_id               uuid not null unique references public.operations (op_id),
  invoice_no          text not null,
  invoice_total_paisa bigint not null check (invoice_total_paisa >= 0),
  lines               jsonb not null,
  received_at         timestamptz not null default now(),
  foreign key (tenant_id, supplier_id) references public.suppliers (tenant_id, id)
);

create table public.supplier_ledger (
  id           bigint generated always as identity primary key,
  tenant_id    uuid not null,
  supplier_id  uuid not null,
  kind         text not null check (kind in ('invoice', 'payment', 'credit_expected', 'credit_received')),
  amount_paisa bigint not null check (amount_paisa > 0),
  ref          text,
  op_id        uuid,
  created_at   timestamptz not null default now(),
  foreign key (tenant_id, supplier_id) references public.suppliers (tenant_id, id)
);

create table public.sale_returns (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants (id),
  branch_id     uuid not null,
  op_id         uuid not null unique references public.operations (op_id),
  sale_op_id    uuid not null references public.sales (op_id),
  line_index    integer not null check (line_index >= 0),
  base_quantity bigint not null check (base_quantity > 0),
  refund_paisa  bigint not null check (refund_paisa >= 0),
  reason        text not null,
  created_at    timestamptz not null default now()
);

create table public.stock_counts (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id),
  branch_id   uuid not null,
  lot_id      uuid not null,
  op_id       uuid not null unique references public.operations (op_id),
  expected    bigint not null,
  counted     bigint not null check (counted >= 0),
  difference  bigint generated always as (counted - expected) stored,
  counted_by  uuid not null,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'no_difference')),
  approved_by uuid,
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  check (approved_by is null or approved_by <> counted_by),
  foreign key (tenant_id, lot_id) references public.lots (tenant_id, id)
);

create table public.complaints (
  id            uuid primary key default gen_random_uuid(),
  case_ref      text not null unique,
  tenant_id     uuid not null references public.tenants (id),
  branch_id     uuid,
  op_id         uuid unique references public.operations (op_id),
  tags          text[] not null check (cardinality(tags) > 0),
  severity      text not null check (severity in ('critical', 'high', 'routine_commerce', 'routine_support')),
  state         text not null default 'received' check (state in ('received', 'triaged', 'investigating',
                  'awaiting_information', 'decision', 'remedy_in_progress', 'resolved', 'closed')),
  possible_harm boolean not null default false,
  description   text not null,
  sale_ref      text,
  batch         text,
  contact       text,
  language      text not null default 'en' check (language in ('en', 'ur')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.complaint_events (
  id           bigint generated always as identity primary key,
  complaint_id uuid not null references public.complaints (id),
  tenant_id    uuid not null,
  from_state   text not null,
  to_state     text not null,
  note         text,
  actor        uuid,
  created_at   timestamptz not null default now()
);

create table public.customer_ledger (
  id           bigint generated always as identity primary key,
  tenant_id    uuid not null,
  customer_id  uuid not null,
  kind         text not null check (kind in ('credit_sale', 'payment', 'adjustment')),
  amount_paisa bigint not null check (amount_paisa > 0),
  op_id        uuid,
  created_at   timestamptz not null default now(),
  foreign key (tenant_id, customer_id) references public.customers (tenant_id, id)
);

create table public.lot_status_log (
  id          bigint generated always as identity primary key,
  tenant_id   uuid not null,
  lot_id      uuid not null,
  from_status text not null,
  to_status   text not null,
  reason      text not null check (length(trim(reason)) >= 3),
  changed_by  uuid,
  op_id       uuid,
  created_at  timestamptz not null default now()
);

create table public.qr_verifications (
  id          bigint generated always as identity primary key,
  tenant_id   uuid not null,
  sale_op_id  uuid not null references public.sales (op_id),
  amount_paisa bigint not null check (amount_paisa > 0),
  verified_by uuid,
  op_id       uuid unique,
  created_at  timestamptz not null default now()
);

create table public.shift_closes (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  branch_id   uuid not null,
  device_id   uuid not null,
  op_id       uuid not null unique references public.operations (op_id),
  figures     jsonb not null,
  closed_by   uuid,
  created_at  timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['supplier_ledger', 'customer_ledger', 'lot_status_log', 'complaint_events', 'sale_returns', 'goods_receipts', 'shift_closes', 'qr_verifications'] loop
    execute format('create trigger %I before update or delete on public.%I for each row execute function app.forbid_mutation()', t || '_append_only', t);
  end loop;
end $$;

create view public.customer_balances with (security_invoker = true) as
  select c.id as customer_id, c.tenant_id, c.name, c.phone, c.credit_limit_paisa,
         coalesce(sum(case when l.kind = 'payment' then -l.amount_paisa else l.amount_paisa end), 0)::bigint as balance_paisa,
         min(l.created_at) filter (where l.kind = 'credit_sale') as first_credit_at
  from public.customers c left join public.customer_ledger l on l.customer_id = c.id
  group by c.id;

-- ---------------------------------------------------------------- appliers
create or replace function app.new_case_ref() returns text language sql volatile as $$
  -- Opaque, non-sequential case reference (no enumeration, Catalog §3).
  select 'C-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
$$;

create or replace function app.complaint_severity(p_tags text[], p_harm boolean) returns text language sql immutable as $$
  select case
    when p_harm or 'side_effect' = any (p_tags) then 'critical'
    when p_tags && array['wrong_medicine_strength', 'expired_counterfeit_quality', 'fraud_licence', 'privacy_security_staff'] then 'high'
    when p_tags && array['overcharge', 'delivery_order_refund'] then 'routine_commerce'
    else 'routine_support' end;
$$;

create or replace function app.required_roles(p_type text) returns text[] language sql immutable as $$
  select case p_type
    when 'sale.completed'       then array['owner', 'pharmacist', 'cashier']
    when 'sale.returned'        then array['owner', 'pharmacist']
    when 'stock.received'       then array['owner', 'pharmacist', 'buyer']
    when 'stock.counted'        then array['owner', 'pharmacist', 'cashier', 'buyer']
    when 'complaint.registered' then array['owner', 'pharmacist', 'cashier', 'buyer', 'accountant']
    when 'credit.payment'       then array['owner', 'pharmacist', 'cashier']
    when 'lot.hold'             then array['owner', 'pharmacist']
    when 'qr.verified'          then array['owner', 'pharmacist', 'cashier']
    when 'shift.closed'         then array['owner', 'pharmacist', 'cashier']
    else null end;
$$;

create or replace function app.apply_sale(p_tenant uuid, p_branch uuid, p_device uuid, p_op uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a jsonb; t jsonb; v_lot public.lots%rowtype; v_balance bigint;
begin
  insert into public.sales (tenant_id, branch_id, device_id, op_id, total_paisa, qr_unverified_paisa, lines, tenders, sold_at)
  values (p_tenant, p_branch, p_device, p_op, (p ->> 'total')::bigint, coalesce((p ->> 'unverifiedQr')::bigint, 0),
          p -> 'lines', p -> 'tenders', (p ->> 'soldAt')::timestamptz);

  for a in select * from jsonb_array_elements(coalesce(p -> 'allocations', '[]')) loop
    select * into v_lot from public.lots where id = (a ->> 'lotId')::uuid and tenant_id = p_tenant and branch_id = p_branch;
    if not found then
      insert into public.stock_exceptions (tenant_id, branch_id, op_id, pack_id, kind, quantity)
      values (p_tenant, p_branch, p_op, (a ->> 'packId')::uuid, 'unknown_lot', (a ->> 'quantity')::bigint);
      continue;
    end if;
    insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason, op_id, created_by)
    values (p_tenant, v_lot.id, -((a ->> 'quantity')::bigint), 'sale', p_op, auth.uid());
    select coalesce(sum(qty_delta), 0) into v_balance from public.stock_movements where lot_id = v_lot.id;
    if v_balance < 0 then
      insert into public.stock_exceptions (tenant_id, branch_id, op_id, pack_id, lot_id, kind, quantity)
      values (p_tenant, p_branch, p_op, v_lot.pack_id, v_lot.id, 'negative_balance', -v_balance);
    end if;
  end loop;

  for a in select * from jsonb_array_elements(coalesce(p -> 'unallocated', '[]')) loop
    insert into public.stock_exceptions (tenant_id, branch_id, op_id, pack_id, kind, quantity)
    values (p_tenant, p_branch, p_op, (a ->> 'packId')::uuid, 'unallocated_quantity', (a ->> 'quantity')::bigint);
  end loop;

  for t in select * from jsonb_array_elements(coalesce(p -> 'tenders', '[]')) loop
    if t ->> 'kind' = 'credit' then
      insert into public.customer_ledger (tenant_id, customer_id, kind, amount_paisa, op_id)
      values (p_tenant, (t ->> 'customerId')::uuid, 'credit_sale', (t ->> 'amount')::bigint, p_op);
    end if;
  end loop;
  return jsonb_build_object('sale', p_op);
end $$;

create or replace function app.apply_receipt(p_tenant uuid, p_branch uuid, p_op uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare l jsonb; v_lot uuid; v_lots jsonb := '[]';
begin
  if not exists (select 1 from public.suppliers where id = (p ->> 'supplierId')::uuid and tenant_id = p_tenant) then
    raise exception 'unknown supplier';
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
  insert into public.goods_receipts (tenant_id, branch_id, supplier_id, op_id, invoice_no, invoice_total_paisa, lines)
  values (p_tenant, p_branch, (p ->> 'supplierId')::uuid, p_op, p ->> 'invoiceNo', (p ->> 'invoiceTotal')::bigint, p -> 'lines');
  if (p ->> 'invoiceTotal')::bigint > 0 then
    insert into public.supplier_ledger (tenant_id, supplier_id, kind, amount_paisa, ref, op_id)
    values (p_tenant, (p ->> 'supplierId')::uuid, 'invoice', (p ->> 'invoiceTotal')::bigint, p ->> 'invoiceNo', p_op);
  end if;
  return jsonb_build_object('lots', v_lots);
end $$;

create or replace function app.apply_return(p_tenant uuid, p_branch uuid, p_op uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sale public.sales%rowtype; v_line jsonb; v_idx int := (p ->> 'lineIndex')::int;
  v_qty bigint := (p ->> 'baseQuantity')::bigint; v_prev bigint; v_lot public.lots%rowtype; v_qlot uuid;
begin
  select * into v_sale from public.sales where op_id = (p ->> 'saleOpId')::uuid and tenant_id = p_tenant;
  if not found then raise exception 'original sale not found'; end if;
  v_line := v_sale.lines -> v_idx;
  if v_line is null then raise exception 'sale line % does not exist', v_idx; end if;
  select coalesce(sum(base_quantity), 0) into v_prev from public.sale_returns where sale_op_id = v_sale.op_id and line_index = v_idx;
  if v_prev + v_qty > (v_line ->> 'baseQuantity')::bigint then
    raise exception 'return exceeds the quantity sold (% already returned)', v_prev;
  end if;
  insert into public.sale_returns (tenant_id, branch_id, op_id, sale_op_id, line_index, base_quantity, refund_paisa, reason)
  values (p_tenant, p_branch, p_op, v_sale.op_id, v_idx, v_qty, (p ->> 'refund')::bigint, p ->> 'reason');

  -- Returned medicine never goes back on sale automatically: it enters a quarantine lot.
  select * into v_lot from public.lots where id = (p ->> 'lotId')::uuid and tenant_id = p_tenant;
  if found then
    insert into public.lots (tenant_id, branch_id, pack_id, batch, expiry, status)
    values (p_tenant, p_branch, v_lot.pack_id, v_lot.batch || '#Q', v_lot.expiry, 'quarantined')
    on conflict (branch_id, pack_id, batch) do update set status = 'quarantined'
    returning id into v_qlot;
    insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason, op_id, created_by)
    values (p_tenant, v_qlot, v_qty, 'return_quarantine', p_op, auth.uid());
  end if;
  return jsonb_build_object('quarantineLot', v_qlot);
end $$;

create or replace function app.apply_operation(p_tenant uuid, p_branch uuid, p_device uuid, p_op uuid, p_type text, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_ref text; v_lot public.lots%rowtype; v_expected bigint; v_tags text[];
begin
  case p_type
  when 'sale.completed' then return app.apply_sale(p_tenant, p_branch, p_device, p_op, p);
  when 'stock.received' then return app.apply_receipt(p_tenant, p_branch, p_op, p);
  when 'sale.returned'  then return app.apply_return(p_tenant, p_branch, p_op, p);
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

/** Ingest v3: role matrix per type + dispatcher. Exactly-once semantics unchanged. */
create or replace function public.ingest_operation(
  p_op_id uuid, p_tenant uuid, p_branch uuid, p_device uuid, p_seq bigint,
  p_type text, p_payload jsonb, p_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prior public.operations%rowtype; v_roles text[] := app.required_roles(p_type); v_result jsonb;
begin
  if not app.is_member(p_tenant) then
    raise exception 'not a member of this pharmacy' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.devices d
                 where d.id = p_device and d.tenant_id = p_tenant and d.branch_id = p_branch and d.revoked_at is null) then
    raise exception 'device is not enrolled for this tenant and branch' using errcode = 'insufficient_privilege';
  end if;

  -- Same id seen before? Answer from history first, so a retry never re-checks roles.
  select * into v_prior from public.operations where op_id = p_op_id;
  if found then
    if v_prior.payload_hash = p_hash and v_prior.device_id = p_device and v_prior.device_seq = p_seq then
      return jsonb_build_object('status', 'duplicate', 'op_id', p_op_id, 'result', v_prior.result);
    end if;
    insert into public.operation_conflicts (op_id, tenant_id, device_id, payload, payload_hash, reason)
    values (p_op_id, p_tenant, p_device, p_payload, p_hash, 'same operation id with a different payload');
    return jsonb_build_object('status', 'integrity_conflict', 'op_id', p_op_id);
  end if;

  if v_roles is null or not app.has_role(p_tenant, v_roles) then
    insert into public.operation_conflicts (op_id, tenant_id, device_id, payload, payload_hash, reason)
    values (p_op_id, p_tenant, p_device, p_payload, p_hash,
            coalesce('role not permitted for ' || p_type, 'unsupported operation type'));
    return jsonb_build_object('status', 'rejected', 'op_id', p_op_id, 'reason', 'not permitted for your role');
  end if;

  insert into public.operations (op_id, tenant_id, branch_id, device_id, device_seq, type, payload, payload_hash)
  values (p_op_id, p_tenant, p_branch, p_device, p_seq, p_type, p_payload, p_hash)
  on conflict do nothing;
  if not found then
    -- Lost a race with a concurrent retry of the SAME operation? Then it is a duplicate.
    select * into v_prior from public.operations where op_id = p_op_id;
    if found and v_prior.payload_hash = p_hash then
      return jsonb_build_object('status', 'duplicate', 'op_id', p_op_id, 'result', v_prior.result);
    end if;
    insert into public.operation_conflicts (op_id, tenant_id, device_id, payload, payload_hash, reason)
    values (p_op_id, p_tenant, p_device, p_payload, p_hash, 'device sequence number already used by another operation');
    return jsonb_build_object('status', 'integrity_conflict', 'op_id', p_op_id);
  end if;

  v_result := app.apply_operation(p_tenant, p_branch, p_device, p_op_id, p_type, p_payload);
  update public.operations set result = v_result where op_id = p_op_id;
  return jsonb_build_object('status', 'applied', 'op_id', p_op_id, 'result', v_result);
end $$;

-- ---------------------------------------------------------------- approvals (online, named person)
create or replace function public.decide_count(p_count uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.stock_counts%rowtype;
begin
  select * into c from public.stock_counts where id = p_count for update;
  if not found or not app.has_role(c.tenant_id, array['owner', 'pharmacist']) then
    raise exception 'not permitted' using errcode = 'insufficient_privilege';
  end if;
  if c.status <> 'pending' then raise exception 'count is already %', c.status; end if;
  if c.counted_by = auth.uid() then
    raise exception 'the person who counted cannot approve the adjustment' using errcode = 'insufficient_privilege';
  end if;
  update public.stock_counts set status = case when p_approve then 'approved' else 'rejected' end,
         approved_by = auth.uid(), decided_at = now() where id = p_count;
  if p_approve and c.difference <> 0 then
    insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason, op_id, note, created_by)
    values (c.tenant_id, c.lot_id, c.difference, 'count_adjust', c.op_id, 'approved count', auth.uid());
  end if;
end $$;

create or replace function public.set_complaint_state(p_case uuid, p_state text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.complaints%rowtype;
begin
  select * into c from public.complaints where id = p_case for update;
  if not found or not app.has_role(c.tenant_id, array['owner', 'pharmacist']) then
    raise exception 'not permitted' using errcode = 'insufficient_privilege';
  end if;
  if not ((c.state, p_state) in (('received','triaged'), ('triaged','investigating'), ('triaged','awaiting_information'),
      ('triaged','decision'), ('investigating','awaiting_information'), ('investigating','decision'),
      ('awaiting_information','investigating'), ('awaiting_information','decision'), ('decision','remedy_in_progress'),
      ('decision','resolved'), ('remedy_in_progress','resolved'), ('resolved','closed'), ('resolved','investigating'),
      ('closed','investigating'))) then
    raise exception 'cannot move a case from % to %', c.state, p_state;
  end if;
  update public.complaints set state = p_state, updated_at = now() where id = p_case;
  insert into public.complaint_events (complaint_id, tenant_id, from_state, to_state, note, actor)
  values (c.id, c.tenant_id, c.state, p_state, nullif(trim(p_note), ''), auth.uid());
end $$;

-- ---------------------------------------------------------------- RLS
do $$ declare t text; begin
  foreach t in array array['suppliers', 'customers', 'goods_receipts', 'supplier_ledger', 'sale_returns', 'stock_counts',
                           'complaints', 'complaint_events', 'customer_ledger', 'lot_status_log', 'qr_verifications', 'shift_closes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (app.is_member(tenant_id))', t || '_read', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

create policy suppliers_write on public.suppliers for all to authenticated
  using (app.has_role(tenant_id, array['owner', 'buyer', 'pharmacist'])) with check (app.has_role(tenant_id, array['owner', 'buyer', 'pharmacist']));
create policy customers_write on public.customers for all to authenticated
  using (app.has_role(tenant_id, array['owner', 'pharmacist', 'cashier'])) with check (app.has_role(tenant_id, array['owner', 'pharmacist', 'cashier']));
-- Complaints contain reporter details: restrict reading to owner/pharmacist (Catalog §3).
drop policy complaints_read on public.complaints;
create policy complaints_read on public.complaints for select to authenticated
  using (app.has_role(tenant_id, array['owner', 'pharmacist']));
grant insert, update on public.suppliers, public.customers to authenticated;
grant select on public.customer_balances to authenticated;

revoke execute on function app.apply_operation(uuid, uuid, uuid, uuid, text, jsonb), app.apply_sale(uuid, uuid, uuid, uuid, jsonb),
  app.apply_receipt(uuid, uuid, uuid, jsonb), app.apply_return(uuid, uuid, uuid, jsonb) from public, authenticated;
grant execute on function public.decide_count(uuid, boolean), public.set_complaint_state(uuid, text, text) to authenticated;
