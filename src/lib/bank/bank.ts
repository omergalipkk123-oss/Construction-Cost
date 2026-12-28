// Banka hesapları (saf modül): bakiye, yürüyen bakiye, aylık giriş/çıkış ve bakiye eşitleme farkı.
// Hareket tutarları işaretlidir: giriş artı, çıkış eksi. Para decimal.js ile.
import Decimal from "decimal.js";

const zero = () => new Decimal(0);
const dayMs = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

export type BankTx = { id: string; date: Date; amount: Decimal; createdAt?: Date };

/** Hareketin işaretli tutarı: giriş (IN) artı, çıkış (OUT) eksi. Tutar pozitif girilir. */
export function signedAmount(direction: "IN" | "OUT", amount: Decimal): Decimal {
  return direction === "IN" ? amount.abs() : amount.abs().neg();
}

/** Bakiye = açılış bakiyesi + hareketlerin toplamı (`asOf` verilirse o gün dahil). */
export function accountBalance(opening: Decimal, txs: readonly BankTx[], asOf?: Date): Decimal {
  const limit = asOf ? dayMs(asOf) : Infinity;
  return txs.filter((t) => dayMs(t.date) <= limit).reduce((s, t) => s.plus(t.amount), opening);
}

/** Hareketler tarih sırasıyla ve her birinden sonraki bakiye (ekranda en yeni üstte gösterilir). */
export function runningBalances<T extends BankTx>(opening: Decimal, txs: readonly T[]): (T & { balance: Decimal })[] {
  const sorted = [...txs].sort((a, b) => dayMs(a.date) - dayMs(b.date) || (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
  let balance = opening;
  return sorted.map((t) => {
    balance = balance.plus(t.amount);
    return { ...t, balance };
  });
}

/** Ay ay giriş, çıkış ve ay sonu bakiyesi ("YYYY-MM"). Hiç hareket olmayan aylar atlanır. */
export function monthlySummary(opening: Decimal, txs: readonly BankTx[]): { month: string; inflow: Decimal; outflow: Decimal; end: Decimal }[] {
  const byMonth = new Map<string, { inflow: Decimal; outflow: Decimal }>();
  for (const t of txs) {
    const key = t.date.toISOString().slice(0, 7);
    const m = byMonth.get(key) ?? { inflow: zero(), outflow: zero() };
    if (t.amount.isPositive()) m.inflow = m.inflow.plus(t.amount);
    else m.outflow = m.outflow.plus(t.amount.neg());
    byMonth.set(key, m);
  }
  let end = opening;
  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, m]) => {
      end = end.plus(m.inflow).minus(m.outflow);
      return { month, inflow: m.inflow, outflow: m.outflow, end };
    });
}

/** Bakiye eşitleme farkı: bankadaki gerçek bakiye − programdaki bakiye (0 ise düzeltme gerekmez). */
export function reconcileDifference(actual: Decimal, computed: Decimal): Decimal {
  return actual.minus(computed);
}

/**
 * Virman tutarları. Aynı para biriminde giren = çıkan. Farklı para biriminde giren tutar ayrıca
 * girilmelidir (ör. 1.000 USD çıktı, 38.500 TL girdi).
 */
export function transferAmounts(
  from: { currency: string },
  to: { currency: string },
  amountOut: Decimal,
  amountIn: Decimal | null,
): { out: Decimal; in: Decimal; error: string | null } {
  if (amountOut.lte(0)) return { out: amountOut, in: amountIn ?? amountOut, error: "Virman tutarı sıfırdan büyük olmalı." };
  if (from.currency === to.currency) return { out: amountOut.neg(), in: amountOut, error: null };
  if (!amountIn || amountIn.lte(0)) return { out: amountOut.neg(), in: zero(), error: "Hesapların para birimi farklı; hesaba giren tutarı da yazın." };
  return { out: amountOut.neg(), in: amountIn, error: null };
}
