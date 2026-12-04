import { describe, expect, it } from "vitest";
import { alternativesFor, canSwitchToAlternative, khataReminderDue, khataReminderText, normaliseAlias, signWebhook, verifyWebhook } from "../src/index";

const item = (id: string, brand: string, ingredients: string[], strength: string, form: string, available = 10) => ({
  id, brand, ingredients, strength, form, codes: [], aliases: [],
  lots: [{ id: `${id}-l`, batch: "B", expiry: "2028-01-31", available, status: "eligible" as const }],
});

describe("alternatives (pharmacist decides)", () => {
  const paracil = item("a", "Paracil", ["Paracetamol"], "500 mg", "tablet");
  const catalog = [
    paracil,
    item("b", "Panadolo", ["paracetamol"], "500 mg", "tablet"),
    item("c", "Panadolo Extra", ["paracetamol", "caffeine"], "500 mg", "tablet"),
    item("d", "Paracil", ["paracetamol"], "1000 mg", "tablet"),
    item("e", "Calpol Demo", ["paracetamol"], "500 mg", "syrup"),
    item("f", "Out of stock", ["paracetamol"], "500 mg", "tablet", 0),
  ];
  it("offers only same molecules, strength and form, in stock", () => {
    expect(alternativesFor(paracil, catalog, "2026-12-04").map((x) => x.id)).toEqual(["b"]);
  });
  it("only pharmacists and owners may switch", () => {
    expect(canSwitchToAlternative("pharmacist")).toBe(true);
    expect(canSwitchToAlternative("cashier")).toBe(false);
  });
  it("normalises aliases and refuses scripts or symbols", () => {
    expect(normaliseAlias("  Pana  Dol ")).toBe("pana dol");
    expect(normaliseAlias("پیناڈول")).toBeNull();
    expect(normaliseAlias("x")).toBeNull();
  });
});

describe("khata reminders", () => {
  it("mention only the amount and pharmacy", () => {
    const t = khataReminderText({ customerName: "Ali", pharmacy: "Al-Shifa", balancePaisa: 125_000 });
    expect(t.romanUrdu).toContain("1,250.00");
    expect(t.english).toBe("Dear Ali, your account balance at Al-Shifa is PKR 1,250.00. Thank you.");
  });
  it("are due weekly while money is owed", () => {
    const now = new Date("2026-12-10T10:00:00Z");
    expect(khataReminderDue(0, null, now)).toBe(false);
    expect(khataReminderDue(100, null, now)).toBe(true);
    expect(khataReminderDue(100, "2026-12-05T10:00:00Z", now)).toBe(false);
    expect(khataReminderDue(100, "2026-12-03T10:00:00Z", now)).toBe(true);
  });
});

describe("webhook signatures", () => {
  it("accept a fresh correct signature and refuse tampering, wrong secret and replays", async () => {
    const now = new Date("2026-12-04T10:00:00Z");
    const ts = String(Math.floor(now.getTime() / 1000));
    const body = '{"id":"ev1","kind":"qr.paid"}';
    const sig = await signWebhook("s3cret", ts, body);
    expect(await verifyWebhook("s3cret", ts, body, sig, now)).toBe(true);
    expect(await verifyWebhook("s3cret", ts, body.replace("ev1", "ev2"), sig, now)).toBe(false);
    expect(await verifyWebhook("other", ts, body, sig, now)).toBe(false);
    expect(await verifyWebhook("s3cret", ts, body, sig, new Date(now.getTime() + 301_000))).toBe(false);
    expect(await verifyWebhook("", ts, body, sig, now)).toBe(false);
  });
});
