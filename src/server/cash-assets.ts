import "server-only";
import Decimal from "decimal.js";
import type {
  CashAssetKind,
  CashAssetTradeType,
  Currency,
} from "@/generated/prisma/enums";
import { hasCapability } from "@/lib/auth/roles";
import {
  computeHolding,
  quantityOn,
  QTY_EPS,
  SUGGESTED_ASSETS,
  valuation,
  type AssetTrade,
} from "@/lib/cash-assets/holdings";
import { parseMarketPrices } from "@/lib/cash-assets/market";
import { ActionError, requireGlobalCapability } from "./access";
import { writeAudit } from "./audit";
import { db } from "./db";
import { fetchTcmbRates } from "./rates";

// Kasadaki döviz ve altın: alış kuruyla maliyet, güncel kurla TL değeri ve kâr / zarar.

const dec = (v: { toString(): string } | null | undefined) =>
  new Decimal(v?.toString() ?? 0);
const live = { deletedAt: null } as const;

type TradeRow = {
  id: string;
  date: Date;
  type: CashAssetTradeType;
  quantity: { toString(): string };
  unitPrice: { toString(): string };
  createdAt: Date;
};
const toTrade = (t: TradeRow): AssetTrade => ({
  id: t.id,
  date: t.date,
  type: t.type,
  quantity: dec(t.quantity),
  unitPrice: dec(t.unitPrice),
  createdAt: t.createdAt,
});

async function latestRateRows() {
  const rows = await db.exchangeRate.findMany({
    orderBy: { date: "desc" },
    distinct: ["currency"],
    select: { currency: true, buying: true, date: true, source: true },
  });
  return new Map(
    rows.map((r) => [
      r.currency,
      {
        price: dec(r.buying),
        date: r.date,
        source: r.source === "TCMB" ? "TCMB" : "Elle girilen kur",
      },
    ]),
  );
}

/** Güncel birim fiyat: döviz için en son kur (elle girilen daha yeniyse o), diğerleri için elle girilen fiyat. */
function currentPriceOf(
  asset: {
    currency: Currency | null;
    currentPrice: { toString(): string } | null;
    priceDate: Date | null;
    priceSource: string | null;
  },
  rates: Awaited<ReturnType<typeof latestRateRows>>,
) {
  const manual =
    asset.currentPrice && asset.priceDate
      ? {
          price: dec(asset.currentPrice),
          date: asset.priceDate,
          source: asset.priceSource ?? "Elle",
        }
      : null;
  const rate =
    asset.currency && asset.currency !== "TRY"
      ? rates.get(asset.currency)
      : undefined;
  if (
    rate &&
    (!manual ||
      rate.date.getTime() >=
        new Date(
          Date.UTC(
            manual.date.getFullYear(),
            manual.date.getMonth(),
            manual.date.getDate(),
          ),
        ).getTime())
  )
    return rate;
  return manual;
}

// Ücretsiz piyasa fiyat kaynağı (altın ve döviz; kuyumcu / serbest piyasa alış fiyatı)
const MARKET_URLS = [
  "https://finans.truncgil.com/v4/today.json",
  "https://finans.truncgil.com/today.json",
];
const MARKET_SOURCE = "Piyasa";
const AUTO_REFRESH_MS = 2 * 3600_000;
let lastMarketFailure = 0;

async function downloadMarketPrices() {
  let lastError: unknown = null;
  for (const url of MARKET_URLS) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(6_000),
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error(`Yanıt ${response.status}`);
      const prices = parseMarketPrices(await response.json());
      if (prices.size) return prices;
      throw new Error("Boş yanıt");
    } catch (error) {
      lastError = error;
    }
  }
  console.error("Piyasa fiyatı alınamadı", lastError);
  throw new ActionError(
    "Altın / döviz fiyatları internetten alınamadı. İnternet bağlantısını kontrol edin veya fiyatı elle girin.",
  );
}

