-- MTK Meds · Limited marketplace (Phase 5; Master §7).
-- Verified sellers only, distance search with stock freshness, one pharmacy per
-- order, click-and-collect, private prescriptions shared by explicit consent,
-- pharmacist quotes, atomic reservations with race-safe expiry, provider-only
-- payments. Order, payment, reservation and prescription states are separate.
-- Distance uses haversine in plain SQL (PostGIS is optional in production).

-- ---------------------------------------------------------------- seller settings
alter table public.branches
  add column lat                 double precision check (lat between -90 and 90),
  add column lng                 double precision check (lng between -180 and 180),
  add column service_radius_km   numeric(5, 1) not null default 5 check (service_radius_km between 0.5 and 50),
  add column marketplace_enabled boolean not null default false,
  add column pickup_hours        text check (length(pickup_hours) <= 120);

alter table public.medicine_identities add column rx_required boolean not null default false;

create or replace function app.km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 6371 * 2 * asin(sqrt(power(sin(radians(lat2 - lat1) / 2), 2)
         + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)));
$$;

/** Base units in one sale pack (box): product of every "contains". */
create or replace function app.pack_base_units(p_conversion jsonb) returns bigint language sql immutable as $$
  select coalesce(exp(sum(ln((l->>'contains')::numeric)))::bigint, 1)
    from jsonb_array_elements(p_conversion->'levels') l where l ? 'contains';
$$;

/** A seller may appear only when verified, live, licensed and allowed to sell (D-14, D-20). */
create or replace function app.market_seller_ok(p_tenant uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tenants t
     where t.id = p_tenant and t.lifecycle = 'live' and t.licence_verified_at is not null
       and t.licence_valid_until >= app.pakistan_today()
       and app.tenant_subscription_state(t.id) in ('trial', 'active', 'expiring', 'grace'));
$$;

/** When this branch's stock was last confirmed by a till (latest check-in). */
create or replace function app.branch_stock_checked_at(p_branch uuid) returns timestamptz language sql stable security definer set search_path = '' as $$
  select max(last_seen_at) from public.devices where branch_id = p_branch and revoked_at is null;
$$;

/** Public trading name of a pharmacy (customers cannot read the tenants table itself). */
create or replace function public.pharmacy_public_name(p_tenant uuid) returns text language sql stable security definer set search_path = '' as $$
  select name from public.tenants where id = p_tenant;
$$;
grant execute on function public.pharmacy_public_name(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- customers
create table public.market_customers (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 80),
  phone       text check (phone ~ '^[0-9+ -]{7,20}$'),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- orders (state 1 of 4)
create table public.market_orders (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique,
  customer_id   uuid not null references public.market_customers (user_id),
  tenant_id     uuid not null references public.tenants (id),
  branch_id     uuid not null,
  state         text not null check (state in ('awaiting_quote', 'quoted', 'reserved', 'ready', 'collected', 'cancelled', 'expired', 'rejected')),
  needs_rx      boolean not null default false,
  total_paisa   bigint not null default 0 check (total_paisa >= 0),
  payment_mode  text not null default 'at_pickup' check (payment_mode in ('at_pickup', 'online')),
  pharmacy_note text check (length(pharmacy_note) <= 500),
  cancel_reason text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id)
);

create table public.market_order_lines (
  id            bigint generated always as identity primary key,
  order_id      uuid not null references public.market_orders (id),
  tenant_id     uuid not null,
  pack_id       uuid not null references public.trade_packs (id),
  packs         integer not null check (packs between 1 and 20),
  unit_price_paisa bigint not null check (unit_price_paisa >= 0),
  snapshot      jsonb not null    -- brand, strength, form at order time
);

-- ---------------------------------------------------------------- reservations (state 2 of 4)
create table public.market_reservations (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.market_orders (id),
  tenant_id   uuid not null,
  lot_id      uuid not null references public.lots (id),
  qty         bigint not null check (qty > 0),
  state       text not null default 'held' check (state in ('held', 'released', 'consumed')),
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index market_reservations_lot_held on public.market_reservations (lot_id) where state = 'held';

/** Available to promise: on hand minus unexpired holds. An expired hold counts for nothing even before the sweeper runs. */
create or replace function app.lot_available(p_lot uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(qty_delta) from public.stock_movements where lot_id = p_lot), 0)
       - coalesce((select sum(qty) from public.market_reservations where lot_id = p_lot and state = 'held' and expires_at > now()), 0);
