-- MTK database gate tests. Any failed assertion raises and stops psql (ON_ERROR_STOP).
\set ON_ERROR_STOP on
begin;

-- ---------- fixtures (as superuser) ----------
insert into auth.users values
  ('00000000-0000-0000-0000-0000000000a1'), -- owner A
  ('00000000-0000-0000-0000-0000000000a2'), -- cashier A
  ('00000000-0000-0000-0000-0000000000b1'), -- owner B
  ('00000000-0000-0000-0000-0000000000f1'), -- support admin
  ('00000000-0000-0000-0000-0000000000f2'), -- super admin 1
  ('00000000-0000-0000-0000-0000000000f3'), -- super admin 2
  ('00000000-0000-0000-0000-0000000000f4'); -- billing admin
insert into public.platform_admins values
  ('00000000-0000-0000-0000-0000000000f1', 'support', true, now()),
  ('00000000-0000-0000-0000-0000000000f2', 'super_admin', true, now()),
  ('00000000-0000-0000-0000-0000000000f3', 'super_admin', true, now()),
  ('00000000-0000-0000-0000-0000000000f4', 'billing', true, now());
insert into public.tenants (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'Pharmacy A'),
  ('10000000-0000-0000-0000-00000000000b', 'Pharmacy B');
insert into public.branches (id, tenant_id, name) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'A Main'),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'B Main');
insert into public.memberships (user_id, tenant_id, role) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'owner'),
  ('00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'cashier'),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'owner');
insert into public.devices (id, tenant_id, branch_id, name) values
  ('30000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'Till A1'),
  ('30000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b', 'Till B1');
insert into public.medicine_identities (id, ingredients, strength, form) values
  ('40000000-0000-0000-0000-000000000001', '{paracetamol}', '500 mg', 'tablet');
insert into public.trade_packs (id, identity_id, brand, manufacturer, conversion, codes, source_ref) values
  ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Example', 'Maker',
   '{"version":1,"levels":[]}', '{0012345678905}', 'rights-ledger:demo');
insert into public.lots (id, tenant_id, branch_id, pack_id, batch, expiry) values
  ('60000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a',
   '50000000-0000-0000-0000-000000000001', 'A-1', '2027-12-31'),
  ('60000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b',
   '50000000-0000-0000-0000-000000000001', 'B-1', '2027-12-31');
insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason) values
  ('10000000-0000-0000-0000-00000000000a', '60000000-0000-0000-0000-00000000000a', 100, 'receipt');
