-- MTK Meds · Subscription billing (Phase 4 part 4; Master §6, D-20, D-21).
-- Plan limits enforced in the database, plan changes, invoices, credit notes,
-- receipts, bilingual notice templates and the billing summary.

-- ---------------------------------------------------------------- live subscription state
/** Current state computed from dates (the stored state column is only a cache updated daily). */
create or replace function app.tenant_subscription_state(p_tenant uuid)
returns text language sql stable security definer set search_path = '' as $$
  select app.subscription_state(s.period_end, s.is_trial, s.manual_state, app.pakistan_today(),
                                p.expiring_window_days, p.grace_days, p.restricted_to_cancel_days)
    from public.subscriptions s join public.plans p on p.id = s.plan_id and p.version = s.plan_version
   where s.tenant_id = p_tenant;
$$;

-- ---------------------------------------------------------------- plan limits (registers, users)
/**
 * Pharmacy users adding tills or staff must be within the plan's limits and in a
 * state that allows growth (trial/active/expiring; not grace or later). Admins and
 * trusted jobs (not the `authenticated` role) are not limited here.
 */
create or replace function app.enforce_plan_limits() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_limit integer;
  v_used integer;
  v_state text;
  v_key text := case tg_table_name when 'devices' then 'registers' else 'users' end;
begin
  if current_setting('role', true) is distinct from 'authenticated' then return new; end if;
  if tg_op = 'UPDATE' then
    -- Only re-activating a staff account counts against the limit (devices are never updated here).
    if not (to_jsonb(new)->>'active' = 'true' and to_jsonb(old)->>'active' = 'false') then return new; end if;
  end if;
  select (p.limits->>v_key)::int into v_limit
    from public.subscriptions s join public.plans p on p.id = s.plan_id and p.version = s.plan_version
   where s.tenant_id = new.tenant_id;
  v_state := app.tenant_subscription_state(new.tenant_id);
  if v_state is null or v_state not in ('trial', 'active', 'expiring') then
    raise exception 'new % cannot be added while the subscription is %', case v_key when 'registers' then 'tills' else 'staff' end, coalesce(v_state, 'missing');
  end if;
  if v_limit is not null then
    if tg_table_name = 'devices' then
      select count(*) into v_used from public.devices where tenant_id = new.tenant_id and revoked_at is null;
    else
      select count(*) into v_used from public.memberships where tenant_id = new.tenant_id and active;
    end if;
    if v_used >= v_limit then
      raise exception 'your plan allows % %; remove one or upgrade the plan', v_limit, case v_key when 'registers' then 'tills' else 'staff accounts' end;
    end if;
  end if;
  return new;
end $$;
create trigger devices_plan_limit before insert on public.devices for each row execute function app.enforce_plan_limits();
create trigger memberships_plan_limit before insert or update of active on public.memberships for each row execute function app.enforce_plan_limits();

-- ---------------------------------------------------------------- plan change and auto-renew
create or replace function public.admin_change_plan(p_tenant uuid, p_plan text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions%rowtype;
  v_plan public.plans%rowtype;
  v_devices integer;
  v_users integer;
begin
  if not app.is_platform_admin(array['billing', 'super_admin']) then
    raise exception 'only billing admins change plans' using errcode = 'insufficient_privilege';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'give a reason'; end if;
  select * into s from public.subscriptions where tenant_id = p_tenant for update;
  if not found then raise exception 'no subscription'; end if;
  select * into v_plan from public.plans where id = p_plan and active order by version desc limit 1;
  if not found then raise exception 'plan % is not on sale', p_plan; end if;
  select count(*) into v_devices from public.devices where tenant_id = p_tenant and revoked_at is null;
  select count(*) into v_users from public.memberships where tenant_id = p_tenant and active;
  if (v_plan.limits->>'registers')::int < v_devices or (v_plan.limits->>'users')::int < v_users then
    raise exception 'the pharmacy uses % tills and % staff; plan % allows % and % — remove some first',
      v_devices, v_users, v_plan.name, v_plan.limits->>'registers', v_plan.limits->>'users';
  end if;
  update public.subscriptions set plan_id = v_plan.id, plan_version = v_plan.version, updated_at = now() where id = s.id;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, before, after)
  values (auth.uid(), 'subscription.plan_change', p_tenant, trim(p_reason),
          jsonb_build_object('plan', s.plan_id, 'version', s.plan_version), jsonb_build_object('plan', v_plan.id, 'version', v_plan.version));