/** Piyasa kodu olan varlıkların güncel fiyatını internetten alır ve kaydeder. */
async function applyMarketPrices(userId: string | null) {
  const prices = await downloadMarketPrices();
  const assets = await db.cashAsset.findMany({
    where: { marketCode: { not: null } },
    select: {
      id: true,
      name: true,
      marketCode: true,
      priceSource: true,
      priceDate: true,
    },
  });
  const now = new Date();
  let count = 0;
  await db.$transaction(async (tx) => {
    for (const a of assets) {
      // Otomatik yenileme, son 12 saatte elle girilen fiyatın üzerine yazmaz (düğmeyle yenileme yazar).
      if (
        !userId &&
        a.priceSource !== MARKET_SOURCE &&
        a.priceDate &&
        now.getTime() - a.priceDate.getTime() < 12 * 3600_000
      )
        continue;
      const p =
        prices.get(a.marketCode!) ?? prices.get(a.marketCode!.toLowerCase());
      if (!p) continue;
      await tx.cashAsset.update({
        where: { id: a.id },
        data: {
          currentPrice: p.buying.toDecimalPlaces(4),
          priceDate: now,
          priceSource: MARKET_SOURCE,
        },
      });
      count++;
    }
    if (userId)
      await writeAudit(tx, {
        userId,
        action: "import",
        entity: "CashAsset",
        changes: { source: MARKET_SOURCE, count },
      });
  });
  return count;
}

/** Sayfa açılışında: piyasa fiyatı 2 saatten eskiyse sessizce yeniler (hata olursa eski fiyat kalır). */
async function autoRefreshMarket() {
  if (!(await db.cashAsset.count({ where: { marketCode: { not: null } } })))
    return null;
  const last = await db.cashAsset.findFirst({
    where: { marketCode: { not: null }, priceSource: MARKET_SOURCE },
    orderBy: { priceDate: "desc" },
    select: { priceDate: true },
  });
  if (
    last?.priceDate &&
    Date.now() - last.priceDate.getTime() < AUTO_REFRESH_MS
  )
    return null;
  // İnternet yoksa her sayfa açılışında beklememek için başarısız denemeden sonra 10 dakika bekle.
  if (Date.now() - lastMarketFailure < 10 * 60_000)
    return "Altın / döviz fiyatları internetten alınamadı.";
  try {
    await applyMarketPrices(null);
    return null;
  } catch (error) {
    lastMarketFailure = Date.now();
    return error instanceof ActionError ? error.message : "Fiyatlar alınamadı.";
  }
}

export async function listCashAssets() {
  const { user } = await requireGlobalCapability("bank.view");
  const marketError = await autoRefreshMarket();
  const [assets, rates] = await Promise.all([
    db.cashAsset.findMany({
      orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
      include: {
        trades: {
          where: live,
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          include: { createdBy: { select: { name: true } } },
        },
      },
    }),
    latestRateRows(),
  ]);
  const rows = assets.map((a) => {
    const holding = computeHolding(a.trades.map(toTrade));
    const current = currentPriceOf(a, rates);
    const v = valuation(holding, current?.price ?? null);
    return { ...a, holding, current, ...v };
  });
  const held = rows.filter((r) => r.holding.quantity.gt(QTY_EPS));
  const priced = held.filter((r) => r.value);
  const sum = (xs: (Decimal | null)[]) =>
    xs.reduce<Decimal>((s, x) => (x ? s.plus(x) : s), new Decimal(0));
  const totalValue = sum(priced.map((r) => r.value));
  const totalCostPriced = sum(priced.map((r) => r.holding.cost));
  const totalGain = totalValue.minus(totalCostPriced);
  const lots = rows
    .flatMap((r) =>
      r.holding.lots.map((l) => ({
        ...l,
        asset: { id: r.id, name: r.name, unit: r.unit },
        trade: r.trades.find((t) => t.id === l.tradeId),
        currentPrice: r.current?.price ?? null,
        gain: r.current
          ? l.quantity.times(r.current.price).minus(l.cost)
          : null,
      })),
    )
    .sort((a, b) => b.date.getTime() - a.date.getTime());
  const trades = rows
    .flatMap((r) =>
      r.trades.map((t) => ({
        ...t,
        asset: { id: r.id, name: r.name, unit: r.unit },
        sale: r.holding.sales.find((s) => s.tradeId === t.id) ?? null,
      })),
    )
    .sort(
      (a, b) =>
        b.date.getTime() - a.date.getTime() ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    );
  return {
    assets: rows,
    lots,
    trades,
    totalValue,
    totalCost: sum(held.map((r) => r.holding.cost)),
    totalGain,
    totalGainPct: totalCostPriced.gt(0)
      ? totalGain.div(totalCostPriced).times(100).toDecimalPlaces(2)
      : null,
    realized: sum(rows.map((r) => r.holding.realized)),
    missingPrice: held.filter((r) => !r.value).map((r) => r.name),
    marketError,
    canManage: hasCapability(user.role, "bank.manage"),
  };
}

