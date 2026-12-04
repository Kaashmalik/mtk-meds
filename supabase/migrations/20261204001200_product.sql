-- MTK Meds · Billing and product (Phase 4 part 5).
-- Branch transfers with shortage handling, alias review, khata reminders,
-- verified payment-provider webhooks and the one-day onboarding checklist.

-- ---------------------------------------------------------------- branch limit
create or replace function app.enforce_branch_limit() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_limit integer; v_used integer;
begin
  if current_setting('role', true) is distinct from 'authenticated' then return new; end if;
  select (p.limits->>'branches')::int into v_limit
    from public.subscriptions s join public.plans p on p.id = s.plan_id and p.version = s.plan_version where s.tenant_id = new.tenant_id;
  if coalesce(app.tenant_subscription_state(new.tenant_id), 'missing') not in ('trial', 'active', 'expiring') then
    raise exception 'branches cannot be added while the subscription is %', coalesce(app.tenant_subscription_state(new.tenant_id), 'missing');
  end if;
  select count(*) into v_used from public.branches where tenant_id = new.tenant_id;
  if v_limit is not null and v_used >= v_limit then
    raise exception 'your plan allows % branch(es); upgrade to add more', v_limit;
  end if;
  return new;
end $$;
create trigger branches_plan_limit before insert on public.branches for each row execute function app.enforce_branch_limit();

-- ---------------------------------------------------------------- transfers
create table public.transfers (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references public.tenants (id),
  from_branch    uuid not null,
  to_branch      uuid not null,
  status         text not null default 'in_transit' check (status in ('in_transit', 'received', 'received_short')),
  note           text,
  dispatched_by  uuid not null,
  dispatched_at  timestamptz not null default now(),
  received_by    uuid,
  received_at    timestamptz,
  check (from_branch <> to_branch),
  foreign key (tenant_id, from_branch) references public.branches (tenant_id, id),
  foreign key (tenant_id, to_branch) references public.branches (tenant_id, id)
);

create table public.transfer_lines (
  id              bigint generated always as identity primary key,
  transfer_id     uuid not null references public.transfers (id),
  tenant_id       uuid not null,
  source_lot_id   uuid not null references public.lots (id),
  dest_lot_id     uuid references public.lots (id),
  qty_sent        bigint not null check (qty_sent > 0),
  qty_received    bigint check (qty_received >= 0 and qty_received <= qty_sent),
  shortage_reason text
);

/**
 * Dispatch: stock leaves the source branch at once (transfer_out) and is "in
 * transit" until the destination counts it in. Only eligible, unexpired lots with
 * enough stock can be sent.
 */
create or replace function public.dispatch_transfer(p_from uuid, p_to uuid, p_lines jsonb, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid;
  v_id uuid;
  l jsonb;
  v_lot record;
  v_qty bigint;
begin
  select tenant_id into v_tenant from public.branches where id = p_from;
  if v_tenant is null or not app.has_role(v_tenant, array['owner', 'pharmacist', 'buyer']) then
    raise exception 'only the owner, pharmacist or buyer can send stock' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.branches where id = p_to and tenant_id = v_tenant) or p_to = p_from then
    raise exception 'choose another branch of this pharmacy';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'add at least one batch'; end if;
  insert into public.transfers (tenant_id, from_branch, to_branch, note, dispatched_by)
  values (v_tenant, p_from, p_to, nullif(trim(coalesce(p_note, '')), ''), auth.uid()) returning id into v_id;
  for l in select * from jsonb_array_elements(p_lines) loop
    v_qty := (l->>'qty')::bigint;
    if v_qty is null or v_qty <= 0 then raise exception 'quantities must be whole positive base units'; end if;
    select b.lot_id, b.on_hand, b.status, b.expiry into v_lot
      from public.lot_balances b where b.lot_id = (l->>'lotId')::uuid and b.branch_id = p_from and b.tenant_id = v_tenant;
    if not found then raise exception 'batch not found in the sending branch'; end if;
    perform 1 from public.lots where id = v_lot.lot_id for update;
    if v_lot.status <> 'eligible' then raise exception 'batch is % and cannot be sent', v_lot.status; end if;
    if v_lot.expiry < app.pakistan_today() then raise exception 'expired stock cannot be sent'; end if;
    if v_lot.on_hand < v_qty then raise exception 'only % in stock for that batch', v_lot.on_hand; end if;
    insert into public.transfer_lines (transfer_id, tenant_id, source_lot_id, qty_sent) values (v_id, v_tenant, v_lot.lot_id, v_qty);
    insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason, note, created_by)
    values (v_tenant, v_lot.lot_id, -v_qty, 'transfer_out', 'transfer ' || v_id, auth.uid());
  end loop;
  return v_id;
end $$;

/**
 * Receive: the destination counts what arrived. Received stock goes into the
 * same batch at the destination (created if new); any shortage needs a reason
 * and is recorded on the line (never silently written off). Over-receipt is refused.
 */
