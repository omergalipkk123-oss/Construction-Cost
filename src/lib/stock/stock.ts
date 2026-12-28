// Stok (saf modül): yer bazında miktar, ortalama birim maliyet, stok değeri, sayım farkı ve
// kritik stok. Miktarlar işaretlidir (o yerde giriş artı, çıkış eksi). Hesaplar decimal.js ile.
import Decimal from "decimal.js";

const zero = () => new Decimal(0);
const dayMs = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

export type StockMove = {
  id: string;
  itemId: string;
  locationId: string;
  date: Date;
  type: "IN" | "OUT" | "TRANSFER" | "COUNT";
  quantity: Decimal;
  unitPrice: Decimal | null;
  createdAt?: Date;
};

/** Yerdeki miktar (`asOf` verilirse o gün dahil). */
export function quantityAt(moves: readonly StockMove[], itemId: string, locationId: string, asOf?: Date): Decimal {
  const limit = asOf ? dayMs(asOf) : Infinity;
  return moves.filter((m) => m.itemId === itemId && m.locationId === locationId && dayMs(m.date) <= limit).reduce((s, m) => s.plus(m.quantity), zero());
}

/** Malzeme → yer → miktar; sıfır olan yerler atlanır. */
export function balancesByItem(moves: readonly StockMove[]): Map<string, Map<string, Decimal>> {
  const out = new Map<string, Map<string, Decimal>>();
  for (const m of moves) {
    const byLoc = out.get(m.itemId) ?? new Map<string, Decimal>();
    byLoc.set(m.locationId, (byLoc.get(m.locationId) ?? zero()).plus(m.quantity));
    out.set(m.itemId, byLoc);
  }
  for (const byLoc of out.values()) for (const [loc, q] of byLoc) if (q.isZero()) byLoc.delete(loc);
  return out;
}

/**
 * Ağırlıklı ortalama birim maliyet: fiyatı girilmiş girişlerin Σ(miktar × fiyat) ÷ Σ miktar.
 * Fiyatsız giriş yoksa null. (Transfer ve sayım maliyeti değiştirmez.)
 */
export function averageCost(moves: readonly StockMove[]): Decimal | null {
  const priced = moves.filter((m) => m.type === "IN" && m.unitPrice && m.quantity.gt(0));
  const qty = priced.reduce((s, m) => s.plus(m.quantity), zero());
  if (qty.lte(0)) return null;
  return priced
    .reduce((s, m) => s.plus(m.quantity.times(m.unitPrice!)), zero())
    .div(qty)
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
}

/** Sayım farkı: sayılan − kayıttaki (artı ise fazla çıktı, eksi ise eksik). */
export function countDifference(counted: Decimal, recorded: Decimal): Decimal {
  return counted.minus(recorded);
}

/** Çıkış veya transferde yeterli stok var mı; yoksa kullanıcıya gösterilecek mesaj. */
export function checkAvailable(available: Decimal, quantity: Decimal, unit: string, place: string): string | null {
  if (quantity.lte(0)) return "Miktar sıfırdan büyük olmalı.";
  if (quantity.gt(available)) return `${place} yerinde yeterli stok yok: mevcut ${available.toString()} ${unit}, istenen ${quantity.toString()} ${unit}.`;
  return null;
}

export type StockStatus = "OUT" | "LOW" | "OK";

/** Kritik stok durumu: bitti (≤ 0), azaldı (< en az), yeterli. */
export function stockStatus(total: Decimal, minQuantity: Decimal | null): StockStatus {
  if (total.lte(0)) return minQuantity ? "OUT" : "OK";
  if (minQuantity && total.lt(minQuantity)) return "LOW";
  return "OK";
}

/** Bir malzemenin bir yerdeki hareketleri tarih sırasıyla ve her birinden sonraki miktar. */
export function runningQuantities<T extends StockMove>(moves: readonly T[]): (T & { balance: Decimal })[] {
  const sorted = [...moves].sort((a, b) => dayMs(a.date) - dayMs(b.date) || (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
  const running = new Map<string, Decimal>();
  return sorted.map((m) => {
    const b = (running.get(m.locationId) ?? zero()).plus(m.quantity);
    running.set(m.locationId, b);
    return { ...m, balance: b };
  });
}

/** Malzemenin dönem içindeki toplam giriş ve çıkışı (transferler hariç; sayım ayrı). */
export function periodTotals(moves: readonly StockMove[], from: Date): { inQty: Decimal; outQty: Decimal; countQty: Decimal } {
  const f = dayMs(from);
  const recent = moves.filter((m) => dayMs(m.date) >= f);
  return {
    inQty: recent.filter((m) => m.type === "IN").reduce((s, m) => s.plus(m.quantity), zero()),
    outQty: recent.filter((m) => m.type === "OUT").reduce((s, m) => s.minus(m.quantity), zero()),
    countQty: recent.filter((m) => m.type === "COUNT").reduce((s, m) => s.plus(m.quantity), zero()),
  };
}

export const STOCK_UNITS = ["adet", "kg", "ton", "m", "m²", "m³", "torba", "paket", "kutu", "lt", "rulo", "palet", "takım"] as const;
