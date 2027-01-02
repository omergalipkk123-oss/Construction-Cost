// Kasadaki döviz ve altın: alış / satış hareketlerinden eldeki miktar, maliyet ve kâr / zarar.
// İlk giren ilk çıkar (FIFO): satış en eski alıştan düşer, her alışın kalan kısmı kendi kuruyla izlenir.
import Decimal from "decimal.js";

export type AssetTrade = {
  id: string;
  date: Date;
  type: "BUY" | "SELL";
  quantity: Decimal;
  /** Birim başına TL */
  unitPrice: Decimal;
  createdAt?: Date;
};

export type OpenLot = {
  tradeId: string;
  date: Date;
  unitPrice: Decimal;
  quantity: Decimal;
  cost: Decimal;
};
export type ClosedSale = {
  tradeId: string;
  date: Date;
  quantity: Decimal;
  unitPrice: Decimal;
  proceeds: Decimal;
  cost: Decimal;
  gain: Decimal;
};

export type Holding = {
  quantity: Decimal;
  /** Eldeki miktarın alış maliyeti (TL) */
  cost: Decimal;
  /** Eldekinin ortalama alış fiyatı */
  averagePrice: Decimal | null;
  lots: OpenLot[];
  sales: ClosedSale[];
  /** Satışlardan gerçekleşen kâr / zarar */
  realized: Decimal;
};

export const QTY_EPS = new Decimal("0.00005");

function sortTrades(trades: AssetTrade[]) {
  return [...trades].sort(
    (a, b) =>
      a.date.getTime() - b.date.getTime() ||
      (a.type === b.type ? 0 : a.type === "BUY" ? -1 : 1) ||
      (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0),
  );
}

/** Hareketleri tarih sırasıyla işler; eldekinden fazla satış varsa hata mesajı döner. */
export function computeHolding(
  trades: AssetTrade[],
): Holding & { error: string | null } {
  const lots: OpenLot[] = [];
  const sales: ClosedSale[] = [];
  let error: string | null = null;
  for (const t of sortTrades(trades)) {
    if (t.type === "BUY") {
      lots.push({
        tradeId: t.id,
        date: t.date,
        unitPrice: t.unitPrice,
        quantity: t.quantity,
        cost: t.quantity.times(t.unitPrice),
      });
      continue;
    }
    let left = t.quantity;
    let cost = new Decimal(0);
    while (left.gt(QTY_EPS) && lots.length) {
      const lot = lots[0];
      const take = Decimal.min(left, lot.quantity);
      cost = cost.plus(take.times(lot.unitPrice));
      lot.quantity = lot.quantity.minus(take);
      lot.cost = lot.quantity.times(lot.unitPrice);
      left = left.minus(take);
      if (lot.quantity.lte(QTY_EPS)) lots.shift();
    }
    if (left.gt(QTY_EPS) && !error)
      error = `${t.date.toISOString().slice(0, 10)} tarihli satışta eldekinden ${left.toDecimalPlaces(4).toString()} fazla satılmış.`;
    const sold = t.quantity.minus(Decimal.max(left, 0));
    const proceeds = sold.times(t.unitPrice);
    sales.push({
      tradeId: t.id,
      date: t.date,
      quantity: t.quantity,
      unitPrice: t.unitPrice,
      proceeds,
      cost,
      gain: proceeds.minus(cost),
    });
  }
  const quantity = lots.reduce((s, l) => s.plus(l.quantity), new Decimal(0));
  const cost = lots.reduce((s, l) => s.plus(l.cost), new Decimal(0));
  return {
    quantity,
    cost,
    averagePrice: quantity.gt(QTY_EPS)
      ? cost.div(quantity).toDecimalPlaces(4)
      : null,
    lots,
    sales,
    realized: sales.reduce((s, x) => s.plus(x.gain), new Decimal(0)),
    error,
  };
}

/** Belirli tarihte eldeki miktar (satış kontrolü için). */
export function quantityOn(trades: AssetTrade[], asOf: Date): Decimal {
  return trades
    .filter((t) => t.date.getTime() <= asOf.getTime())
    .reduce(
      (s, t) => (t.type === "BUY" ? s.plus(t.quantity) : s.minus(t.quantity)),
      new Decimal(0),
    );
}

/** Güncel fiyatla değer ve kâr / zarar. Fiyat yoksa null. */
export function valuation(
  holding: Pick<Holding, "quantity" | "cost">,
  currentPrice: Decimal | null,
) {
  if (!currentPrice) return { value: null, gain: null, gainPct: null };
  const value = holding.quantity.times(currentPrice);
  const gain = value.minus(holding.cost);
  return {
    value,
    gain,
    gainPct: holding.cost.gt(0)
      ? gain.div(holding.cost).times(100).toDecimalPlaces(2)
      : null,
  };
}

/** Önerilen varlıklar (kasada sık tutulanlar). */
export const SUGGESTED_ASSETS = [
  {
    name: "Amerikan doları",
    kind: "CURRENCY",
    unit: "USD",
    currency: "USD",
    marketCode: "USD",
  },
  {
    name: "Euro",
    kind: "CURRENCY",
    unit: "EUR",
    currency: "EUR",
    marketCode: "EUR",
  },
  {
    name: "Sterlin",
    kind: "CURRENCY",
    unit: "GBP",
    currency: "GBP",
    marketCode: "GBP",
  },
  {
    name: "Gram altın (24 ayar)",
    kind: "GOLD",
    unit: "gram",
    currency: null,
    marketCode: "gram-altin",
  },
  {
    name: "Çeyrek altın",
    kind: "GOLD",
    unit: "adet",
    currency: null,
    marketCode: "ceyrek-altin",
  },
  {
    name: "Yarım altın",
    kind: "GOLD",
    unit: "adet",
    currency: null,
    marketCode: "yarim-altin",
  },
  {
    name: "Tam altın",
    kind: "GOLD",
    unit: "adet",
    currency: null,
    marketCode: "tam-altin",
  },
  {
    name: "Cumhuriyet altını",
    kind: "GOLD",
    unit: "adet",
    currency: null,
    marketCode: "cumhuriyet-altini",
  },
  {
    name: "22 ayar bilezik",
    kind: "GOLD",
    unit: "gram",
    currency: null,
    marketCode: "22-ayar-bilezik",
  },
] as const;