end $$;

create or replace function public.set_auto_renew(p_tenant uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (app.has_role(p_tenant, array['owner']) or app.is_platform_admin(array['billing'])) then
    raise exception 'only the owner or billing can change auto-renew' using errcode = 'insufficient_privilege';
  end if;
  update public.subscriptions set auto_renew = p_on, updated_at = now() where tenant_id = p_tenant;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, after)
  values (auth.uid(), 'subscription.auto_renew', p_tenant, case when p_on then 'auto-renew on' else 'auto-renew off' end, jsonb_build_object('autoRenew', p_on));
end $$;

-- ---------------------------------------------------------------- documents: invoices, credit notes, receipts
create table app.doc_counters (kind text not null, year integer not null, n integer not null, primary key (kind, year));

/** Gap-free per-year numbering, e.g. INV-2026-000042 (taken under a row lock). */
create or replace function app.next_doc_number(p_kind text) returns text language plpgsql set search_path = '' as $$
declare v_year integer := extract(year from app.pakistan_today()); v_n integer;
begin
  insert into app.doc_counters as c (kind, year, n) values (p_kind, v_year, 1)
    on conflict (kind, year) do update set n = c.n + 1 returning n into v_n;
  return p_kind || '-' || v_year || '-' || lpad(v_n::text, 6, '0');
end $$;

create table public.invoices (
  id              uuid primary key default gen_random_uuid(),
  number          text not null unique,
  tenant_id       uuid not null references public.tenants (id),
  subscription_id uuid not null references public.subscriptions (id),
  plan_id         text not null,
  plan_version    integer not null,
  period_start    date not null,
  period_end      date not null check (period_end >= period_start),
  amount_paisa    bigint not null check (amount_paisa >= 0),
  status          text not null default 'issued' check (status in ('issued', 'paid', 'void')),
  issued_by       uuid,
  issued_at       timestamptz not null default now(),
  paid_at         timestamptz,
  payment_id      uuid references public.subscription_payments (id)
);

create table public.credit_notes (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique,
  invoice_id    uuid not null references public.invoices (id),
  tenant_id     uuid not null,
  amount_paisa  bigint not null check (amount_paisa > 0),
  reason        text not null check (length(trim(reason)) >= 3),
  issued_by     uuid,
  created_at    timestamptz not null default now()
);

create table public.receipts (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique,
  payment_id    uuid not null unique references public.subscription_payments (id),
  tenant_id     uuid not null,
  amount_paisa  bigint not null,
  covered_until date not null,
  created_at    timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['invoices', 'credit_notes', 'receipts'] loop
    execute format('create trigger %I before delete on public.%I for each row execute function app.forbid_mutation()', t || '_no_delete', t);
  end loop;
end $$;
create trigger credit_notes_append_only before update on public.credit_notes for each row execute function app.forbid_mutation();
create trigger receipts_append_only before update on public.receipts for each row execute function app.forbid_mutation();

/** Next period's invoice at the plan price (or the approved custom price). */
create or replace function public.issue_invoice(p_tenant uuid, p_cycles integer default 1)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions%rowtype;
  v_plan public.plans%rowtype;
  v_start date;
  v_end date;
  v_id uuid;
begin
  if not app.is_platform_admin(array['billing']) then
    raise exception 'only billing admins issue invoices' using errcode = 'insufficient_privilege';
  end if;
  if p_cycles not between 1 and 12 then raise exception 'invoice 1 to 12 cycles'; end if;
  select * into s from public.subscriptions where tenant_id = p_tenant for update;
  if not found then raise exception 'no subscription'; end if;
  select * into v_plan from public.plans where id = s.plan_id and version = s.plan_version;
  v_start := greatest(s.period_end + 1, app.pakistan_today());
  v_end := (v_start + (case v_plan.cycle when 'monthly' then 1 when 'quarterly' then 3 else 12 end * p_cycles) * interval '1 month')::date - 1;
  insert into public.invoices (number, tenant_id, subscription_id, plan_id, plan_version, period_start, period_end, amount_paisa, issued_by)
  values (app.next_doc_number('INV'), p_tenant, s.id, s.plan_id, s.plan_version, v_start, v_end,
          coalesce(s.custom_price_paisa, v_plan.price_paisa) * p_cycles, auth.uid())
  returning id into v_id;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, after)
  values (auth.uid(), 'invoice.issued', p_tenant, 'invoice issued', jsonb_build_object('id', v_id, 'from', v_start, 'to', v_end));
  return v_id;