create or replace function public.receive_transfer(p_transfer uuid, p_lines jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  t public.transfers%rowtype;
  tl public.transfer_lines%rowtype;
  src public.lots%rowtype;
  v_got bigint;
  v_reason text;
  v_dest uuid;
  v_short boolean := false;
begin
  select * into t from public.transfers where id = p_transfer for update;
  if not found or not app.has_role(t.tenant_id, array['owner', 'pharmacist', 'buyer']) then
    raise exception 'only the owner, pharmacist or buyer can receive stock' using errcode = 'insufficient_privilege';
  end if;
  if t.status <> 'in_transit' then raise exception 'transfer already %', t.status; end if;
  for tl in select * from public.transfer_lines where transfer_id = t.id order by id for update loop
    select (x->>'qtyReceived')::bigint, nullif(trim(coalesce(x->>'reason', '')), '') into v_got, v_reason
      from jsonb_array_elements(p_lines) x where (x->>'lineId')::bigint = tl.id;
    if v_got is null then raise exception 'count every line (line % missing)', tl.id; end if;
    if v_got < 0 or v_got > tl.qty_sent then raise exception 'received quantity must be between 0 and %', tl.qty_sent; end if;
    if v_got < tl.qty_sent and (v_reason is null or length(v_reason) < 3) then
      raise exception 'give a reason for the shortage on line %', tl.id;
    end if;
    select * into src from public.lots where id = tl.source_lot_id;
    insert into public.lots (tenant_id, branch_id, pack_id, batch, expiry, status, unit_cost_paisa)
    values (t.tenant_id, t.to_branch, src.pack_id, src.batch, src.expiry, 'eligible', src.unit_cost_paisa)
    on conflict (branch_id, pack_id, batch) do update set expiry = excluded.expiry
    returning id into v_dest;
    -- The destination sells it at its own price; copy the sender's price if it has none yet.
    insert into public.offers (tenant_id, branch_id, pack_id, pack_price_paisa)
    select o.tenant_id, t.to_branch, o.pack_id, o.pack_price_paisa from public.offers o
     where o.branch_id = t.from_branch and o.pack_id = src.pack_id
    on conflict do nothing;
    if v_got > 0 then
      insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason, note, created_by)
      values (t.tenant_id, v_dest, v_got, 'transfer_in', 'transfer ' || t.id, auth.uid());
    end if;
    update public.transfer_lines set dest_lot_id = v_dest, qty_received = v_got,
           shortage_reason = case when v_got < tl.qty_sent then v_reason end where id = tl.id;
    v_short := v_short or v_got < tl.qty_sent;
  end loop;
  update public.transfers set status = case when v_short then 'received_short' else 'received' end,
         received_by = auth.uid(), received_at = now() where id = t.id;
  return case when v_short then 'received_short' else 'received' end;
end $$;

/** Reconciliation: for every transfer, sent = received + short, and movements match the lines. */
create or replace view public.transfer_reconciliation with (security_invoker = true) as
  select t.id as transfer_id, t.tenant_id, t.status,
         sum(l.qty_sent)::bigint as sent,
         coalesce(sum(l.qty_received), 0)::bigint as received,
         coalesce(sum(l.qty_sent - l.qty_received) filter (where l.qty_received is not null), 0)::bigint as short,
         (select coalesce(-sum(m.qty_delta), 0) from public.stock_movements m where m.reason = 'transfer_out' and m.note = 'transfer ' || t.id)::bigint as moved_out,
         (select coalesce(sum(m.qty_delta), 0) from public.stock_movements m where m.reason = 'transfer_in' and m.note = 'transfer ' || t.id)::bigint as moved_in
    from public.transfers t join public.transfer_lines l on l.transfer_id = t.id
   group by t.id;

-- ---------------------------------------------------------------- alias review (Roman Urdu / phonetic)
create table public.alias_suggestions (
  id           bigint generated always as identity primary key,
  tenant_id    uuid not null,
  pack_id      uuid not null references public.trade_packs (id),
  alias        text not null check (alias ~ '^[a-z0-9 ]{2,40}$'),
  suggested_by uuid,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by   uuid,
  decided_at   timestamptz,
  created_at   timestamptz not null default now(),
  unique (pack_id, alias)
);

