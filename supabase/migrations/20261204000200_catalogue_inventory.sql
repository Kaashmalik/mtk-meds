-- MTK Meds · Catalogue and inventory (Catalog §2; Master §3, §4; D-09)
-- Shared catalogue (identity, trade pack) is global; offers, lots and movements are per tenant.
-- Stock is an APPEND-ONLY movement ledger; balances are derived, never overwritten.

create table public.medicine_identities (
  id              uuid primary key default gen_random_uuid(),
  ingredients     text[] not null check (cardinality(ingredients) > 0),
  strength        text not null,
  form            text not null,
  schedule_class  text,                       -- non-null => blocked until Module 17 (D-18)
  created_at      timestamptz not null default now()
);

create table public.trade_packs (
  id                  uuid primary key default gen_random_uuid(),
  identity_id         uuid not null references public.medicine_identities (id),
  brand               text not null,
  manufacturer        text not null,
  conversion          jsonb not null,           -- PackConversion (packages/domain/units.ts)
  conversion_version  integer not null default 1 check (conversion_version > 0),
  codes               text[] not null default '{}',  -- GTINs/local codes, text keeps leading zeros
  aliases             text[] not null default '{}',
  source_ref          text not null,             -- rights-ledger entry (Catalog §1)
  created_at          timestamptz not null default now()
);
create index trade_packs_codes_idx on public.trade_packs using gin (codes);

create table public.lasa_entries (
  name     text primary key check (name = lower(name)),
  display  text not null check (lower(display) = name),
  grp      text not null
);

create table public.offers (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null references public.tenants (id),
  branch_id         uuid not null,
  pack_id           uuid not null references public.trade_packs (id),
  pack_price_paisa  bigint not null check (pack_price_paisa >= 0),
  active            boolean not null default true,
  updated_at        timestamptz not null default now(),
  unique (branch_id, pack_id),
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id)
);

create table public.lots (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants (id),
  branch_id        uuid not null,
  pack_id          uuid not null references public.trade_packs (id),
  batch            text not null,
  expiry           date not null,
  status           text not null default 'eligible' check (status in ('eligible', 'quarantined', 'recalled', 'hold')),
  unit_cost_paisa  bigint check (unit_cost_paisa >= 0),
  created_at       timestamptz not null default now(),
  unique (branch_id, pack_id, batch),
  unique (tenant_id, id),
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id)
);

create table public.stock_movements (
  id          bigint generated always as identity primary key,
  tenant_id   uuid not null,
  lot_id      uuid not null,
  qty_delta   bigint not null check (qty_delta <> 0),   -- base units (e.g. tablets)
  reason      text not null check (reason in (
                'receipt', 'sale', 'return_quarantine', 'count_adjust',
                'transfer_out', 'transfer_in', 'deficit_reconcile', 'write_off', 'supplier_return')),
  op_id       uuid,                                    -- source operation, if any
  note        text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  foreign key (tenant_id, lot_id) references public.lots (tenant_id, id)
);
create index stock_movements_lot_idx on public.stock_movements (lot_id);

create or replace function app.forbid_mutation() returns trigger language plpgsql as $$
begin
  raise exception '% is append-only: record a compensating entry instead', tg_table_name
    using errcode = 'check_violation';
end $$;

create trigger stock_movements_append_only
  before update or delete on public.stock_movements
  for each row execute function app.forbid_mutation();

create view public.lot_balances with (security_invoker = true) as
  select l.id as lot_id, l.tenant_id, l.branch_id, l.pack_id, l.batch, l.expiry, l.status,
         coalesce(sum(m.qty_delta), 0)::bigint as on_hand
  from public.lots l
  left join public.stock_movements m on m.lot_id = l.id
  group by l.id;

-- ---------------------------------------------------------------- RLS
alter table public.medicine_identities enable row level security;
alter table public.trade_packs         enable row level security;
alter table public.lasa_entries        enable row level security;
alter table public.offers              enable row level security;
alter table public.lots                enable row level security;
alter table public.stock_movements     enable row level security;

create policy identities_read on public.medicine_identities for select to authenticated using (true);
create policy identities_steward on public.medicine_identities for all to authenticated
  using (app.is_platform_admin(array['catalogue_steward'])) with check (app.is_platform_admin(array['catalogue_steward']));
create policy packs_read on public.trade_packs for select to authenticated using (true);
create policy packs_steward on public.trade_packs for all to authenticated
  using (app.is_platform_admin(array['catalogue_steward'])) with check (app.is_platform_admin(array['catalogue_steward']));
create policy lasa_read on public.lasa_entries for select to authenticated using (true);
create policy lasa_steward on public.lasa_entries for all to authenticated
  using (app.is_platform_admin(array['catalogue_steward'])) with check (app.is_platform_admin(array['catalogue_steward']));

create policy offers_read on public.offers for select to authenticated using (app.is_member(tenant_id));
create policy offers_write on public.offers for all to authenticated
  using (app.has_role(tenant_id, array['owner', 'buyer'])) with check (app.has_role(tenant_id, array['owner', 'buyer']));

create policy lots_read on public.lots for select to authenticated using (app.is_member(tenant_id));
create policy lots_write on public.lots for insert to authenticated
  with check (app.has_role(tenant_id, array['owner', 'buyer', 'pharmacist']));
create policy lots_status on public.lots for update to authenticated
  using (app.has_role(tenant_id, array['owner', 'pharmacist'])) with check (app.has_role(tenant_id, array['owner', 'pharmacist']));

create policy movements_read on public.stock_movements for select to authenticated using (app.is_member(tenant_id));
create policy movements_insert on public.stock_movements for insert to authenticated
  with check (app.has_role(tenant_id, array['owner', 'buyer', 'pharmacist']));

grant select on public.medicine_identities, public.trade_packs, public.lasa_entries, public.lot_balances to authenticated;
grant insert, update, delete on public.medicine_identities, public.trade_packs, public.lasa_entries to authenticated;
grant select, insert, update, delete on public.offers to authenticated;
grant select, insert, update on public.lots to authenticated;
grant select, insert on public.stock_movements to authenticated;