export async function addSuggestedCashAssets() {
  const { user } = await requireGlobalCapability("bank.manage");
  const existing = new Set(
    (await db.cashAsset.findMany({ select: { name: true } })).map(
      (a) => a.name,
    ),
  );
  const missing = SUGGESTED_ASSETS.filter((a) => !existing.has(a.name));
  await db.$transaction(async (tx) => {
    for (const [i, a] of SUGGESTED_ASSETS.entries()) {
      if (existing.has(a.name)) continue;
      const created = await tx.cashAsset.create({
        data: {
          name: a.name,
          kind: a.kind,
          unit: a.unit,
          currency: a.currency,
          marketCode: a.marketCode,
          sortOrder: i * 10,
        },
      });
      await writeAudit(tx, {
        userId: user.id,
        action: "create",
        entity: "CashAsset",
        entityId: created.id,
        changes: { name: a.name },
      });
    }
  });
  return missing.length;
}

type AssetInput = {
  name: string;
  kind: CashAssetKind;
  unit: string;
  currency: Currency | null;
  marketCode: string | null;
  active: boolean;
  sortOrder: number | null;
};

export async function saveCashAsset(assetId: string | null, input: AssetInput) {
  const { user } = await requireGlobalCapability("bank.manage");
  const currency =
    input.kind === "CURRENCY" && input.currency !== "TRY"
      ? input.currency
      : null;
  if (input.kind === "CURRENCY" && !currency)
    throw new ActionError("Döviz için para birimini seçin.");
  const dup = await db.cashAsset.findFirst({
    where: { name: input.name, ...(assetId ? { id: { not: assetId } } : {}) },
    select: { id: true },
  });
  if (dup) throw new ActionError("Bu adla bir varlık zaten var.");
  const data = {
    name: input.name,
    kind: input.kind,
    unit: input.unit,
    currency,
    marketCode: input.marketCode,
    active: input.active,
    sortOrder: input.sortOrder ?? 0,
  };
  return db.$transaction(async (tx) => {
    const saved = assetId
      ? await tx.cashAsset.update({ where: { id: assetId }, data })
      : await tx.cashAsset.create({ data });
    await writeAudit(tx, {
      userId: user.id,
      action: assetId ? "update" : "create",
      entity: "CashAsset",
      entityId: saved.id,
      changes: { ...data },
    });
    return saved.id;
  });
}

export async function deleteCashAsset(assetId: string) {
  const { user } = await requireGlobalCapability("bank.manage");
  // Varlık, alış / satış kayıtlarıyla birlikte silinir (kayıtların özeti denetim kaydında kalır).
  await db.$transaction(async (tx) => {
    const trades = await tx.cashAssetTrade.findMany({
      where: { assetId, ...live },
      orderBy: { date: "asc" },
    });
    await tx.cashAssetTrade.deleteMany({ where: { assetId } });
    const a = await tx.cashAsset.delete({ where: { id: assetId } });
    await writeAudit(tx, {
      userId: user.id,
      action: "delete",
      entity: "CashAsset",
      entityId: assetId,
      changes: {
        name: a.name,
        trades: trades.map((t) => ({
          date: t.date.toISOString().slice(0, 10),
          type: t.type,
          quantity: t.quantity.toString(),
          unitPrice: t.unitPrice.toString(),
        })),
      },
    });
  });
}

export async function setCashAssetPrice(assetId: string, price: Decimal) {
  const { user } = await requireGlobalCapability("bank.manage");
  await db.$transaction(async (tx) => {
    await tx.cashAsset.update({
      where: { id: assetId },
      data: { currentPrice: price, priceDate: new Date(), priceSource: "Elle" },
    });
    await writeAudit(tx, {
      userId: user.id,
      action: "update",
      entity: "CashAsset",
      entityId: assetId,
      changes: { currentPrice: price.toString() },
    });
  });
}

