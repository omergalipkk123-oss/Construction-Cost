import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { DEFAULT_GROUP_SHARES, estimateCost, inflateUnitCost, monthsBetween, sharesFromActuals, type EstimateInput } from "./estimate";

const d = (v: number | string) => new Decimal(v);

const base: EstimateInput = {
  footprint: d(250),
  floors: 5,
  basements: 1,
  basementArea: null,
  unitCost: d(20_000),
  basementFactor: d(1),
  extraCosts: d(500_000),
  contingencyPercent: d(5),
  netRatioPercent: d(75),
  avgUnitNet: d(94),
  salePricePerNet: null,
  landownerSharePercent: d(0),
  shares: DEFAULT_GROUP_SHARES.map((g) => ({ ...g, percent: d(g.percent) })),
};

describe("tabla alanından maliyet tahmini", () => {
  it("varsayılan dağılım toplamı 100", () => {
    expect(DEFAULT_GROUP_SHARES.reduce((s, g) => s + g.percent, 0)).toBe(100);
  });

  it("inşaat alanı, maliyet ve m² maliyeti", () => {
    const r = estimateCost(base);
    expect(r.aboveArea.toString()).toBe("1250");
    expect(r.basementTotal.toString()).toBe("250");
    expect(r.constructionArea.toString()).toBe("1500");
    expect(r.constructionCost.toString()).toBe("30000000");
    expect(r.contingency.toString()).toBe("1500000");
    expect(r.total.toString()).toBe("32000000");
    expect(r.perConstructionM2?.toString()).toBe("21333.33");
    expect(r.netArea.toString()).toBe("937.5");
    expect(r.unitsEstimate).toBe(9);
    expect(r.revenue).toBeNull();
    expect(r.warnings).toEqual([]);
    expect(r.breakdown.reduce((s, b) => s.plus(b.amount), d(0)).toString()).toBe("30000000");
    expect(r.breakdown.find((b) => b.code === "05")?.amount.toString()).toBe("9600000");
  });

  it("bodrum alanı ve katsayısı, arsa sahibi payı, satış ve kâr", () => {
    const r = estimateCost({ ...base, basementArea: d(400), basements: 2, basementFactor: d(1.2), extraCosts: d(0), contingencyPercent: d(0), landownerSharePercent: d(40), salePricePerNet: d(60_000) });
    expect(r.basementTotal.toString()).toBe("800");
    expect(r.constructionCost.toString()).toBe(String(1250 * 20_000 + 800 * 20_000 * 1.2));
    expect(r.contractorNetArea.toString()).toBe("562.5");
    expect(r.revenue?.toString()).toBe("33750000");
    expect(r.profit?.toString()).toBe(String(33_750_000 - 44_200_000));
    expect(r.margin?.toString()).toBe("-31");
  });

  it("oran toplamı 100 değilse uyarı ve oranlama", () => {
    const r = estimateCost({ ...base, shares: [{ code: "05", name: "Kaba", percent: d(30) }, { code: "08", name: "İnce", percent: d(10) }] });
    expect(r.warnings[0]).toMatch(/%40/);
    expect(r.breakdown.map((b) => b.amount.toString())).toEqual(["22500000", "7500000"]);
  });

  it("enflasyonla güncelleme ve ay farkı", () => {
    expect(inflateUnitCost(d(10_000), d(2), 12).toString()).toBe("12682.42");
    expect(inflateUnitCost(d(10_000), d(2), 0).toString()).toBe("10000");
    expect(monthsBetween(new Date("2025-06-15T00:00:00Z"), new Date("2026-03-01T00:00:00Z"))).toBe(9);
  });

  it("gerçekleşen harcamadan dağılım", () => {
    const s = sharesFromActuals(new Map([["05", d(600)], ["08", d(400)], ["01", d(5_000)]]), new Map());
    expect(s?.find((g) => g.code === "05")?.percent.toString()).toBe("60");
    expect(s?.find((g) => g.code === "03")?.percent.toString()).toBe("0");
    expect(sharesFromActuals(new Map(), new Map())).toBeNull();
  });
});
