import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { averageCost, balancesByItem, checkAvailable, countDifference, periodTotals, quantityAt, runningQuantities, stockStatus, type StockMove } from "./stock";

const d = (v: number | string) => new Decimal(v);
const day = (s: string) => new Date(`${s}T00:00:00Z`);
const mv = (id: string, date: string, type: StockMove["type"], loc: string, qty: number, price: number | null = null, item = "cim"): StockMove => ({
  id,
  itemId: item,
  locationId: loc,
  date: day(date),
  type,
  quantity: d(qty),
  unitPrice: price == null ? null : d(price),
});

// Çimento: depoya 100 torba (250 TL) ve 50 torba (280 TL); şantiyeye 60 torba transfer; şantiyede 45 kullanım; sayımda 2 eksik
const moves = [
  mv("1", "2026-11-01", "IN", "depo", 100, 250),
  mv("2", "2026-11-10", "IN", "depo", 50, 280),
  mv("3", "2026-11-12", "TRANSFER", "depo", -60),
  mv("4", "2026-11-12", "TRANSFER", "santiye", 60),
  mv("5", "2026-11-20", "OUT", "santiye", -45),
  mv("6", "2026-12-01", "COUNT", "santiye", -2),
  mv("7", "2026-12-02", "IN", "depo", 10, null, "demir"),
];

describe("stok", () => {
  it("yer bazında miktar", () => {
    expect(quantityAt(moves, "cim", "depo").toString()).toBe("90");
    expect(quantityAt(moves, "cim", "santiye").toString()).toBe("13");
    expect(quantityAt(moves, "cim", "santiye", day("2026-11-15")).toString()).toBe("60");
    const b = balancesByItem(moves);
    expect([...b.get("cim")!.entries()].map(([k, v]) => [k, v.toString()])).toEqual([
      ["depo", "90"],
      ["santiye", "13"],
    ]);
    expect(b.get("demir")!.get("depo")!.toString()).toBe("10");
  });

  it("ağırlıklı ortalama maliyet: yalnız fiyatlı girişler", () => {
    expect(averageCost(moves.filter((m) => m.itemId === "cim"))?.toString()).toBe("260");
    expect(averageCost(moves.filter((m) => m.itemId === "demir"))).toBeNull();
  });

  it("sayım farkı ve yeterli stok kontrolü", () => {
    expect(countDifference(d(11), d(13)).toString()).toBe("-2");
    expect(checkAvailable(d(13), d(5), "torba", "Şantiye")).toBeNull();
    expect(checkAvailable(d(13), d(20), "torba", "Şantiye")).toMatch(/mevcut 13 torba, istenen 20 torba/);
    expect(checkAvailable(d(13), d(0), "torba", "Şantiye")).toMatch(/sıfırdan büyük/);
  });

  it("kritik stok", () => {
    expect(stockStatus(d(0), d(20))).toBe("OUT");
    expect(stockStatus(d(0), null)).toBe("OK");
    expect(stockStatus(d(15), d(20))).toBe("LOW");
    expect(stockStatus(d(25), d(20))).toBe("OK");
  });

  it("yürüyen miktar yer bazında ve dönem toplamları", () => {
    const r = runningQuantities(moves.filter((m) => m.itemId === "cim"));
    expect(r.map((m) => [m.id, m.balance.toString()])).toEqual([
      ["1", "100"],
      ["2", "150"],
      ["3", "90"],
      ["4", "60"],
      ["5", "15"],
      ["6", "13"],
    ]);
    const t = periodTotals(moves.filter((m) => m.itemId === "cim"), day("2026-11-05"));
    expect([t.inQty.toString(), t.outQty.toString(), t.countQty.toString()]).toEqual(["50", "45", "-2"]);
  });
});
