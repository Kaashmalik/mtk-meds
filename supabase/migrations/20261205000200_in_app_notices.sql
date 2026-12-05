-- MTK Meds · In-app notices for owners (roadmap: notification engine, "no in-app notice screen yet").
-- A notification_log row IS the in-app copy of a subscription notice. This adds:
--   * vars: the values the notice was sent with (dates, amount, receipt), frozen when the row is
--     created, so an old notice never shows today's renewal date;
--   * read_at / read_by: shared per pharmacy (any owner marks them read);
--   * owner_notices(): owners read their notices with both template languages (templates
--     themselves stay admin-only), and mark_notices_read().
-- Notices carry no medicine or patient data by construction (template placeholders are fixed).

alter table public.notification_log
  add column vars    jsonb,
  add column read_at timestamptz,
  add column read_by uuid;
create index notification_log_tenant_idx on public.notification_log (tenant_id, sent_at desc);

/**
 * Template values for a notice, from its key:
 *   `${subscription}:${periodEnd}:${stage}`   expiry-cycle notices
 *   `${subscription}:payment:${paymentId}`    payment received (its receipt is exact)
 * Amounts are raw paisa; the app formats them.
 */
create or replace function app.notice_vars(p_key text, p_tenant uuid, p_stage text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_sub uuid;
  v_name text;
  v_vars jsonb;
  v_end date;
  v_grace integer;
  r public.receipts%rowtype;
begin
  select name into v_name from public.tenants where id = p_tenant;
  v_vars := jsonb_build_object('pharmacy', coalesce(v_name, 'your pharmacy'));
  v_sub := split_part(p_key, ':', 1)::uuid;  -- parsed here so a malformed key reaches the handler below
  if split_part(p_key, ':', 2) = 'payment' then
    select * into r from public.receipts where payment_id = split_part(p_key, ':', 3)::uuid;
    if found then
      v_vars := v_vars || jsonb_build_object('amountPaisa', r.amount_paisa, 'receipt', r.number, 'periodEnd', r.covered_until::text);
    end if;
  else
    v_end := split_part(p_key, ':', 2)::date;
    select p.grace_days into v_grace from public.subscriptions s
      join public.plans p on p.id = s.plan_id and p.version = s.plan_version where s.id = v_sub;
    v_vars := v_vars || jsonb_build_object('periodEnd', v_end::text, 'sellUntil', (v_end + coalesce(v_grace, 7))::text);
  end if;
  return v_vars;
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format then
  return v_vars;  -- unexpected key shape: pharmacy name only; the app refuses to show a notice with a blank
end $$;

create or replace function app.notification_log_vars() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.vars is null then new.vars := app.notice_vars(new.key, new.tenant_id, new.stage); end if;
  return new;
end $$;
create trigger notification_log_vars before insert on public.notification_log
  for each row execute function app.notification_log_vars();

-- Notices already sent: same values, worked out from their keys.
update public.notification_log set vars = app.notice_vars(key, tenant_id, stage) where vars is null;

/** Owner's notices, newest first, with the English and Urdu template text. */
create or replace function public.owner_notices(p_tenant uuid, p_limit integer default 30)
returns table (key text, stage text, template text, sent_at timestamptz, read_at timestamptz, vars jsonb, texts jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.has_role(p_tenant, array['owner']) then
    raise exception 'owners only' using errcode = 'insufficient_privilege';
  end if;
  return query
    select n.key, n.stage, n.template, n.sent_at, n.read_at, n.vars,
           coalesce((select jsonb_object_agg(t.lang, jsonb_build_object('subject', t.subject, 'body', t.body))
                       from public.notice_templates t where t.template = n.template), '{}'::jsonb)
      from public.notification_log n
     where n.tenant_id = p_tenant and 'in_app' = any (n.channels)
     order by n.sent_at desc
     limit least(greatest(coalesce(p_limit, 30), 1), 100);
end $$;

/** Mark every unread in-app notice of the pharmacy as read. Returns how many changed. */
create or replace function public.mark_notices_read(p_tenant uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if not app.has_role(p_tenant, array['owner']) then
    raise exception 'owners only' using errcode = 'insufficient_privilege';
  end if;
  update public.notification_log set read_at = now(), read_by = auth.uid()
   where tenant_id = p_tenant and read_at is null and 'in_app' = any (channels);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke execute on function public.owner_notices(uuid, integer), public.mark_notices_read(uuid) from public, anon;
grant execute on function public.owner_notices(uuid, integer), public.mark_notices_read(uuid) to authenticated;
revoke execute on function app.notice_vars(text, uuid, text) from public, anon, authenticated;
