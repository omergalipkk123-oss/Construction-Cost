import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { accountBalance, monthlySummary, reconcileDifference, runningBalances, signedAmount, transferAmounts } from "./bank";

const d = (v: number | string) => new Decimal(v);
const day = (s: string) => new Date(`${s}T00:00:00Z`);

const txs = [
  { id: "1", date: day("2026-01-05"), amount: d(500_000) },
  { id: "2", date: day("2026-01-20"), amount: d(-120_000.5) },
  { id: "3", date: day("2026-02-02"), amount: d(-80_000) },
  { id: "4", date: day("2026-01-20"), amount: d(10_000), createdAt: new Date("2026-01-20T12:00:00Z") },
];

describe("banka hesapları", () => {
  it("işaretli tutar: giriş artı, çıkış eksi", () => {
    expect(signedAmount("IN", d(100)).toString()).toBe("100");
    expect(signedAmount("OUT", d(100)).toString()).toBe("-100");
    expect(signedAmount("OUT", d(-100)).toString()).toBe("-100");
  });

  it("bakiye ve belirli tarihteki bakiye", () => {
    expect(accountBalance(d(1_000), txs).toString()).toBe("310999.5");
    expect(accountBalance(d(1_000), txs, day("2026-01-31")).toString()).toBe("390999.5");
    expect(accountBalance(d(1_000), txs, day("2026-01-04")).toString()).toBe("1000");
  });

  it("yürüyen bakiye tarih ve giriş sırasıyla", () => {
    const r = runningBalances(d(0), txs);
    expect(r.map((t) => [t.id, t.balance.toString()])).toEqual([
      ["1", "500000"],
      ["2", "379999.5"],
      ["4", "389999.5"],
      ["3", "309999.5"],
    ]);
  });

  it("aylık özet", () => {
    expect(monthlySummary(d(0), txs).map((m) => [m.month, m.inflow.toString(), m.outflow.toString(), m.end.toString()])).toEqual([
      ["2026-01", "510000", "120000.5", "389999.5"],
      ["2026-02", "0", "80000", "309999.5"],
    ]);
  });

  it("bakiye eşitleme farkı", () => {
    expect(reconcileDifference(d(305_000), d(309_999.5)).toString()).toBe("-4999.5");
  });

  it("virman: aynı para birimi ve farklı para birimi", () => {
    const tl = { currency: "TRY" };
    const usd = { currency: "USD" };
    const same = transferAmounts(tl, tl, d(1_000), null);
    expect([same.out.toString(), same.in.toString(), same.error]).toEqual(["-1000", "1000", null]);
    expect(transferAmounts(usd, tl, d(1_000), null).error).toMatch(/para birimi farklı/);
    const fx = transferAmounts(usd, tl, d(1_000), d(38_500));
    expect([fx.out.toString(), fx.in.toString(), fx.error]).toEqual(["-1000", "38500", null]);
    expect(transferAmounts(tl, tl, d(0), null).error).toMatch(/sıfırdan büyük/);
  });
});
