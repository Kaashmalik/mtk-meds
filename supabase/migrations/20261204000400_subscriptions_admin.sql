-- MTK Meds · Plans, subscriptions, notifications, audit and two-person approvals
-- (Master §6; D-19, D-20, D-21). State rules mirror packages/domain/src/subscription.ts.

create table public.plans (
  id                        text not null,
  version                   integer not null default 1 check (version > 0),
  name                      text not null,
  price_paisa               bigint not null check (price_paisa >= 0),
  cycle                     text not null check (cycle in ('monthly', 'quarterly', 'yearly')),
  trial_days                integer not null default 14 check (trial_days >= 0),
  grace_days                integer not null default 7 check (grace_days between 0 and 60),
  restricted_to_cancel_days integer not null default 60 check (restricted_to_cancel_days > 0),
  expiring_window_days      integer not null default 14 check (expiring_window_days >= 0),
  limits                    jsonb not null default '{}',
  entitlements              jsonb not null default '{}',
  active                    boolean not null default true,
  created_at                timestamptz not null default now(),
  primary key (id, version)
);

create table public.subscriptions (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null unique references public.tenants (id),
  plan_id       text not null,
  plan_version  integer not null,
  period_end    date not null,
  is_trial      boolean not null default true,
  auto_renew    boolean not null default false,
  manual_state  text check (manual_state in ('suspended', 'cancelled', 'archived')),
  state         text not null default 'trial',
  custom_price_paisa bigint check (custom_price_paisa >= 0),
  updated_at    timestamptz not null default now(),
  foreign key (plan_id, plan_version) references public.plans (id, version)
);

create table public.subscription_payments (
  id               uuid primary key default gen_random_uuid(),
  subscription_id  uuid not null references public.subscriptions (id),
  amount_paisa     bigint not null check (amount_paisa > 0),
  method           text not null check (method in ('bank_transfer', 'raast', 'cash', 'provider')),
  reference        text not null,
  proof_path       text,
  days_added       integer not null check (days_added > 0),
  recorded_by      uuid not null default auth.uid(),
  created_at       timestamptz not null default now(),
  unique (method, reference)
);

create table public.notification_log (
  key        text primary key,          -- `${subscription}:${period_end}:${stage}` dedup key
  tenant_id  uuid not null,
  stage      text not null,
  template   text not null,
  channels   text[] not null,
  sent_at    timestamptz not null default now()
);

create table public.admin_audit_log (
  id          bigint generated always as identity primary key,
  actor       uuid,                      -- null = system job
  action      text not null,
  tenant_id   uuid,
  reason      text not null check (length(trim(reason)) >= 3),
  before      jsonb,
  after       jsonb,
  created_at  timestamptz not null default now()
);
create trigger admin_audit_append_only before update or delete on public.admin_audit_log
  for each row execute function app.forbid_mutation();

-- Two-person rule (Master §6 guardrail 1)
create table public.approval_requests (
  id            uuid primary key default gen_random_uuid(),
  action        text not null check (action in (
                  'tenant.delete', 'tenant.bulk_export', 'plan.price_change', 'subscription.custom_price',
                  'subscription.comp_period', 'subscription.suspend', 'config.global_change',
                  'support.break_glass', 'safety.recall_broadcast')),
  tenant_id     uuid,
  payload       jsonb not null,
  reason        text not null check (length(trim(reason)) >= 3),
  requested_by  uuid not null default auth.uid(),
  approved_by   uuid,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'executed')),
  created_at    timestamptz not null default now(),
  decided_at    timestamptz,
  check (approved_by is null or approved_by <> requested_by)
);

-- ---------------------------------------------------------------- state evaluation
create or replace function app.subscription_state(
  p_period_end date, p_is_trial boolean, p_manual text, p_today date,
  p_expiring int default 14, p_grace int default 7, p_cancel int default 60)
returns text language sql immutable as $$
  select case
    when p_manual is not null then p_manual
    when p_today <= p_period_end then
      case when p_is_trial then 'trial'
           when p_period_end - p_today <= p_expiring then 'expiring'
           else 'active' end
    when p_today - p_period_end <= p_grace then 'grace'
    when p_today - p_period_end <= p_grace + p_cancel then 'restricted'
    else 'cancelled' end;
$$;

create or replace function app.pakistan_today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Karachi')::date;
$$;

/**
 * Daily job (schedule with pg_cron at 00:05 PKT = 19:05 UTC):
 *   select cron.schedule('subscription-states', '5 19 * * *', $$select app.run_subscription_job()$$);
 * Idempotent: only rows whose state actually changes are updated and audited.
 */
create or replace function app.run_subscription_job(p_today date default app.pakistan_today())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_changed integer := 0;
  r record;
begin
  for r in
    select s.id, s.tenant_id, s.state as old_state,
           app.subscription_state(s.period_end, s.is_trial, s.manual_state, p_today,
                                  p.expiring_window_days, p.grace_days, p.restricted_to_cancel_days) as new_state
    from public.subscriptions s
    join public.plans p on p.id = s.plan_id and p.version = s.plan_version
    for update of s
  loop
    continue when r.new_state = r.old_state;
    update public.subscriptions set state = r.new_state, updated_at = now() where id = r.id;
    insert into public.admin_audit_log (actor, action, tenant_id, reason, before, after)
    values (null, 'subscription.state_change', r.tenant_id, 'automatic daily evaluation',
            jsonb_build_object('state', r.old_state), jsonb_build_object('state', r.new_state));
    v_changed := v_changed + 1;
  end loop;
  return v_changed;
