-- MTK Meds · Guest complaint intake outside the till (Catalog §3; promised for Phase 5).
-- Anyone may report a problem about a pharmacy branch without an account. The case
-- goes to that pharmacy's normal complaint queue with severity set by the same rule.

create or replace function public.guest_complaint(
  p_branch uuid, p_tags text[], p_description text, p_possible_harm boolean default false,
  p_batch text default null, p_contact text default null, p_language text default 'en')
returns text language plpgsql security definer set search_path = '' as $$
declare v_tenant uuid; v_ref text;
begin
  select b.tenant_id into v_tenant from public.branches b join public.tenants t on t.id = b.tenant_id
   where b.id = p_branch and t.lifecycle in ('pilot', 'live', 'suspended');
  if v_tenant is null then raise exception 'pharmacy not found'; end if;
  if cardinality(p_tags) = 0 or not p_tags <@ array['software_support', 'delivery_order_refund', 'wrong_medicine_strength',
       'expired_counterfeit_quality', 'side_effect', 'overcharge', 'fraud_licence', 'privacy_security_staff'] then
    raise exception 'choose what the complaint is about';
  end if;
  if length(trim(coalesce(p_description, ''))) not between 10 and 2000 then raise exception 'describe the problem in 10 to 2000 characters'; end if;
  if p_language not in ('en', 'ur') then raise exception 'language must be en or ur'; end if;
  v_ref := app.new_case_ref();
  insert into public.complaints (case_ref, tenant_id, branch_id, tags, severity, possible_harm, description, batch, contact, language)
  values (v_ref, v_tenant, p_branch, p_tags, app.complaint_severity(p_tags, coalesce(p_possible_harm, false)), coalesce(p_possible_harm, false),
          trim(p_description), nullif(left(trim(coalesce(p_batch, '')), 40), ''), nullif(left(trim(coalesce(p_contact, '')), 100), ''), p_language);
  return v_ref;
end $$;

revoke execute on function public.guest_complaint(uuid, text[], text, boolean, text, text, text) from public;
grant execute on function public.guest_complaint(uuid, text[], text, boolean, text, text, text) to anon, authenticated;
