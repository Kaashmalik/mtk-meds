import { NextResponse } from "next/server";
import { planChangeProblems, type TenantLifecycle } from "@mtk/domain";
import {
  AuthError, approveRequest, asUser, createTenant, findOrInviteUser, normaliseEmail, billingSummary, buildTenantExport, changePlan, executeRequest, issueCreditNote, issueInvoice, listBillingDocuments,
  payInvoice, pendingAliases, reviewAlias, listLasa, saveLasa, loadOpsPanels, voidInvoice, killFeature, platformHealth, rejectRequest, requestApproval,
  requestSupportAccess, setTenantLifecycle, verifyLicence, type ApprovalAction,
} from "@mtk/server";
import { requireAdmin } from "@/lib/admin";
import { adminAuthApi, getDb, passwordLink, storeExport } from "@/lib/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

const HEALTH_ROLES = ["super_admin", "support", "auditor"];
const BILLING_ROLES = ["billing", "super_admin", "auditor"];
const METHODS = ["bank_transfer", "raast", "cash", "provider"];

/** Admin console data. Every read runs as the admin, so RLS decides what each role sees. */
export async function GET() {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  const db = await getDb();
  const data = await asUser(db, admin.userId, async (tx) => {
    const q = async (sql: string, p: unknown[] = []) => (await tx.query(sql, p)).rows;
    return {
      tenants: await q(`select t.id, t.name, t.lifecycle, t.lifecycle_reason as "lifecycleReason", t.licence_number as "licenceNumber",
                               t.licence_valid_until::text as "licenceValidUntil", t.licence_verified_at as "licenceVerifiedAt",
                               s.state as "subscriptionState", s.plan_id as "planId", s.period_end::text as "periodEnd"
                          from public.tenants t left join public.subscriptions s on s.tenant_id = t.id order by t.name`),
      approvals: await q(`select id, action, tenant_id as "tenantId", payload, reason, requested_by as "requestedBy", approved_by as "approvedBy",
                                 status, created_at as "createdAt", result
                            from public.approval_requests order by created_at desc limit 50`),
      flags: await q(`select key, description, enabled, killed, rollout_percent as "rolloutPercent" from public.feature_flags order by key`),
      overrides: await q(`select flag_key as "flagKey", scope, scope_id as "scopeId", enabled from public.feature_flag_overrides order by flag_key`),
      myAccess: await q(`select id, tenant_id as "tenantId", reason, approved_at as "approvedAt", expires_at as "expiresAt", revoked_at as "revokedAt"
                           from public.support_elevations where admin_id = auth.uid() order by requested_at desc limit 20`),
      templates: admin.role === "super_admin" ? await q("select template, lang, subject, body, version from public.notice_templates order by template, lang") : [],
      exports: ["super_admin", "auditor"].includes(admin.role)
        ? await q(`select e.id, e.status, e.created_at as "createdAt", t.name as "tenantName" from public.tenant_exports e
                     join public.tenants t on t.id = e.tenant_id order by e.created_at desc limit 20`) : [],
      plans: await q(`select p.id, p.version, p.name, p.price_paisa as "pricePaisa", p.cycle, p.limits, p.entitlements, p.active,
                             p.trial_days as "trialDays", p.grace_days as "graceDays", p.expiring_window_days as "expiringWindowDays",
                             p.restricted_to_cancel_days as "restrictedToCancelDays",
                             (select count(*)::int from public.subscriptions s where s.plan_id = p.id and s.plan_version = p.version) as "onThisVersion",
                             (select count(*)::int from public.subscriptions s where s.plan_id = p.id and s.plan_version < p.version) as "onOlderVersions"
                        from public.plans p where p.active order by p.price_paisa`),
      audit: admin.role === "auditor" ? await q(`select id, actor, action, tenant_id as "tenantId", reason, created_at as "createdAt"
                                                   from public.admin_audit_log order by id desc limit 100`) : [],
    };
  });
  const health = HEALTH_ROLES.includes(admin.role) ? await platformHealth(db, admin.userId) : [];
  // ops schema: platform-only data, so the role check above is the gate (see loadOpsPanels).
  const ops = HEALTH_ROLES.includes(admin.role) ? await loadOpsPanels(db) : null;
  const billing = BILLING_ROLES.includes(admin.role)
    ? { summary: await billingSummary(db, admin.userId), documents: await listBillingDocuments(db, admin.userId) } : null;
  const steward = ["catalogue_steward", "super_admin"].includes(admin.role);
  const aliases = steward ? await pendingAliases(db, admin.userId) : [];
  const lasa = steward ? await listLasa(db, admin.userId) : [];
  return NextResponse.json({ me: { userId: admin.userId, role: admin.role, demo: admin.demo }, health, ops, billing, aliases, lasa, ...data },
    { headers: { "cache-control": "no-store" } });
}

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  const db = await getDb();
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const reason = str(b.reason);
  try {
    let result: unknown = null;
    switch (b.action) {
      case "lifecycle":
        await setTenantLifecycle(db, admin.userId, str(b.tenantId), str(b.to) as TenantLifecycle, reason); break;
      case "verifyLicence":
        await verifyLicence(db, admin.userId, str(b.tenantId), str(b.licenceNumber, 60), str(b.validUntil, 10), reason); break;
      case "requestApproval":
        if (b.kind === "plan.update") {
          const pl = (b.payload ?? {}) as { planId?: unknown; changes?: unknown };
          const problems = typeof pl.planId === "string" && pl.planId ? planChangeProblems(pl.changes) : ["choose a plan"];
          if (problems.length) return NextResponse.json({ error: problems.join("; ") }, { status: 400 });
        }
        result = await requestApproval(db, admin.userId, str(b.kind) as ApprovalAction, str(b.tenantId) || null,
          (b.payload && typeof b.payload === "object" ? b.payload : {}) as Record<string, unknown>, reason); break;
      case "createTenant": {
        // Check the role before e-mailing anyone; the database checks it again.
        if (!["verification", "super_admin"].includes(admin.role)) return NextResponse.json({ error: "your admin role cannot do that" }, { status: 403 });
        const email = normaliseEmail(b.ownerEmail);
        if (!email) return NextResponse.json({ error: "enter the owner's e-mail" }, { status: 400 });
        if (str(b.name, 120).length < 2) return NextResponse.json({ error: "enter the pharmacy name" }, { status: 400 });
        if (reason.length < 3) return NextResponse.json({ error: "give a reason" }, { status: 400 });
        const owner = await findOrInviteUser(db, adminAuthApi(), email, passwordLink());
        const t = await createTenant(db, admin.userId, {
          name: str(b.name, 120), branch: str(b.branch, 80), city: str(b.city, 80), planId: str(b.planId, 40),
          ownerId: owner.userId, tillName: str(b.tillName, 60), reason,
        });
        result = { ...t, ownerInvited: owner.invited };
        break;
      }
      case "approve": await approveRequest(db, admin.userId, str(b.id)); break;
      case "reject": await rejectRequest(db, admin.userId, str(b.id), reason); break;
      case "execute": {
        result = await executeRequest(db, admin.userId, str(b.id));
        // An approved bulk export is built straight away (trusted server step) so it can be downloaded.
        const exportId = (result as { exportId?: string } | null)?.exportId;
        if (exportId) await buildTenantExport(db, exportId, storeExport);
        break;
      }
      case "kill": await killFeature(db, admin.userId, str(b.key), b.killed === true, reason); break;
      case "requestSupport":
        result = await requestSupportAccess(db, admin.userId, str(b.tenantId), reason, Number(b.minutes) || 30); break;
      case "saveFlag":
        await asUser(db, admin.userId, (tx) => tx.query(
          `insert into public.feature_flags (key, description, enabled, rollout_percent) values ($1, $2, $3, $4)
           on conflict (key) do update set description = excluded.description, enabled = excluded.enabled,
             rollout_percent = excluded.rollout_percent, updated_at = now()`,
          [str(b.key, 60), str(b.description, 200) || str(b.key, 60), b.enabled === true, Math.max(0, Math.min(100, Number(b.rolloutPercent) || 0))])); break;
      case "setOverride":
        await asUser(db, admin.userId, (tx) => b.enabled === null
          ? tx.query("delete from public.feature_flag_overrides where flag_key = $1 and scope = $2 and scope_id = $3", [str(b.key), str(b.scope), str(b.scopeId)])
          : tx.query(`insert into public.feature_flag_overrides (flag_key, scope, scope_id, enabled) values ($1, $2, $3, $4)
                      on conflict (flag_key, scope, scope_id) do update set enabled = excluded.enabled`, [str(b.key), str(b.scope), str(b.scopeId), b.enabled === true])); break;
      case "saveLasa":
        await saveLasa(db, admin.userId, str(b.name, 80), str(b.display, 80), str(b.group, 60), reason); break;
      case "reviewAlias": await reviewAlias(db, admin.userId, Number(b.id), b.approve === true); break;
      case "changePlan": await changePlan(db, admin.userId, str(b.tenantId), str(b.planId, 40), reason); break;
      case "issueInvoice": result = await issueInvoice(db, admin.userId, str(b.tenantId), Number(b.cycles) || 1); break;
      case "payInvoice": {
        const method = str(b.method, 20);
        if (!METHODS.includes(method)) return NextResponse.json({ error: "choose a payment method" }, { status: 400 });
        const ref = str(b.reference, 80);
        if (ref.length < 3) return NextResponse.json({ error: "enter the payment reference" }, { status: 400 });
        const proof = str(b.proofPath, 200);
        if (proof && !/^proofs\/[0-9a-f-]{36}\.(jpg|png|pdf)$/.test(proof)) return NextResponse.json({ error: "bad proof file" }, { status: 400 });
        result = { coveredUntil: await payInvoice(db, admin.userId, str(b.id), method, ref, proof || null) }; break;
      }
      case "voidInvoice": await voidInvoice(db, admin.userId, str(b.id), reason); break;
      case "creditNote": {
        const amount = Math.round(Number(b.amountPaisa));
        if (!Number.isSafeInteger(amount) || amount <= 0) return NextResponse.json({ error: "enter an amount" }, { status: 400 });
        result = await issueCreditNote(db, admin.userId, str(b.id), amount, reason); break;
      }
      case "saveTemplate": {
        const lang = str(b.lang, 2);
        if (lang !== "en" && lang !== "ur") return NextResponse.json({ error: "language must be en or ur" }, { status: 400 });
        // Check placeholders render before saving: a notice must never go out with a blank.
        const { renderTemplate, templateVariables } = await import("@mtk/domain");
        const sample = Object.fromEntries([...templateVariables(str(b.subject, 200)), ...templateVariables(str(b.body, 1000))].map((v) => [v, "x"]));
        const allowed = ["pharmacy", "periodEnd", "sellUntil", "amount", "receipt"];
        const unknown = Object.keys(sample).filter((v) => !allowed.includes(v));
        if (unknown.length) return NextResponse.json({ error: `unknown placeholder(s): ${unknown.join(", ")}` }, { status: 400 });
        renderTemplate(str(b.body, 1000), sample);
        await asUser(db, admin.userId, (tx) => tx.query(
          `update public.notice_templates set subject = $3, body = $4, version = version + 1, updated_by = auth.uid(), updated_at = now()
            where template = $1 and lang = $2`, [str(b.template, 80), lang, str(b.subject, 200), str(b.body, 1000)]));
        break;
      }
      default: return NextResponse.json({ error: "unknown action" }, { status: 400 });
    }
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: err.status });
    const e = err as { code?: string; message?: string };
    if (e?.code === "42501") return NextResponse.json({ error: "your admin role cannot do that" }, { status: 403 });
    // Business-rule refusals from the database are shown as-is; they carry no secrets.
    if (e?.code === "P0001" || e?.code === "23514" || e?.code === "22P02") return NextResponse.json({ error: e.message }, { status: 400 });
    log.error("admin action failed", err);
    return NextResponse.json({ error: "action failed" }, { status: 500 });
  }
}