$$;

-- ---------------------------------------------------------------- prescriptions (state 3 of 4)
create table public.market_prescriptions (
  id             uuid primary key default gen_random_uuid(),
  customer_id    uuid not null references public.market_customers (user_id),
  file_path      text not null,
  state          text not null default 'private' check (state in ('private', 'shared', 'accepted', 'rejected', 'withdrawn')),
  shared_order   uuid references public.market_orders (id),
  shared_tenant  uuid,
  consent_text   text,
  consent_at     timestamptz,
  reviewed_by    uuid,
  review_note    text,
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------- payments (state 4 of 4)
create table public.market_payments (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.market_orders (id),
  tenant_id        uuid not null,
  provider         text not null,
  provider_ref     text not null,
  state            text not null default 'pending' check (state in ('pending', 'succeeded', 'failed', 'refunded', 'partially_refunded')),
  amount_paisa     bigint not null check (amount_paisa > 0),
  refunded_paisa   bigint not null default 0 check (refunded_paisa >= 0),
  updated_at       timestamptz not null default now(),
  unique (provider, provider_ref),
  check (refunded_paisa <= amount_paisa)
);

-- ---------------------------------------------------------------- search (public, no sign-in)
/**
 * Packs in stock near a point, from verified sellers only. Scheduled (controlled)
 * medicines are never listed. Exact stock is not exposed: only "in stock" and
 * when it was last checked. Branches not checked in for 24 h are left out.
 */
create or replace function public.market_search(p_query text, p_lat double precision, p_lng double precision, p_limit int default 30)
returns table (pack_id uuid, brand text, strength text, form text, rx_required boolean, branch_id uuid, pharmacy text, branch text,
               distance_km numeric, price_paisa bigint, licence_number text, licence_verified_at timestamptz,
               stock_checked_at timestamptz, pickup_hours text)
language sql stable security definer set search_path = '' as $$
  with q as (select lower(trim(coalesce(p_query, ''))) as s)
  select p.id, p.brand, i.strength, i.form, i.rx_required, b.id, t.name, b.name,
         round(app.km(p_lat, p_lng, b.lat, b.lng)::numeric, 1), o.pack_price_paisa, t.licence_number, t.licence_verified_at,
         app.branch_stock_checked_at(b.id), b.pickup_hours
    from public.offers o
    join public.branches b on b.id = o.branch_id
    join public.tenants t on t.id = o.tenant_id
    join public.trade_packs p on p.id = o.pack_id
    join public.medicine_identities i on i.id = p.identity_id, q
   where length(q.s) >= 2
     and b.marketplace_enabled and b.lat is not null
     and app.km(p_lat, p_lng, b.lat, b.lng) <= b.service_radius_km
     and app.market_seller_ok(t.id)
     and i.schedule_class is null
     and app.branch_stock_checked_at(b.id) > now() - interval '24 hours'
     and (lower(p.brand) like '%' || q.s || '%' or exists (select 1 from unnest(i.ingredients) g where lower(g) like '%' || q.s || '%')
          or exists (select 1 from unnest(p.aliases) a where a like '%' || q.s || '%'))
     and exists (select 1 from public.lots l where l.branch_id = b.id and l.pack_id = p.id and l.status = 'eligible'
                  and l.expiry >= app.pakistan_today() + 30 and app.lot_available(l.id) >= app.pack_base_units(p.conversion))
   order by app.km(p_lat, p_lng, b.lat, b.lng), o.pack_price_paisa
   limit least(greatest(p_limit, 1), 50);
$$;

-- ---------------------------------------------------------------- order flow
/** FEFO hold of `p_packs` packs; locks the lots so two buyers can never take the same stock. */
create or replace function app.market_reserve(p_order uuid, p_hold interval) returns void language plpgsql set search_path = '' as $$
declare
  o public.market_orders%rowtype;
  ln record;
  lot record;
  v_need bigint;
  v_take bigint;
begin
  select * into o from public.market_orders where id = p_order;
  for ln in select l.pack_id, l.packs * app.pack_base_units(p.conversion) as need, p.brand
              from public.market_order_lines l join public.trade_packs p on p.id = l.pack_id where l.order_id = p_order loop
    v_need := ln.need;
    for lot in select id from public.lots
                where branch_id = o.branch_id and pack_id = ln.pack_id and status = 'eligible' and expiry >= app.pakistan_today() + 30
                order by expiry, id for update loop
      exit when v_need = 0;
      v_take := least(v_need, greatest(app.lot_available(lot.id), 0));
      if v_take > 0 then
        insert into public.market_reservations (order_id, tenant_id, lot_id, qty, expires_at) values (p_order, o.tenant_id, lot.id, v_take, now() + p_hold);
        v_need := v_need - v_take;
      end if;
    end loop;
    if v_need > 0 then raise exception '% is no longer in stock at this pharmacy', ln.brand; end if;
  end loop;
end $$;

create or replace function public.market_place_order(p_branch uuid, p_lines jsonb, p_payment_mode text default 'at_pickup')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  b public.branches%rowtype;
  v_id uuid;
  l jsonb;
  v_rx boolean := false;
  v_total bigint := 0;
  r record;
begin
  if not exists (select 1 from public.market_customers where user_id = auth.uid()) then
    raise exception 'create your customer profile first' using errcode = 'insufficient_privilege';
  end if;
  select * into b from public.branches where id = p_branch;
  if not found or not b.marketplace_enabled or not app.market_seller_ok(b.tenant_id) then raise exception 'this pharmacy is not taking online orders'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 20 then raise exception 'an order has 1 to 20 items'; end if;
  if (select count(*) from public.market_orders where customer_id = auth.uid() and state in ('awaiting_quote', 'quoted', 'reserved')) >= 3 then
    raise exception 'you already have 3 open orders';
  end if;
  insert into public.market_orders (number, customer_id, tenant_id, branch_id, state, payment_mode)
  values (app.next_doc_number('ORD'), auth.uid(), b.tenant_id, b.id, 'reserved', p_payment_mode) returning id into v_id;
  for l in select * from jsonb_array_elements(p_lines) loop
    select p.id, p.brand, i.strength, i.form, i.rx_required, i.schedule_class, o.pack_price_paisa into r
      from public.trade_packs p join public.medicine_identities i on i.id = p.identity_id
      join public.offers o on o.pack_id = p.id and o.branch_id = b.id
     where p.id = (l->>'packId')::uuid;
    if not found then raise exception 'item not sold at this pharmacy'; end if;
    if r.schedule_class is not null then raise exception 'controlled medicines cannot be ordered online'; end if;
    insert into public.market_order_lines (order_id, tenant_id, pack_id, packs, unit_price_paisa, snapshot)
    values (v_id, b.tenant_id, r.id, (l->>'packs')::int, r.pack_price_paisa,
            jsonb_build_object('brand', r.brand, 'strength', r.strength, 'form', r.form, 'rxRequired', r.rx_required));
    v_rx := v_rx or r.rx_required;
    v_total := v_total + r.pack_price_paisa * (l->>'packs')::int;
  end loop;
  if v_rx then
    -- Prescription items: nothing is held until the pharmacist has seen the prescription and quoted.
    update public.market_orders set state = 'awaiting_quote', needs_rx = true, total_paisa = v_total where id = v_id;
  else
    perform app.market_reserve(v_id, interval '2 hours');
    update public.market_orders set total_paisa = v_total where id = v_id;
  end if;
  return v_id;
end $$;

/** Customer shares one prescription with one pharmacy for one order, with explicit consent text recorded. */
create or replace function public.market_share_prescription(p_rx uuid, p_order uuid, p_consent text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.market_orders%rowtype;
begin
  select * into o from public.market_orders where id = p_order and customer_id = auth.uid();
  if not found then raise exception 'order not found' using errcode = 'insufficient_privilege'; end if;
  if length(trim(coalesce(p_consent, ''))) < 20 then raise exception 'consent text is required'; end if;
  update public.market_prescriptions set state = 'shared', shared_order = o.id, shared_tenant = o.tenant_id,
         consent_text = trim(p_consent), consent_at = now()
   where id = p_rx and customer_id = auth.uid() and state = 'private';
  if not found then raise exception 'prescription not found or already shared'; end if;
end $$;

create or replace function public.market_withdraw_prescription(p_rx uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.market_prescriptions set state = 'withdrawn' where id = p_rx and customer_id = auth.uid() and state in ('private', 'shared');
  if not found then raise exception 'prescription not found'; end if;
end $$;

/** Pharmacist decision on a prescription order: quote (optionally adjusting quantities) or reject. */
create or replace function public.market_quote(p_order uuid, p_accept boolean, p_note text, p_lines jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.market_orders%rowtype; l jsonb; v_total bigint;
begin
  select * into o from public.market_orders where id = p_order for update;
  if not found or not app.has_role(o.tenant_id, array['pharmacist']) then
    raise exception 'only a pharmacist can quote prescription orders' using errcode = 'insufficient_privilege';
  end if;
  if o.state <> 'awaiting_quote' then raise exception 'order is %', o.state; end if;
  if not exists (select 1 from public.market_prescriptions where shared_order = o.id and state = 'shared') then
    raise exception 'the customer has not shared a prescription yet';
  end if;
  if not p_accept then
    update public.market_orders set state = 'rejected', pharmacy_note = left(p_note, 500), updated_at = now() where id = o.id;
    update public.market_prescriptions set state = 'rejected', reviewed_by = auth.uid(), review_note = left(p_note, 500) where shared_order = o.id;
    return;
  end if;
  if p_lines is not null then
    for l in select * from jsonb_array_elements(p_lines) loop
      update public.market_order_lines set packs = (l->>'packs')::int where id = (l->>'lineId')::bigint and order_id = o.id;
    end loop;
  end if;
  select sum(packs * unit_price_paisa) into v_total from public.market_order_lines where order_id = o.id;
  update public.market_orders set state = 'quoted', total_paisa = v_total, pharmacy_note = left(p_note, 500), updated_at = now() where id = o.id;
  update public.market_prescriptions set state = 'accepted', reviewed_by = auth.uid(), review_note = left(p_note, 500) where shared_order = o.id;
end $$;

/** Customer accepts the quote: stock is held now, atomically. */
create or replace function public.market_accept_quote(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
declare o public.market_orders%rowtype;
begin
  select * into o from public.market_orders where id = p_order and customer_id = auth.uid() for update;
  if not found then raise exception 'order not found' using errcode = 'insufficient_privilege'; end if;
  if o.state <> 'quoted' then raise exception 'order is %', o.state; end if;
  perform app.market_reserve(o.id, interval '2 hours');
  update public.market_orders set state = 'reserved', updated_at = now() where id = o.id;
end $$;

/** Pharmacy: packed and waiting (holds extended to end of next day), or handed over (stock leaves). */
create or replace function public.market_pharmacy_update(p_order uuid, p_to text) returns void language plpgsql security definer set search_path = '' as $$
declare o public.market_orders%rowtype; r record;
begin
  select * into o from public.market_orders where id = p_order for update;
  if not found or not app.has_role(o.tenant_id, array['owner', 'pharmacist', 'cashier']) then
    raise exception 'not your order' using errcode = 'insufficient_privilege';
  end if;
  if p_to = 'ready' and o.state = 'reserved' then
    if exists (select 1 from public.market_reservations where order_id = o.id and state = 'held' and expires_at <= now()) then
      raise exception 'the hold expired; ask the customer to order again';
    end if;
    update public.market_reservations set expires_at = (app.pakistan_today() + 2)::timestamp at time zone 'Asia/Karachi'
     where order_id = o.id and state = 'held';
  elsif p_to = 'collected' and o.state = 'ready' then
    if o.payment_mode = 'online' and not exists (select 1 from public.market_payments where order_id = o.id and state = 'succeeded') then
      raise exception 'online payment has not been confirmed by the provider';
    end if;
    for r in select * from public.market_reservations where order_id = o.id and state = 'held' loop
      insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason, note, created_by)
      values (o.tenant_id, r.lot_id, -r.qty, 'sale', 'market order ' || o.number, auth.uid());
    end loop;
    update public.market_reservations set state = 'consumed' where order_id = o.id and state = 'held';
  else
    raise exception 'cannot move an order from % to %', o.state, p_to;
  end if;
  update public.market_orders set state = p_to, updated_at = now() where id = o.id;
end $$;

/** Customer or pharmacy cancels before collection; holds are released at once. */
create or replace function public.market_cancel(p_order uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare o public.market_orders%rowtype;
begin
  select * into o from public.market_orders where id = p_order for update;
  if not found or not (o.customer_id = auth.uid() or app.has_role(o.tenant_id, array['owner', 'pharmacist'])) then
    raise exception 'not your order' using errcode = 'insufficient_privilege';
  end if;
  if o.state in ('collected', 'cancelled', 'expired', 'rejected') then raise exception 'order is already %', o.state; end if;
  update public.market_reservations set state = 'released' where order_id = o.id and state = 'held';
  update public.market_orders set state = 'cancelled', cancel_reason = left(coalesce(p_reason, ''), 200), updated_at = now() where id = o.id;
end $$;

/** Sweeper (every few minutes): expired holds are released and their orders expire. Idempotent. */
create or replace function app.market_sweep() returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  with expired as (
    update public.market_reservations set state = 'released' where state = 'held' and expires_at <= now() returning order_id
  ) update public.market_orders o set state = 'expired', updated_at = now()
     where o.id in (select order_id from expired) and o.state in ('reserved', 'ready');
  get diagnostics v_n = row_count;
  return v_n;
end $$;

/** Refund reconciliation: paid orders that were not collected must be refunded in full. */
create or replace view public.market_refund_reconciliation with (security_invoker = true) as
  select o.id as order_id, o.number, o.tenant_id, o.state as order_state, p.state as payment_state,
         p.amount_paisa, p.refunded_paisa,
         case when o.state in ('cancelled', 'expired', 'rejected') then p.amount_paisa - p.refunded_paisa else 0 end as refund_due_paisa
    from public.market_orders o join public.market_payments p on p.order_id = o.id
   where p.state in ('succeeded', 'partially_refunded', 'refunded');

-- ---------------------------------------------------------------- RLS and grants
alter table public.market_customers     enable row level security;
alter table public.market_orders        enable row level security;
alter table public.market_order_lines   enable row level security;
alter table public.market_reservations  enable row level security;
alter table public.market_prescriptions enable row level security;
alter table public.market_payments      enable row level security;

create policy mc_self on public.market_customers for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy mc_pharmacy_read on public.market_customers for select to authenticated
  using (exists (select 1 from public.market_orders o where o.customer_id = user_id and app.is_member(o.tenant_id)));
create policy mo_read on public.market_orders for select to authenticated using (customer_id = auth.uid() or app.is_member(tenant_id));
create policy mol_read on public.market_order_lines for select to authenticated
  using (app.is_member(tenant_id) or exists (select 1 from public.market_orders o where o.id = order_id and o.customer_id = auth.uid()));
create policy mr_read on public.market_reservations for select to authenticated using (app.is_member(tenant_id));
-- A prescription is visible to its customer, and to a pharmacist only once shared with their pharmacy.
create policy rx_customer on public.market_prescriptions for select to authenticated using (customer_id = auth.uid());
create policy rx_customer_insert on public.market_prescriptions for insert to authenticated
  with check (customer_id = auth.uid() and state = 'private' and shared_order is null);
create policy rx_pharmacist on public.market_prescriptions for select to authenticated
  using (state in ('shared', 'accepted', 'rejected') and shared_tenant is not null and app.has_role(shared_tenant, array['pharmacist', 'owner']));
create policy mp_read on public.market_payments for select to authenticated
  using (app.is_member(tenant_id) or exists (select 1 from public.market_orders o where o.id = order_id and o.customer_id = auth.uid()));

grant select, insert, update on public.market_customers to authenticated;
grant select on public.market_orders, public.market_order_lines, public.market_reservations, public.market_payments, public.market_refund_reconciliation to authenticated;
grant select, insert on public.market_prescriptions to authenticated;
grant execute on function public.market_search(text, double precision, double precision, int) to anon, authenticated;
grant execute on function public.market_place_order(uuid, jsonb, text), public.market_share_prescription(uuid, uuid, text),
  public.market_withdraw_prescription(uuid), public.market_quote(uuid, boolean, text, jsonb), public.market_accept_quote(uuid),
  public.market_pharmacy_update(uuid, text), public.market_cancel(uuid, text) to authenticated;