end $$;

/** Pay an invoice in full: extends coverage by the invoiced days, issues the receipt. */
create or replace function public.pay_invoice(p_invoice uuid, p_method text, p_reference text, p_proof text default null)
returns date language plpgsql security definer set search_path = '' as $$
declare
  i public.invoices%rowtype;
  v_credits bigint;
  v_end date;
  v_payment uuid;
begin
  select * into i from public.invoices where id = p_invoice for update;
  if not found then raise exception 'invoice not found'; end if;
  if i.status <> 'issued' then raise exception 'invoice is %', i.status; end if;
  select coalesce(sum(amount_paisa), 0) into v_credits from public.credit_notes where invoice_id = i.id;
  if i.amount_paisa - v_credits <= 0 then raise exception 'nothing left to pay on this invoice'; end if;
  v_end := public.record_subscription_payment(i.subscription_id, i.amount_paisa - v_credits, p_method, p_reference,
                                              i.period_end - i.period_start + 1, p_proof);
  select id into v_payment from public.subscription_payments where method = p_method and reference = p_reference;
  update public.invoices set status = 'paid', paid_at = now(), payment_id = v_payment where id = i.id;
  return v_end;
end $$;

create or replace function public.void_invoice(p_invoice uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare i public.invoices%rowtype;
begin
  if not app.is_platform_admin(array['billing']) then raise exception 'billing only' using errcode = 'insufficient_privilege'; end if;
  select * into i from public.invoices where id = p_invoice for update;
  if i.status <> 'issued' then raise exception 'only an unpaid invoice can be voided; issue a credit note instead'; end if;
  update public.invoices set status = 'void' where id = i.id;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, after)
  values (auth.uid(), 'invoice.void', i.tenant_id, coalesce(nullif(trim(p_reason), ''), 'voided'), jsonb_build_object('number', i.number));
end $$;

/** Credit notes never exceed what was invoiced; paid invoices are corrected, never edited. */
create or replace function public.issue_credit_note(p_invoice uuid, p_amount bigint, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  i public.invoices%rowtype;
  v_credited bigint;
  v_id uuid;
begin
  if not app.is_platform_admin(array['billing']) then raise exception 'billing only' using errcode = 'insufficient_privilege'; end if;
  select * into i from public.invoices where id = p_invoice for update;
  if not found or i.status = 'void' then raise exception 'invoice not found or void'; end if;
  select coalesce(sum(amount_paisa), 0) into v_credited from public.credit_notes where invoice_id = i.id;
  if p_amount <= 0 or v_credited + p_amount > i.amount_paisa then
    raise exception 'credit would exceed the invoice (already credited %)', v_credited;
  end if;
  insert into public.credit_notes (number, invoice_id, tenant_id, amount_paisa, reason, issued_by)
  values (app.next_doc_number('CN'), i.id, i.tenant_id, p_amount, trim(p_reason), auth.uid()) returning id into v_id;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, after)
  values (auth.uid(), 'invoice.credit_note', i.tenant_id, trim(p_reason), jsonb_build_object('invoice', i.number, 'amount', p_amount));
  return v_id;
end $$;

/**
 * Manual payment (replaces the Phase 1 version): extends coverage exactly as before,
 * then issues a numbered receipt and queues the "payment received" notice.
 * Mirrors domain applyPayment.
 */
create or replace function public.record_subscription_payment(
  p_subscription uuid, p_amount bigint, p_method text, p_reference text, p_days int, p_proof text default null)
returns date language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions%rowtype;
  v_today date := app.pakistan_today();
  v_state text;
  v_new_end date;
  v_payment uuid;
  v_receipt text;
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
  values (p_subscription, p_amount, p_method, p_reference, p_proof, p_days) returning id into v_payment;
  update public.subscriptions
     set period_end = v_new_end, is_trial = false, manual_state = null,
         state = app.subscription_state(v_new_end, false, null, v_today), updated_at = now()
   where id = p_subscription;
  v_receipt := app.next_doc_number('RCT');
  insert into public.receipts (number, payment_id, tenant_id, amount_paisa, covered_until)
  values (v_receipt, v_payment, s.tenant_id, p_amount, v_new_end);
  insert into public.notification_log (key, tenant_id, stage, template, channels)
  values (s.id || ':payment:' || v_payment, s.tenant_id, 'PAID', 'subscription.payment_received', array['in_app', 'email', 'sms'])
  on conflict (key) do nothing;
  insert into public.admin_audit_log (actor, action, tenant_id, reason, before, after)
  values (auth.uid(), 'subscription.payment', s.tenant_id, 'payment ' || p_method || ' ' || p_reference,
          jsonb_build_object('period_end', s.period_end, 'state', s.state),
          jsonb_build_object('period_end', v_new_end, 'receipt', v_receipt));
  return v_new_end;
