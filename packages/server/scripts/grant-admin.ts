// Make an existing Supabase Auth account an MTK Meds platform admin:
//   pnpm admin:grant you@mtkmeds.com super_admin
// Create the account first (Supabase dashboard → Authentication → Add user, or an invite).
// The admin then signs in at /admin/login and sets up an authenticator on first sign-in.
// Needs MIGRATION_DATABASE_URL or the Management API token (operator access, never the app).
import { grantPlatformAdmin } from "../src/admins.ts";
import { connect } from "./connect.ts";

const ROLES = ["super_admin", "verification", "support", "billing", "catalogue_steward", "safety_officer", "auditor"] as const;
const [email, role = "super_admin"] = process.argv.slice(2);
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !(ROLES as readonly string[]).includes(role)) {
  console.error(`usage: pnpm admin:grant <email> [${ROLES.join("|")}]`);
  process.exit(2);
}
const { db, via, close } = connect();
try {
  const id = await grantPlatformAdmin(db, email.toLowerCase(), role as (typeof ROLES)[number]);
  console.log(`${email} is now ${role} (user ${id}) via ${via}. Next: sign in at /admin/login and scan the authenticator QR code.`);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await close();
}