insert into public.subscriptions (id, tenant_id, plan_id, plan_version, period_end, is_trial, state) values
  ('70000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'core', 1, '2026-12-31', false, 'active');

create function pg_temp.act_as(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.assert(ok boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'ASSERTION FAILED: %', msg; end if; end $$;

-- ---------- 1. tenant isolation ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
select pg_temp.assert((select count(*) from public.lots) = 1, 'owner A sees only tenant A lots');
select pg_temp.assert((select count(*) from public.tenants) = 1, 'owner A sees only tenant A');
select pg_temp.assert(not exists (select 1 from public.lots where tenant_id = '10000000-0000-0000-0000-00000000000b'), 'no cross-tenant lot read');
do $$ begin
  insert into public.lots (tenant_id, branch_id, pack_id, batch, expiry) values
    ('10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b', '50000000-0000-0000-0000-000000000001', 'X', '2028-01-01');
  raise exception 'ASSERTION FAILED: owner A wrote into tenant B';
exception when insufficient_privilege then null; end $$;
reset role;

-- ---------- 2. role limits ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2');
do $$ begin
  insert into public.offers (tenant_id, branch_id, pack_id, pack_price_paisa) values
    ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-000000000001', 1);
  raise exception 'ASSERTION FAILED: cashier changed prices';
exception when insufficient_privilege then null; end $$;
reset role;

-- ---------- 3. append-only ledger ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
do $$ begin
  update public.stock_movements set qty_delta = 1;
  raise exception 'ASSERTION FAILED: movement was edited by an app user';
exception when insufficient_privilege then null; end $$;
select pg_temp.assert((select on_hand from public.lot_balances) = 100, 'balance derived from ledger');
reset role;
-- second layer: even the database owner cannot edit or delete ledger rows
do $$ begin
  delete from public.stock_movements;
  raise exception 'ASSERTION FAILED: movement deleted by superuser';
exception when check_violation then null; end $$;

-- ---------- 4. exactly-once ingestion ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2');
select pg_temp.assert(public.ingest_operation('80000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a',
  '20000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', 1, 'sale.completed',
  '{"total":36900,"lines":[],"tenders":[],"soldAt":"2026-12-04T10:00:00Z"}', repeat('a', 64)) ->> 'status' = 'applied', 'first delivery applied');
select pg_temp.assert(public.ingest_operation('80000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a',
  '20000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', 1, 'sale.completed',
  '{"total":36900,"lines":[],"tenders":[],"soldAt":"2026-12-04T10:00:00Z"}', repeat('a', 64)) ->> 'status' = 'duplicate', 'retry is a duplicate');
select pg_temp.assert(public.ingest_operation('80000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a',
  '20000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', 1, 'sale.completed',
  '{"total":1}', repeat('b', 64)) ->> 'status' = 'integrity_conflict', 'changed payload is a conflict');
select pg_temp.assert(public.ingest_operation('80000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a',
  '20000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', 1, 'sale.completed',
  '{"total":5}', repeat('c', 64)) ->> 'status' = 'integrity_conflict', 'reused device sequence is a conflict');
select pg_temp.assert((select count(*) from public.sales) = 1, 'exactly one sale posted');
do $$ begin
  update public.sales set total_paisa = 0;
  raise exception 'ASSERTION FAILED: sale was edited by an app user';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform public.ingest_operation('80000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000a',
    '20000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000b', 2, 'sale.completed', '{}', repeat('d', 64));
  raise exception 'ASSERTION FAILED: foreign device accepted';
exception when insufficient_privilege then null; end $$;
reset role;

do $$ begin
  update public.sales set total_paisa = 0;
  raise exception 'ASSERTION FAILED: sale edited by superuser';
exception when check_violation then null; end $$;

-- ---------- 5. admins have no silent access to tenant sales (D-19) ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
select pg_temp.assert((select count(*) from public.sales) = 0, 'support admin cannot read sales');
select pg_temp.assert((select count(*) from public.tenants) = 2, 'support admin can see tenants list');
reset role;

-- ---------- 6. subscription state machine (mirrors domain tests) ----------
select pg_temp.assert(app.subscription_state('2026-12-31', false, null, '2026-12-01') = 'active', 'active');
select pg_temp.assert(app.subscription_state('2026-12-31', false, null, '2026-12-17') = 'expiring', 'expiring at 14 days');
select pg_temp.assert(app.subscription_state('2026-12-31', false, null, '2027-01-07') = 'grace', 'grace day 7');
select pg_temp.assert(app.subscription_state('2026-12-31', false, null, '2027-01-08') = 'restricted', 'auto-off after grace');
select pg_temp.assert(app.subscription_state('2026-12-31', false, null, '2027-03-09') = 'cancelled', 'cancelled after 60 days');
select pg_temp.assert(app.subscription_state('2026-12-31', true, null, '2026-12-30') = 'trial', 'trial');
select pg_temp.assert(app.run_subscription_job('2027-01-08') = 1, 'job changes state once');
select pg_temp.assert(app.run_subscription_job('2027-01-08') = 0, 'job is idempotent');
select pg_temp.assert((select state from public.subscriptions) = 'restricted', 'stored state is restricted');

-- bills already made still sync while restricted (D-20)
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2');
select pg_temp.assert(public.ingest_operation('80000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-00000000000a',
  '20000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', 2, 'sale.completed',
  '{"total":100,"lines":[],"tenders":[],"soldAt":"2027-01-07T23:00:00Z"}', repeat('e', 64)) ->> 'status' = 'applied',
  'offline bill made before auto-off still syncs');
reset role;

-- ---------- 7. payments: only billing; reactivates ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
do $$ begin
  perform public.record_subscription_payment('70000000-0000-0000-0000-00000000000a', 400000, 'raast', 'REF-1', 30);
  raise exception 'ASSERTION FAILED: owner recorded own payment';
exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f4');
select public.record_subscription_payment('70000000-0000-0000-0000-00000000000a', 400000, 'raast', 'REF-1', 30);
reset role;
select pg_temp.assert((select state from public.subscriptions) in ('active', 'expiring'), 'payment reactivates instantly');
select pg_temp.assert(exists (select 1 from public.admin_audit_log where action = 'subscription.payment'), 'payment audited');

-- ---------- 8. two-person rule ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f2');
insert into public.approval_requests (id, action, payload, reason) values
  ('90000000-0000-0000-0000-000000000001', 'subscription.suspend', '{}', 'suspected fraud, see case 12');
do $$ begin
  perform public.approve_request('90000000-0000-0000-0000-000000000001');
  raise exception 'ASSERTION FAILED: self-approval allowed';
exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f3');
select public.approve_request('90000000-0000-0000-0000-000000000001');
reset role;
select pg_temp.assert((select status from public.approval_requests) = 'approved', 'second admin approved');

-- ---------- 9. audit log is append-only ----------
do $$ begin
  delete from public.admin_audit_log;
  raise exception 'ASSERTION FAILED: audit log deleted';
exception when check_violation then null; end $$;

-- ---------- 10. look-alike list: audited edits, two-person removal ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
do $$ begin
  perform public.lasa_save('hydroxyzine', 'hydrOXYzine', 'hydr', 'pharmacy owner tries');
  raise exception 'ASSERTION FAILED: pharmacy owner edited the look-alike list';
exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f2');
select public.lasa_save('hydroxyzine', 'hydrOXYzine', 'hydr', 'ISMP pair list v1');
select public.lasa_save(' Hydralazine ', 'hydrALAZINE', 'HYDR', 'ISMP pair list v1');
select pg_temp.assert((select count(*) from public.lasa_entries where grp = 'hydr') = 2, 'steward adds names, normalised');
select public.lasa_save('hydroxyzine', 'HYDROXYzine', 'hydr', 'tall man fix');
select pg_temp.assert((select display from public.lasa_entries where name = 'hydroxyzine') = 'HYDROXYzine', 'tall man form corrected');
select pg_temp.assert((select count(*) from public.admin_audit_log where action like 'catalogue.lasa_%') = 3, 'every change audited');
do $$ begin
  perform public.lasa_save('hydroxyzine', 'hydroxyzine', 'other', 'move it');
  raise exception 'ASSERTION FAILED: group moved without approval';
exception when raise_exception then
  if sqlerrm like 'ASSERTION%' then raise; end if;
end $$;
do $$ begin
  perform public.lasa_save('hydroxyzine', 'hydrOXYzinE-x', 'hydr', 'misspelt');
  raise exception 'ASSERTION FAILED: tall man form that spells another name accepted';
exception when raise_exception then
  if sqlerrm like 'ASSERTION%' then raise; end if;
end $$;
do $$ begin
  delete from public.lasa_entries where name = 'hydroxyzine';
  if found then raise exception 'ASSERTION FAILED: direct delete bypassed the two-person rule'; end if;
exception when insufficient_privilege then null; end $$;
insert into public.approval_requests (id, action, payload, reason) values
  ('90000000-0000-0000-0000-000000000002', 'safety.lasa_remove', '{"name": "hydroxyzine"}', 'withdrawn from market');
do $$ begin
  perform public.execute_request('90000000-0000-0000-0000-000000000002');
  raise exception 'ASSERTION FAILED: removal executed before approval';
exception when raise_exception then
  if sqlerrm like 'ASSERTION%' then raise; end if;
end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f3');
select public.approve_request('90000000-0000-0000-0000-000000000002');
select public.execute_request('90000000-0000-0000-0000-000000000002');
reset role;
select pg_temp.assert(not exists (select 1 from public.lasa_entries where name = 'hydroxyzine'), 'approved removal executed');
select pg_temp.assert(exists (select 1 from public.admin_audit_log where action = 'executed.safety.lasa_remove'
  and after -> 'removed' ->> 'display' = 'HYDROXYzine'), 'removal audited with the removed entry');

-- ---------- 11. in-app notices: owner only, frozen values, mark read ----------
-- An expiry-cycle notice, inserted the way the job does (as the database owner).
insert into public.notification_log (key, tenant_id, stage, template, channels) values
  ('70000000-0000-0000-0000-00000000000a:2026-12-31:T-14', '10000000-0000-0000-0000-00000000000a', 'T-14',
   'subscription.ending_soon', array['in_app', 'email']),
  ('70000000-0000-0000-0000-00000000000a:2026-11-30:EMAIL_ONLY', '10000000-0000-0000-0000-00000000000a', 'X',
   'subscription.ending_soon', array['email']);
select pg_temp.assert((select vars ->> 'sellUntil' from public.notification_log where key like '%:T-14') = '2027-01-07',
  'sellUntil frozen from the key and the plan grace days');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
select pg_temp.assert((select count(*) from public.owner_notices('10000000-0000-0000-0000-00000000000a')) = 2,
  'owner sees in-app notices only (payment + T-14, not the e-mail-only one)');
select pg_temp.assert((select vars ->> 'receipt' from public.owner_notices('10000000-0000-0000-0000-00000000000a') where stage = 'PAID')
  = (select number from public.receipts limit 1), 'payment notice carries its own receipt');
select pg_temp.assert((select (vars ->> 'amountPaisa')::bigint from public.owner_notices('10000000-0000-0000-0000-00000000000a') where stage = 'PAID') = 400000,
  'payment notice carries its amount');
select pg_temp.assert((select texts -> 'ur' ->> 'subject' from public.owner_notices('10000000-0000-0000-0000-00000000000a') where stage = 'T-14') is not null,
  'Urdu text included');
select pg_temp.assert(public.mark_notices_read('10000000-0000-0000-0000-00000000000a') = 2, 'owner marks notices read');
select pg_temp.assert(public.mark_notices_read('10000000-0000-0000-0000-00000000000a') = 0, 'marking again changes nothing');
do $$ begin
  perform public.owner_notices('10000000-0000-0000-0000-00000000000b');
  raise exception 'ASSERTION FAILED: owner A read pharmacy B notices';
exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2');
do $$ begin
  perform public.owner_notices('10000000-0000-0000-0000-00000000000a');
  raise exception 'ASSERTION FAILED: cashier read owner notices';
exception when insufficient_privilege then null; end $$;
reset role;

-- ---------- 12. plan catalogue: two-person update creates a new version ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f2');
insert into public.approval_requests (id, action, payload, reason) values
  ('90000000-0000-0000-0000-000000000003', 'plan.update',
   '{"planId": "core", "changes": {"trialDays": 30, "graceDays": 10, "limits": {"users": 8}, "entitlements": {"transfers": true}}}',
   'pilot feedback: longer trial'),
  ('90000000-0000-0000-0000-000000000004', 'plan.update',
   '{"planId": "core", "changes": {"limits": {"tills": 3}}}', 'bad key');
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f3');
select public.approve_request('90000000-0000-0000-0000-000000000003');
select public.approve_request('90000000-0000-0000-0000-000000000004');
select public.execute_request('90000000-0000-0000-0000-000000000003');
do $$ begin
  perform public.execute_request('90000000-0000-0000-0000-000000000004');
  raise exception 'ASSERTION FAILED: unknown limit key accepted';
exception when raise_exception then
  if sqlerrm like 'ASSERTION%' then raise; end if;
end $$;
reset role;
select pg_temp.assert((select version from public.plans where id = 'core' and active) = (select max(version) from public.plans where id = 'core'),
  'only the newest core version is active');
select pg_temp.assert((select trial_days = 30 and grace_days = 10 and (limits->>'users')::int = 8 and (limits->>'registers')::int = 1
                         and (entitlements->>'transfers')::boolean and price_paisa = 400000
                         from public.plans where id = 'core' and active), 'changes applied, everything else carried over');
select pg_temp.assert((select plan_version from public.subscriptions where tenant_id = '10000000-0000-0000-0000-00000000000a') = 1,
  'existing subscriber keeps its version');
select pg_temp.assert(exists (select 1 from public.admin_audit_log where action = 'executed.plan.update' and after ? 'before'),
  'plan update audited with the previous values');

select 'ALL DATABASE TESTS PASSED' as result;
rollback;
