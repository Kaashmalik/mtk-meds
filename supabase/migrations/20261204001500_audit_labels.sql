-- MTK Meds · Audit label fix: notice-template edits were logged as "feature flag change".
create or replace function app.audit_config_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
begin
  insert into public.admin_audit_log (actor, action, reason, before, after)
  values (auth.uid(), 'config.' || lower(tg_op) || '.' || tg_table_name, 'configuration change', v_old, v_new);
  return null;
end $$;
drop trigger notice_templates_audit on public.notice_templates;
create trigger notice_templates_audit after insert or update or delete on public.notice_templates
  for each row execute function app.audit_config_change();
