-- MTK Meds · Platform health: INP per till (roadmap: "webhook/INP/backup panels not yet").
-- Tills measure their own interaction latency (p75 of recent interactions, in ms) and send it
-- with the heartbeat they already make. Webhook failures and backups come from ops tables
-- that already exist (error_events, job_runs); nothing new is needed for them here.

alter table public.devices add column inp_p75_ms integer check (inp_p75_ms between 0 and 60000);

-- One extra parameter with a default: callers still on the six-argument form keep working
-- (Postgres resolves them to this function), so app and database can deploy in either order.
drop function public.device_heartbeat(uuid, text, int, timestamptz, int, int);
create function public.device_heartbeat(
  p_device uuid, p_version text, p_pending int, p_oldest timestamptz, p_rejected int, p_free_mb int, p_inp_p75 int default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_tenant uuid;
begin
  select tenant_id into v_tenant from public.devices where id = p_device and revoked_at is null;
  if v_tenant is null or not app.is_member(v_tenant) then
    raise exception 'not permitted' using errcode = 'insufficient_privilege';
  end if;
  update public.devices set last_seen_at = now(), app_version = left(p_version, 40), pending_count = greatest(p_pending, 0),
         oldest_pending_at = p_oldest, rejected_count = greatest(p_rejected, 0), storage_free_mb = p_free_mb,
         -- Keep the last measurement when this heartbeat has none (too few interactions since the page opened).
         -- (greatest/least ignore NULLs, so test for NULL first.)
         inp_p75_ms = case when p_inp_p75 is null then inp_p75_ms else least(greatest(p_inp_p75, 0), 60000) end
   where id = p_device;
end $$;
revoke execute on function public.device_heartbeat(uuid, text, int, timestamptz, int, int, int) from public, anon;
grant execute on function public.device_heartbeat(uuid, text, int, timestamptz, int, int, int) to authenticated;
