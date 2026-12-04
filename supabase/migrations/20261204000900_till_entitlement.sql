-- MTK Meds · Till entitlement source (Phase 4 part 2; D-20).
-- Any active member signed in on an enrolled till may learn WHETHER their pharmacy
-- may sell (subscription dates + licence date), without being able to read the
-- subscriptions table itself (that stays owner/admin only under RLS).

create or replace function public.till_subscription(p_device uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'tenantId', d.tenant_id,
           'subscriptionId', s.id,
           'planId', s.plan_id,
           'periodEnd', s.period_end,
           'isTrial', s.is_trial,
           'manualState', s.manual_state,
           'expiringWindowDays', p.expiring_window_days,
           'graceDays', p.grace_days,
           'restrictedToCancelDays', p.restricted_to_cancel_days,
           'licenceValidUntil', t.licence_valid_until)
    from public.devices d
    join public.tenants t on t.id = d.tenant_id
    left join public.subscriptions s on s.tenant_id = d.tenant_id
    left join public.plans p on p.id = s.plan_id and p.version = s.plan_version
   where d.id = p_device and d.revoked_at is null and app.is_member(d.tenant_id);
$$;

revoke execute on function public.till_subscription(uuid) from public;
grant execute on function public.till_subscription(uuid) to authenticated;
