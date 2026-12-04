import { describe, expect, it } from "vitest";
import {
  unitLabel,
  allocate,
  formatPKR,
  fromBaseUnits,
  mulDivRound,
  parseQuantity,
  parseRupees,
  percentOf,
  toBaseUnits,
  type PackConversion,
} from "../src/index";

const TAB_BOX: PackConversion = {
  version: 1,
  levels: [
    { unit: "box", key: "b", contains: 10, sellable: true },
    { unit: "strip", key: "s", contains: 10, sellable: true },
    { unit: "tablet", key: "t", sellable: true },
  ],
};

describe("money", () => {
  it("parses and formats PKR without floats", () => {
    expect(parseRupees("1,250.5")).toBe(125_050);
    expect(parseRupees("PKR 450")).toBe(45_000);
    expect(parseRupees("Rs. 0.07")).toBe(7);
    expect(() => parseRupees("12.345")).toThrow();
    expect(formatPKR(125_000)).toBe("PKR 1,250.00");
    expect(formatPKR(-5)).toBe("-PKR 0.05");
  });

  it("rounds half-up once", () => {
    expect(mulDivRound(10_000, 1, 3)).toBe(3_333);
    expect(mulDivRound(5, 1, 2)).toBe(3);
    expect(mulDivRound(-5, 1, 2)).toBe(-3);
    expect(percentOf(10_000, 1_250)).toBe(1_250);
  });

  it("splits PKR 100 three ways with no lost paisa (Master §4 example)", () => {
    const parts = allocate(10_000, [1, 1, 1]);
    expect(parts).toEqual([3_334, 3_333, 3_333]);
    expect(parts.reduce((a, b) => a + b)).toBe(10_000);
  });

  it("allocation always sums exactly", () => {
    for (let total = -503; total < 2_000; total += 37) {
      const parts = allocate(total, [3, 7, 11, 0, 2]);
      expect(parts.reduce((a, b) => a + b)).toBe(total);
      expect(parts[3]).toBe(0);
    }
  });
});

describe("units", () => {
  it("1 box + 2 strips + 3 tablets = 123 tablets (Master §1 workflow 1)", () => {
    expect(toBaseUnits(TAB_BOX, { box: 1, strip: 2, tablet: 3 })).toBe(123);
    expect(fromBaseUnits(TAB_BOX, 123)).toEqual({ box: 1, strip: 2, tablet: 3 });
  });

  it("parses fast counter entry", () => {
    expect(parseQuantity(TAB_BOX, "1b 2s 3t", "strip")).toEqual({ box: 1, strip: 2, tablet: 3 });
    expect(parseQuantity(TAB_BOX, "1b2s", "strip")).toEqual({ box: 1, strip: 2 });
    expect(parseQuantity(TAB_BOX, "4", "strip")).toEqual({ strip: 4 });
    expect(parseQuantity(TAB_BOX, "2 strip", "strip")).toEqual({ strip: 2 });
    expect(() => parseQuantity(TAB_BOX, "2x", "strip")).toThrow(/unknown unit/);
    expect(() => parseQuantity(TAB_BOX, "abc", "strip")).toThrow();
  });

  it("rejects unsellable units when required", () => {
    const sealed: PackConversion = { version: 2, levels: [{ unit: "bottle", key: "b", sellable: true }] };
    expect(toBaseUnits(sealed, { bottle: 2 })).toBe(2);
    const noLoose: PackConversion = {
      version: 1,
      levels: [
        { unit: "box", key: "b", contains: 10, sellable: true },
        { unit: "strip", key: "s", sellable: false },
      ],
    };
    expect(() => toBaseUnits(noLoose, { strip: 1 }, { requireSellable: true })).toThrow(/not a permitted/);
  });
});

describe("unitLabel", () => {
  it("pluralises pharmacy units correctly", () => {
    expect([unitLabel("box", 1), unitLabel("box", 2), unitLabel("strip", 0), unitLabel("tablet", 20), unitLabel("bottle", 3), unitLabel("pouch", 2)])
      .toEqual(["box", "boxes", "strips", "tablets", "bottles", "pouches"]);
  });
});