end $$;

-- ---------------------------------------------------------------- bilingual notice templates
create table public.notice_templates (
  template    text not null,
  lang        text not null check (lang in ('en', 'ur')),
  subject     text not null,
  body        text not null check (length(body) <= 1000),
  version     integer not null default 1,
  updated_by  uuid,
  updated_at  timestamptz not null default now(),
  primary key (template, lang)
);
create trigger notice_templates_audit after insert or update or delete on public.notice_templates
  for each row execute function app.audit_flag_change();

insert into public.notice_templates (template, lang, subject, body) values
  ('subscription.ending_soon', 'en', 'MTK Meds subscription ends on {{periodEnd}}', 'Your MTK Meds subscription for {{pharmacy}} ends on {{periodEnd}}. Renew to keep selling without interruption.'),
  ('subscription.ending_soon', 'ur', 'ایم ٹی کے میڈز سبسکرپشن {{periodEnd}} کو ختم ہو رہی ہے', '{{pharmacy}} کی ایم ٹی کے میڈز سبسکرپشن {{periodEnd}} کو ختم ہو رہی ہے۔ بلا تعطل فروخت جاری رکھنے کے لیے تجدید کریں۔'),
  ('subscription.ended_grace_started', 'en', 'MTK Meds subscription ended — grace period', 'The subscription for {{pharmacy}} ended on {{periodEnd}}. New sales stop after {{sellUntil}} unless it is renewed. Bills and records stay safe.'),
  ('subscription.ended_grace_started', 'ur', 'ایم ٹی کے میڈز سبسکرپشن ختم — رعایتی مدت', '{{pharmacy}} کی سبسکرپشن {{periodEnd}} کو ختم ہو گئی۔ تجدید نہ ہونے پر {{sellUntil}} کے بعد نئی فروخت رک جائے گی۔ بل اور ریکارڈ محفوظ رہیں گے۔'),
  ('subscription.grace_countdown', 'en', 'New sales stop after {{sellUntil}}', 'Renew the MTK Meds subscription for {{pharmacy}} before {{sellUntil}} to keep making new sales.'),
  ('subscription.grace_countdown', 'ur', '{{sellUntil}} کے بعد نئی فروخت رک جائے گی', 'نئی فروخت جاری رکھنے کے لیے {{sellUntil}} سے پہلے {{pharmacy}} کی سبسکرپشن کی تجدید کریں۔'),
  ('subscription.restricted', 'en', 'New sales are paused', 'New sales are paused for {{pharmacy}}. Bills already made still sync, and history and exports still work. Sales resume as soon as payment is recorded.'),
  ('subscription.restricted', 'ur', 'نئی فروخت روک دی گئی ہے', '{{pharmacy}} کے لیے نئی فروخت روک دی گئی ہے۔ پہلے سے بنے بل سنک ہوتے رہیں گے، ریکارڈ اور ایکسپورٹ دستیاب رہیں گے۔ ادائیگی درج ہوتے ہی فروخت بحال ہو جائے گی۔'),
  ('subscription.cancel_warning', 'en', 'MTK Meds account will be cancelled', 'The MTK Meds account for {{pharmacy}} will be cancelled if it is not renewed. Export your records from Manage at any time.'),
  ('subscription.cancel_warning', 'ur', 'ایم ٹی کے میڈز اکاؤنٹ منسوخ ہو جائے گا', 'تجدید نہ ہونے پر {{pharmacy}} کا ایم ٹی کے میڈز اکاؤنٹ منسوخ ہو جائے گا۔ اپنا ریکارڈ کسی بھی وقت مینیج سے ایکسپورٹ کریں۔'),
  ('subscription.payment_received', 'en', 'Payment received — thank you', 'We received {{amount}} for {{pharmacy}}. The subscription now runs until {{periodEnd}}. Receipt {{receipt}}.'),
  ('subscription.payment_received', 'ur', 'ادائیگی موصول — شکریہ', '{{pharmacy}} کے لیے {{amount}} موصول ہوئے۔ سبسکرپشن اب {{periodEnd}} تک جاری ہے۔ رسید {{receipt}}۔');