end $$;

/** Record a manual payment and extend coverage (mirrors domain applyPayment). */
create or replace function public.record_subscription_payment(
  p_subscription uuid, p_amount bigint, p_method text, p_reference text, p_days int, p_proof text default null)
returns date language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions%rowtype;
  v_today date := app.pakistan_today();
  v_state text;
  v_new_end date;
begin
  if not app.is_platform_admin(array['billing']) then
    raise exception 'only billing admins can record payments' using errcode = 'insufficient_privilege';
  end if;
  select * into s from public.subscriptions where id = p_subscription for update;
  if not found then raise exception 'subscription not found'; end if;
  if s.manual_state in ('suspended', 'archived') then
    raise exception 'subscription is %; a super admin must reactivate it first', s.manual_state;
  end if;
  v_state := app.subscription_state(s.period_end, s.is_trial, s.manual_state, v_today);
  v_new_end := case when v_state in ('restricted', 'cancelled') then v_today - 1 else s.period_end end + p_days;

  insert into public.subscription_payments (subscription_id, amount_paisa, method, reference, proof_path, days_added)
  values (p_subscription, p_amount, p_method, p_reference, p_proof, p_days);
  update public.subscriptions
     set period_end = v_new_end, is_trial = false, manual_state = null,
         state = app.subscription_state(v_new_end, false, null, v_today), updated_at = now()
   where id = p_subscription;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, before, after)
  values (auth.uid(), 'subscription.payment', s.tenant_id, 'payment ' || p_method || ' ' || p_reference,
          jsonb_build_object('period_end', s.period_end, 'state', s.state),
          jsonb_build_object('period_end', v_new_end));
  return v_new_end;
end $$;

/** Approve a pending two-person request; the requester can never approve their own. */
create or replace function public.approve_request(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.approval_requests%rowtype;
begin
  if not app.is_platform_admin(array['super_admin']) then
    raise exception 'only super admins approve' using errcode = 'insufficient_privilege';
  end if;
  select * into r from public.approval_requests where id = p_request for update;
  if r.status <> 'pending' then raise exception 'request is already %', r.status; end if;
  if r.requested_by = auth.uid() then
    raise exception 'two-person rule: you cannot approve your own request' using errcode = 'insufficient_privilege';
  end if;
  update public.approval_requests set status = 'approved', approved_by = auth.uid(), decided_at = now() where id = p_request;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, after)
  values (auth.uid(), 'approval.' || r.action, r.tenant_id, r.reason, r.payload);
end $$;

-- ---------------------------------------------------------------- RLS
alter table public.plans                 enable row level security;
alter table public.subscriptions         enable row level security;
alter table public.subscription_payments enable row level security;
alter table public.notification_log      enable row level security;
alter table public.admin_audit_log       enable row level security;
alter table public.approval_requests     enable row level security;

create policy plans_read on public.plans for select to authenticated using (true);
create policy plans_admin on public.plans for all to authenticated
  using (app.is_platform_admin(array['super_admin'])) with check (app.is_platform_admin(array['super_admin']));

create policy subs_read on public.subscriptions for select to authenticated
  using (app.has_role(tenant_id, array['owner']) or app.is_platform_admin(array['billing', 'support', 'auditor']));
create policy subs_billing on public.subscriptions for update to authenticated
  using (app.is_platform_admin(array['billing'])) with check (app.is_platform_admin(array['billing']));
create policy subs_create on public.subscriptions for insert to authenticated
  with check (app.is_platform_admin(array['billing', 'support']));

create policy payments_read on public.subscription_payments for select to authenticated
  using (app.is_platform_admin(array['billing', 'auditor'])
         or exists (select 1 from public.subscriptions s where s.id = subscription_id and app.has_role(s.tenant_id, array['owner'])));

create policy notif_read on public.notification_log for select to authenticated
  using (app.has_role(tenant_id, array['owner']) or app.is_platform_admin(array['billing', 'support', 'auditor']));

create policy audit_read on public.admin_audit_log for select to authenticated
  using (app.is_platform_admin(array['auditor']));
create policy audit_insert on public.admin_audit_log for insert to authenticated
  with check (app.is_platform_admin() and actor = auth.uid());

create policy approvals_read on public.approval_requests for select to authenticated
  using (app.is_platform_admin());
create policy approvals_create on public.approval_requests for insert to authenticated
  with check (app.is_platform_admin() and requested_by = auth.uid() and approved_by is null and status = 'pending');

grant select, insert, update, delete on public.plans to authenticated;
grant select, insert, update on public.subscriptions to authenticated;
grant select on public.subscription_payments, public.notification_log to authenticated;
grant select, insert on public.admin_audit_log, public.approval_requests to authenticated;
grant execute on function public.record_subscription_payment(uuid, bigint, text, text, int, text), public.approve_request(uuid) to authenticated;
grant execute on function app.subscription_state(date, boolean, text, date, int, int, int) to authenticated;

-- Seed the D-21 default plans (prices are Master §5 experiments, editable by super admin).
insert into public.plans (id, version, name, price_paisa, cycle, limits, entitlements) values
  ('core', 1, 'Core', 400000, 'monthly', '{"branches":1,"registers":1,"users":5}', '{"owner_mobile":false}'),
  ('professional', 1, 'Professional', 800000, 'monthly', '{"branches":1,"registers":2,"users":15}', '{"owner_mobile":true}'),
  ('chain', 1, 'Chain', 2200000, 'monthly', '{"branches":3,"registers":6,"users":50}', '{"owner_mobile":true,"transfers":true}');
