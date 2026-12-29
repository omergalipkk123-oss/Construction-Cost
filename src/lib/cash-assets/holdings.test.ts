import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { computeHolding, quantityOn, valuation } from "./holdings";

const d = (v: number | string) => new Decimal(v);
const day = (s: string) => new Date(`${s}T00:00:00Z`);
const buy = (id: string, date: string, q: number, p: number) => ({ id, date: day(date), type: "BUY" as const, quantity: d(q), unitPrice: d(p) });
const sell = (id: string, date: string, q: number, p: number) => ({ id, date: day(date), type: "SELL" as const, quantity: d(q), unitPrice: d(p) });

describe("kasa döviz / altın", () => {
  it("alışların maliyeti, ortalaması ve güncel kurla kâr", () => {
    const h = computeHolding([buy("a", "2026-01-10", 1000, 30), buy("b", "2026-06-01", 500, 36)]);
    expect(h.quantity.toString()).toBe("1500");
    expect(h.cost.toString()).toBe("48000");
    expect(h.averagePrice?.toString()).toBe("32");
    const v = valuation(h, d(40));
    expect(v.value?.toString()).toBe("60000");
    expect(v.gain?.toString()).toBe("12000");
    expect(v.gainPct?.toString()).toBe("25");
  });

  it("satış en eski alıştan düşer (FIFO), gerçekleşen kâr", () => {
    const h = computeHolding([buy("a", "2026-01-10", 1000, 30), buy("b", "2026-06-01", 500, 36), sell("s", "2026-07-01", 1200, 38)]);
    // 1000×30 + 200×36 = 37.200 maliyet; 1200×38 = 45.600 → +8.400
    expect(h.sales[0].cost.toString()).toBe("37200");
    expect(h.realized.toString()).toBe("8400");
    expect(h.lots).toHaveLength(1);
    expect(h.lots[0].tradeId).toBe("b");
    expect(h.lots[0].quantity.toString()).toBe("300");
    expect(h.cost.toString()).toBe("10800");
    expect(h.error).toBeNull();
  });

  it("zararına satış ve eldekinden fazla satış uyarısı", () => {
    const h = computeHolding([buy("a", "2026-01-10", 10, 3000), sell("s", "2026-02-01", 4, 2800), sell("t", "2026-03-01", 8, 3100)]);
    expect(h.sales[0].gain.toString()).toBe("-800");
    expect(h.error).toContain("2026-03-01");
    expect(h.quantity.toString()).toBe("0");
  });

  it("aynı gün alış satıştan önce işlenir; tarihteki miktar", () => {
    const trades = [sell("s", "2026-01-10", 5, 10), buy("a", "2026-01-10", 5, 8)];
    expect(computeHolding(trades).error).toBeNull();
    expect(quantityOn([buy("a", "2026-01-10", 5, 8), sell("s", "2026-02-10", 2, 9)], day("2026-02-01")).toString()).toBe("5");
  });

  it("fiyat yoksa değer hesaplanmaz", () => {
    expect(valuation({ quantity: d(3), cost: d(10) }, null).value).toBeNull();
  });
});