-- ---------------------------------------------------------------- billing summary
create or replace function public.admin_billing_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not app.is_platform_admin(array['billing', 'super_admin', 'auditor']) then
    raise exception 'billing admins only' using errcode = 'insufficient_privilege';
  end if;
  with subs as (
    select s.tenant_id, t.name, s.period_end, s.manual_state,
           app.tenant_subscription_state(s.tenant_id) as state,
           (coalesce(s.custom_price_paisa, p.price_paisa) / case p.cycle when 'monthly' then 1 when 'quarterly' then 3 else 12 end)::bigint as monthly
      from public.subscriptions s join public.plans p on p.id = s.plan_id and p.version = s.plan_version
      join public.tenants t on t.id = s.tenant_id
     where t.lifecycle <> 'archived'
  )
  select jsonb_build_object(
    'mrrPaisa', coalesce(sum(monthly) filter (where state in ('active', 'expiring', 'grace')), 0),
    'revenueAtRiskPaisa', coalesce(sum(monthly) filter (where state in ('expiring', 'grace', 'restricted')), 0),
    'counts', jsonb_build_object(
      'trial', count(*) filter (where state = 'trial'), 'active', count(*) filter (where state = 'active'),
      'expiring', count(*) filter (where state = 'expiring'), 'grace', count(*) filter (where state = 'grace'),
      'restricted', count(*) filter (where state = 'restricted'), 'suspended', count(*) filter (where state = 'suspended'),
      'cancelled', count(*) filter (where state = 'cancelled')),
    'expiringThisWeek', coalesce(jsonb_agg(jsonb_build_object('tenantId', tenant_id, 'name', name, 'periodEnd', period_end) order by period_end)
                          filter (where state in ('expiring', 'trial') and period_end <= app.pakistan_today() + 7), '[]'),
    'inGrace', coalesce(jsonb_agg(jsonb_build_object('tenantId', tenant_id, 'name', name, 'periodEnd', period_end)) filter (where state = 'grace'), '[]'),
    'restricted', coalesce(jsonb_agg(jsonb_build_object('tenantId', tenant_id, 'name', name, 'periodEnd', period_end)) filter (where state = 'restricted'), '[]'),
    'churnedLast30Days', (select count(distinct tenant_id) from public.admin_audit_log
                           where action = 'subscription.state_change' and after->>'state' = 'cancelled' and created_at > now() - interval '30 days'),
    'unpaidInvoices', (select count(*) from public.invoices where status = 'issued'),
    'failedNoticesLast7Days', (select count(*) from ops.error_events where source = 'subscription_notice' and at > now() - interval '7 days')
  ) into v from subs;
  return v;
end $$;

-- ---------------------------------------------------------------- RLS and grants
alter table public.invoices         enable row level security;
alter table public.credit_notes     enable row level security;
alter table public.receipts         enable row level security;
alter table public.notice_templates enable row level security;

create policy invoices_read on public.invoices for select to authenticated
  using (app.has_role(tenant_id, array['owner', 'accountant']) or app.is_platform_admin(array['billing', 'super_admin', 'auditor']));
create policy credit_notes_read on public.credit_notes for select to authenticated
  using (app.has_role(tenant_id, array['owner', 'accountant']) or app.is_platform_admin(array['billing', 'super_admin', 'auditor']));
create policy receipts_read on public.receipts for select to authenticated
  using (app.has_role(tenant_id, array['owner', 'accountant']) or app.is_platform_admin(array['billing', 'super_admin', 'auditor']));
create policy templates_read on public.notice_templates for select to authenticated using (app.is_platform_admin());
create policy templates_write on public.notice_templates for all to authenticated
  using (app.is_platform_admin(array['super_admin'])) with check (app.is_platform_admin(array['super_admin']));

grant select on public.invoices, public.credit_notes, public.receipts to authenticated;
grant select, insert, update on public.notice_templates to authenticated;
grant execute on function public.admin_change_plan(uuid, text, text), public.set_auto_renew(uuid, boolean),
  public.issue_invoice(uuid, integer), public.pay_invoice(uuid, text, text, text), public.void_invoice(uuid, text),
  public.issue_credit_note(uuid, bigint, text), public.admin_billing_summary() to authenticated;
