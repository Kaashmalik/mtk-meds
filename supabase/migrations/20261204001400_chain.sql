-- MTK Meds · Chain features (Phase 6): branch stock requests approved by head
-- office (the owner), and replenishment data from recent sales.

create table public.stock_requests (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenants (id),
  to_branch       uuid not null,               -- the branch that needs stock
  from_branch     uuid not null,               -- the branch asked to send it
  status          text not null default 'requested' check (status in ('requested', 'approved', 'rejected', 'fulfilled')),
  lines           jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 50),
  note            text check (length(note) <= 300),
  requested_by    uuid not null,
  decided_by      uuid,
  decided_at      timestamptz,
  decision_note   text,
  transfer_id     uuid references public.transfers (id),
  created_at      timestamptz not null default now(),
  check (to_branch <> from_branch),
  foreign key (tenant_id, to_branch) references public.branches (tenant_id, id),
  foreign key (tenant_id, from_branch) references public.branches (tenant_id, id)
);

/** A branch asks for stock: [{ packId, qty }] in base units. */
create or replace function public.request_stock(p_to uuid, p_from uuid, p_lines jsonb, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_tenant uuid; v_id uuid;
begin
  select tenant_id into v_tenant from public.branches where id = p_to;
  if v_tenant is null or not app.has_role(v_tenant, array['owner', 'pharmacist', 'buyer']) then
    raise exception 'only the owner, pharmacist or buyer can request stock' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.branches where id = p_from and tenant_id = v_tenant) then raise exception 'choose a branch of this pharmacy'; end if;
  if exists (select 1 from jsonb_array_elements(p_lines) l where coalesce((l->>'qty')::bigint, 0) <= 0
             or not exists (select 1 from public.trade_packs p where p.id = (l->>'packId')::uuid)) then
    raise exception 'each line needs a known pack and a positive quantity';
  end if;
  insert into public.stock_requests (tenant_id, to_branch, from_branch, lines, note, requested_by)
  values (v_tenant, p_to, p_from, p_lines, nullif(trim(coalesce(p_note, '')), ''), auth.uid()) returning id into v_id;
  return v_id;
end $$;

/** Head office (the owner) approves or rejects; the requester can never approve their own request. */
create or replace function public.decide_stock_request(p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.stock_requests%rowtype;
begin
  select * into r from public.stock_requests where id = p_id for update;
  if not found or not app.has_role(r.tenant_id, array['owner']) then
    raise exception 'head office (the owner) decides stock requests' using errcode = 'insufficient_privilege';
  end if;
  if r.requested_by = auth.uid() then raise exception 'you cannot approve your own request' using errcode = 'insufficient_privilege'; end if;
  if r.status <> 'requested' then raise exception 'request is already %', r.status; end if;
  update public.stock_requests set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decided_at = now(), decision_note = nullif(trim(coalesce(p_note, '')), '') where id = p_id;
end $$;

/** Link the dispatched transfer to an approved request (the sending branch picks the batches, FEFO). */
create or replace function public.fulfil_stock_request(p_id uuid, p_transfer uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.stock_requests%rowtype; t public.transfers%rowtype;
begin
  select * into r from public.stock_requests where id = p_id for update;
  select * into t from public.transfers where id = p_transfer;
  if not found or r.tenant_id is distinct from t.tenant_id or not app.has_role(r.tenant_id, array['owner', 'pharmacist', 'buyer']) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if r.status <> 'approved' then raise exception 'only an approved request can be fulfilled'; end if;
  if t.from_branch <> r.from_branch or t.to_branch <> r.to_branch then raise exception 'the transfer is between different branches'; end if;
  update public.stock_requests set status = 'fulfilled', transfer_id = p_transfer where id = p_id;
end $$;

/**
 * Replenishment inputs per branch and pack: on hand (eligible, unexpired) and
 * units sold in the last 28 days. The rule itself lives in the domain package.
 */
create or replace view public.replenishment_inputs with (security_invoker = true) as
  select o.tenant_id, o.branch_id, o.pack_id, p.brand, i.strength,
         coalesce((select sum(b.on_hand) from public.lot_balances b
                    where b.branch_id = o.branch_id and b.pack_id = o.pack_id and b.status = 'eligible' and b.expiry >= current_date), 0)::bigint as on_hand,
         coalesce((select -sum(m.qty_delta) from public.stock_movements m join public.lots l on l.id = m.lot_id
                    where l.branch_id = o.branch_id and l.pack_id = o.pack_id and m.reason = 'sale' and m.created_at > now() - interval '28 days'), 0)::bigint as sold_28d
    from public.offers o
    join public.trade_packs p on p.id = o.pack_id
    join public.medicine_identities i on i.id = p.identity_id
   where i.schedule_class is null;

alter table public.stock_requests enable row level security;
create policy stock_requests_read on public.stock_requests for select to authenticated using (app.is_member(tenant_id));
grant select on public.stock_requests, public.replenishment_inputs to authenticated;
grant execute on function public.request_stock(uuid, uuid, jsonb, text), public.decide_stock_request(uuid, boolean, text),
  public.fulfil_stock_request(uuid, uuid) to authenticated;
