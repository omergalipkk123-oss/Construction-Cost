import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { barterState, splitBarter } from "./barter";

const d = (v: string | number) => new Decimal(v);
const money = (v: Decimal) => v.toFixed(2);

describe("takas (barter)", () => {
  it("satış bedeli nakit ve takas olarak bölünür", () => {
    const r = splitBarter(d(3_000_000), d(1_450_000));
    expect(r.error).toBeNull();
    expect(money(r.cash)).toBe("1550000.00");
    expect(money(r.barter)).toBe("1450000.00");
  });

  it("takassız satışta nakit kısım toplamın tamamı", () => {
    const r = splitBarter(d(3_300_000), d(0));
    expect(r.error).toBeNull();
    expect(money(r.cash)).toBe("3300000.00");
  });

  it("tamamı takas olabilir; toplamı aşamaz, negatif olamaz", () => {
    expect(money(splitBarter(d(2_000_000), d(2_000_000)).cash)).toBe("0.00");
    expect(splitBarter(d(2_000_000), d("2000000.01")).error).toMatch(/aşamaz/);
    expect(splitBarter(d(2_000_000), d(-1)).error).toMatch(/negatif/);
  });

  it("mahsuplar takas bakiyesinden düşer", () => {
    const s = barterState(d(1_450_000), [{ amount: d(400_000) }, { amount: d("250000.50") }]);
    expect(money(s.settled)).toBe("650000.50");
    expect(money(s.remaining)).toBe("799999.50");
    expect(money(s.over)).toBe("0.00");
  });

  it("anlaşılandan fazla mahsup ayrıca gösterilir, bakiye eksiye düşmez", () => {
    const s = barterState(d(550_000), [{ amount: d(600_000) }]);
    expect(money(s.remaining)).toBe("0.00");
    expect(money(s.over)).toBe("50000.00");
  });
});