/** A till suggests "people call this pack X". Only lowercase Latin letters, digits and spaces. */
create or replace function public.suggest_alias(p_pack uuid, p_alias text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_tenant uuid; v_alias text := lower(regexp_replace(trim(coalesce(p_alias, '')), '\s+', ' ', 'g'));
begin
  select m.tenant_id into v_tenant from public.memberships m where m.user_id = auth.uid() and m.active limit 1;
  if v_tenant is null then raise exception 'members only' using errcode = 'insufficient_privilege'; end if;
  if exists (select 1 from public.trade_packs where id = p_pack and (v_alias = any (aliases) or lower(brand) = v_alias)) then return; end if;
  insert into public.alias_suggestions (tenant_id, pack_id, alias, suggested_by) values (v_tenant, p_pack, v_alias, auth.uid())
  on conflict (pack_id, alias) do nothing;
end $$;

/** Catalogue steward approves (adds the alias for everyone) or rejects. */
create or replace function public.review_alias(p_id bigint, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.alias_suggestions%rowtype;
begin
  if not app.is_platform_admin(array['catalogue_steward', 'super_admin']) then
    raise exception 'catalogue stewards only' using errcode = 'insufficient_privilege';
  end if;
  select * into a from public.alias_suggestions where id = p_id for update;
  if a.status <> 'pending' then raise exception 'already %', a.status; end if;
  update public.alias_suggestions set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decided_at = now() where id = p_id;
  if p_approve then
    update public.trade_packs set aliases = array_append(aliases, a.alias) where id = a.pack_id and not (a.alias = any (aliases));
  end if;
  insert into public.admin_audit_log (actor, action, reason, after)
  values (auth.uid(), case when p_approve then 'catalogue.alias_approved' else 'catalogue.alias_rejected' end, 'alias review',
          jsonb_build_object('pack', a.pack_id, 'alias', a.alias));
end $$;

-- ---------------------------------------------------------------- khata reminders (no medicine names)
create table public.khata_reminders (
  id             bigint generated always as identity primary key,
  tenant_id      uuid not null,
  customer_id    uuid not null,
  balance_paisa  bigint not null,
  channel        text not null check (channel in ('sms', 'in_app')),
  sent_by        uuid,
  sent_at        timestamptz not null default now()
);
create index khata_reminders_recent on public.khata_reminders (tenant_id, customer_id, sent_at desc);

-- ---------------------------------------------------------------- payment provider webhooks
create table public.payment_events (
  provider     text not null,
  event_id     text not null,
  tenant_id    uuid,
  kind         text not null,
  amount_paisa bigint,
  reference    text,
  payload_hash text not null,
  received_at  timestamptz not null default now(),
  primary key (provider, event_id)
);

-- ---------------------------------------------------------------- onboarding ("go live in one day")
create or replace function public.onboarding_status(p_tenant uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.has_role(p_tenant, array['owner']) and not app.is_platform_admin(array['support', 'super_admin', 'verification']) then
    raise exception 'owner only' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object(
    'licenceVerified', (select licence_verified_at is not null and licence_valid_until >= app.pakistan_today() from public.tenants where id = p_tenant),
    'branch', exists (select 1 from public.branches where tenant_id = p_tenant),
    'till', exists (select 1 from public.devices where tenant_id = p_tenant and revoked_at is null),
    'tillOnline', exists (select 1 from public.devices where tenant_id = p_tenant and revoked_at is null and last_seen_at > now() - interval '1 day'),
    'pharmacist', exists (select 1 from public.memberships where tenant_id = p_tenant and role = 'pharmacist' and active),
    'cashier', exists (select 1 from public.memberships where tenant_id = p_tenant and role = 'cashier' and active),
    'prices', exists (select 1 from public.offers where tenant_id = p_tenant),
    'openingStock', exists (select 1 from public.stock_movements where tenant_id = p_tenant and reason in ('receipt', 'count_adjust')),
    'firstSale', exists (select 1 from public.sales where tenant_id = p_tenant),
    'firstSync', exists (select 1 from public.operations where tenant_id = p_tenant),
    'shiftClosed', exists (select 1 from public.shift_closes where tenant_id = p_tenant));
end $$;

-- ---------------------------------------------------------------- RLS and grants
alter table public.transfers         enable row level security;
alter table public.transfer_lines    enable row level security;
alter table public.alias_suggestions enable row level security;
alter table public.khata_reminders   enable row level security;
alter table public.payment_events    enable row level security;

create policy transfers_read on public.transfers for select to authenticated using (app.is_member(tenant_id));
create policy transfer_lines_read on public.transfer_lines for select to authenticated using (app.is_member(tenant_id));
create policy aliases_read on public.alias_suggestions for select to authenticated
  using (app.is_member(tenant_id) or app.is_platform_admin(array['catalogue_steward', 'super_admin']));
create policy reminders_read on public.khata_reminders for select to authenticated using (app.has_role(tenant_id, array['owner', 'pharmacist']));
create policy reminders_insert on public.khata_reminders for insert to authenticated
  with check (app.has_role(tenant_id, array['owner', 'pharmacist']) and sent_by = auth.uid());
-- payment_events: no policies; written by the verified webhook handler only (trusted server).

grant select on public.transfers, public.transfer_lines, public.alias_suggestions, public.transfer_reconciliation to authenticated;
grant select, insert on public.khata_reminders to authenticated;
grant execute on function public.dispatch_transfer(uuid, uuid, jsonb, text), public.receive_transfer(uuid, jsonb),
  public.suggest_alias(uuid, text), public.review_alias(bigint, boolean), public.onboarding_status(uuid) to authenticated;
