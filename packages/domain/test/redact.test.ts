import { describe, expect, it } from "vitest";
import { describeError, redact } from "../src/redact";

describe("log redaction", () => {
  it("removes phone numbers, e-mails, tokens and Postgres key values", () => {
    const pgErr = Object.assign(new Error('duplicate key value violates unique constraint "customers_phone_key" Key (tenant_id, phone)=(7f0c, 0300-1234567) already exists'), { code: "23505", detail: "Key (phone)=(03001234567)" });
    const d = describeError(pgErr);
    expect(d.code).toBe("23505");
    expect(d.message).not.toMatch(/0300|1234567/);
    expect(JSON.stringify(d)).not.toContain("detail");
    expect(redact("invite failed for ali.khan@example.pk")).toBe("invite failed for [email]");
    expect(redact("call +923249919301 or 0324 9919301")).toBe("call [phone] or [phone]");
    expect(redact("Authorization: Bearer eyJhbGciOi.eyJzdWIi.c2lnbmF0dXJl")).not.toContain("eyJ");
    expect(redact('password="hunter2hunter2"')).not.toContain("hunter2");
  });

  it("keeps ordinary messages readable and short", () => {
    expect(redact("connect ECONNREFUSED")).toBe("connect ECONNREFUSED");
    expect(redact("x".repeat(900)).length).toBeLessThanOrEqual(501);
    expect(describeError("plain string").name).toBe("string");
  });
});