/** Döviz kurlarını (TCMB) ve altın / döviz piyasa fiyatlarını günceller; biri olmazsa diğerini dener. */
export async function refreshCurrencyRates() {
  const { user } = await requireGlobalCapability("bank.manage");
  const [tcmb, market] = await Promise.allSettled([
    fetchTcmbRates(null),
    applyMarketPrices(user.id),
  ]);
  if (tcmb.status === "rejected" && market.status === "rejected")
    throw market.reason;
  const parts: string[] = [];
  if (market.status === "fulfilled")
    parts.push(`${market.value} altın / döviz fiyatı güncellendi`);
  if (tcmb.status === "fulfilled")
    parts.push(
      `TCMB kurları alındı (${tcmb.value.date.toISOString().slice(0, 10)})`,
    );
  else parts.push("TCMB'ye ulaşılamadı");
  return parts.join(" · ") + ".";
}

type TradeInput = {
  assetId: string;
  date: Date;
  type: CashAssetTradeType;
  quantity: Decimal;
  unitPrice: Decimal;
  place: string | null;
  description: string | null;
};

export async function addCashAssetTrade(input: TradeInput) {
  const { user } = await requireGlobalCapability("bank.manage");
  if (input.date.getTime() > Date.now())
    throw new ActionError("İleri tarihli hareket girilemez.");
  return db.$transaction(async (tx) => {
    const asset = await tx.cashAsset.findUnique({
      where: { id: input.assetId },
      include: { trades: { where: live } },
    });
    if (!asset) throw new ActionError("Varlık bulunamadı.");
    if (input.type === "SELL") {
      const trades = asset.trades.map(toTrade);
      const available = quantityOn(trades, input.date);
      if (input.quantity.minus(available).gt(QTY_EPS)) {
        throw new ActionError(
          `O tarihte kasada ${available.toDecimalPlaces(4).toString()} ${asset.unit} ${asset.name} var; ${input.quantity.toString()} satılamaz.`,
        );
      }
      const after = computeHolding([
        ...trades,
        {
          id: "new",
          date: input.date,
          type: "SELL",
          quantity: input.quantity,
          unitPrice: input.unitPrice,
          createdAt: new Date(),
        },
      ]);
      if (after.error)
        throw new ActionError(
          `Bu satışla sonraki bir satış eldekini aşıyor: ${after.error}`,
        );
    }
    const saved = await tx.cashAssetTrade.create({
      data: { ...input, createdById: user.id },
    });
    await writeAudit(tx, {
      userId: user.id,
      action: "create",
      entity: "CashAssetTrade",
      entityId: saved.id,
      changes: {
        asset: asset.name,
        type: input.type,
        date: input.date.toISOString().slice(0, 10),
        quantity: input.quantity.toString(),
        unitPrice: input.unitPrice.toString(),
      },
    });
    return saved.id;
  });
}

export async function deleteCashAssetTrade(tradeId: string) {
  const { user } = await requireGlobalCapability("bank.manage");
  await db.$transaction(async (tx) => {
    const trade = await tx.cashAssetTrade.findFirst({
      where: { id: tradeId, ...live },
    });
    if (!trade) throw new ActionError("Hareket bulunamadı.");
    const rest = await tx.cashAssetTrade.findMany({
      where: { assetId: trade.assetId, id: { not: tradeId }, ...live },
    });
    const after = computeHolding(rest.map(toTrade));
    if (after.error)
      throw new ActionError(
        `Bu alış silinirse satışlar eldekini aşar (${after.error}). Önce ilgili satışı silin.`,
      );
    await tx.cashAssetTrade.update({
      where: { id: tradeId },
      data: { deletedAt: new Date() },
    });
    await writeAudit(tx, {
      userId: user.id,
      action: "delete",
      entity: "CashAssetTrade",
      entityId: tradeId,
      changes: { type: trade.type, quantity: trade.quantity.toString() },
    });
  });
}
