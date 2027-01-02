import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Figure, NoAccess } from "@/components/purchasing/shared";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  dateToDateInput,
  Decimal,
  formatDateOnly,
  formatMoney,
  formatNumber,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { ActionError } from "@/server/access";
import { listCashAssets } from "@/server/cash-assets";
import {
  AssetDialog,
  DeleteAssetIconButton,
  DeleteTradeButton,
  PriceDialog,
  RefreshRatesButton,
  SuggestedAssetsButton,
  TradeDialog,
  type AssetOption,
} from "./cash-asset-panels";

export const metadata: Metadata = { title: "Döviz ve altın" };

const sign = (v: Decimal) => (v.isPositive() && !v.isZero() ? "+" : "");
const gainClass = (v: Decimal | null) =>
  !v || v.isZero()
    ? ""
    : v.isPositive()
      ? "text-emerald-700"
      : "text-destructive";
const qty = (v: { toString(): string }, unit: string) =>
  `${formatNumber(v, 4)} ${unit}`;

function Gain({ value, pct }: { value: Decimal | null; pct?: Decimal | null }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <span className={cn("font-medium tabular-nums", gainClass(value))}>
      {sign(value)}
      {formatMoney(value)}
      {pct != null && (
        <span className="block text-xs font-normal">
          {sign(pct)}%{formatNumber(pct, 2)}
        </span>
      )}
    </span>
  );
}

export default async function CashAssetsPage() {
  let data: Awaited<ReturnType<typeof listCashAssets>>;
  try {
    data = await listCashAssets();
  } catch (error) {
    if (error instanceof ActionError) return <NoAccess text={error.message} />;
    throw error;
  }
  const today = dateToDateInput(new Date());
  const options: AssetOption[] = data.assets
    .filter((a) => a.active)
    .map((a) => ({
      id: a.id,
      name: a.name,
      unit: a.unit,
      quantity: a.holding.quantity.toString(),
      currentPrice: a.current?.price.toString() ?? null,
      isCurrency: a.kind === "CURRENCY",
    }));
  // Kasada olanlar üstte; boş olanlar altta sade görünür.
  const shown = data.assets
    .filter((a) => a.active || a.holding.quantity.gt(0))
    .sort(
      (a, b) =>
        Number(b.holding.quantity.gt(0)) - Number(a.holding.quantity.gt(0)),
    );
  const hasCurrency = data.assets.some((a) => a.kind === "CURRENCY");

  return (
    <>
      <PageHeader
        title="Döviz ve altın"
        description="Kasadaki döviz ve altının güncel kurla TL değeri ve aldığınız fiyata göre kâr / zararı."
        actions={
          data.canManage &&
          data.assets.length > 0 && (
            <div className="flex flex-wrap items-start gap-2">
              <TradeDialog type="BUY" assets={options} today={today} />
              <TradeDialog
                type="SELL"
                assets={options.filter((o) => Number(o.quantity) > 0)}
                today={today}
              />
              {(hasCurrency || data.assets.some((a) => a.marketCode)) && (
                <RefreshRatesButton />
              )}
              <AssetDialog />
            </div>
          )
        }
      />
      <div className="grid grid-cols-1 gap-4">
        {data.assets.length === 0 ? (
          <Card className="max-w-2xl">
            <CardContent className="grid gap-2 text-sm">
              <p className="font-medium">Henüz döviz / altın türü yok.</p>
              <p className="text-muted-foreground">
                1) Aşağıdaki düğmeyle dolar, euro, sterlin ve altın türlerini
                (gram, çeyrek, yarım, tam, cumhuriyet, 22 ayar bilezik) ekleyin.
                2) Kasadakileri “Alış ekle” ile aldığınız tarih ve fiyatla
                girin. 3) Dövizin güncel değeri TCMB kurundan gelir; altın için
                “Fiyat gir” ile kuyumcunun bugünkü alış fiyatını yazın. Program
                her birinin TL değerini ve aldığınız fiyata göre kâr / zararını
                gösterir.
              </p>
              {data.canManage && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <SuggestedAssetsButton />
                  <AssetDialog />
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            {data.marketError && (
              <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {data.marketError} Son bilinen fiyatlar gösteriliyor.
              </p>
            )}
            <Card className="py-4">
              <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Figure
                  label="Güncel TL değeri"
                  value={formatMoney(data.totalValue)}
                  note={
                    data.missingPrice.length
                      ? `Fiyatı girilmemiş: ${data.missingPrice.join(", ")}`
                      : "Güncel kur / fiyatla"
                  }
                  tone={data.missingPrice.length ? "warn" : undefined}
                />
                <Figure
                  label="Alış maliyeti"
                  value={formatMoney(data.totalCost)}
                  note="Kasadakilerin aldığınız fiyatla toplamı"
                />
                <Figure
                  label="Kâr / zarar (kasada duranlar)"
                  value={`${sign(data.totalGain)}${formatMoney(data.totalGain)}`}
                  note={
                    data.totalGainPct != null
                      ? `${sign(data.totalGainPct)}%${formatNumber(data.totalGainPct, 2)}`
                      : undefined
                  }
                  tone={data.totalGain.isNegative() ? "danger" : undefined}
                />
                <Figure
                  label="Satışlardan gerçekleşen"
                  value={`${sign(data.realized)}${formatMoney(data.realized)}`}
                  tone={data.realized.isNegative() ? "danger" : undefined}
                  note="Bozdurulanların kâr / zararı"
                />
              </CardContent>
            </Card>

            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full min-w-[860px] text-sm">
                <thead className="border-b text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Varlık</th>
                    <th className="px-2 py-2 text-right font-medium">Kasada</th>
                    <th className="px-2 py-2 text-right font-medium">
                      Ort. alış fiyatı
                    </th>
                    <th className="px-2 py-2 text-right font-medium">
                      Güncel fiyat
                    </th>
                    <th className="px-2 py-2 text-right font-medium">
                      Alış maliyeti
                    </th>
                    <th className="px-2 py-2 text-right font-medium">
                      Güncel TL değeri
                    </th>
                    <th className="px-2 py-2 text-right font-medium">
                      Kâr / zarar
                    </th>
                    {data.canManage && <th className="px-4 py-2" />}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((a) => {
                    const has = a.holding.quantity.gt(0);
                    return (
                      <tr
                        key={a.id}
                        className={cn(
                          "border-b align-top last:border-0",
                          !a.active && "opacity-50",
                          !has && "text-muted-foreground",
                        )}
                      >
                        <td className="px-4 py-2">
                          <span className="font-medium text-foreground">
                            {a.name}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {a.kind === "CURRENCY"
                              ? "Döviz"
                              : a.kind === "GOLD"
                                ? "Altın"
                                : "Diğer"}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right font-medium tabular-nums">
                          {has ? qty(a.holding.quantity, a.unit) : "—"}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {a.holding.averagePrice
                            ? formatMoney(a.holding.averagePrice)
                            : "—"}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {a.current ? (
                            <>
                              {formatMoney(a.current.price)}
                              <span className="block text-xs text-muted-foreground">
                                {formatDateOnly(a.current.date)} ·{" "}
                                {a.current.source}
                              </span>
                            </>
                          ) : has ? (
                            <span className="text-amber-700">Fiyat yok</span>
                          ) : (
                            "—"
                          )}
                          {data.canManage && a.active && has && (
                            <span className="mt-1 block">
                              <PriceDialog
                                asset={{
                                  id: a.id,
                                  name: a.name,
                                  unit: a.unit,
                                  currentPrice:
                                    a.current?.price.toString() ?? null,
                                  isCurrency: a.kind === "CURRENCY",
                                }}
                              />
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {has ? formatMoney(a.holding.cost) : "—"}
                        </td>
                        <td className="px-2 py-2 text-right font-medium tabular-nums text-foreground">
                          {has && a.value ? formatMoney(a.value) : "—"}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {has ? <Gain value={a.gain} pct={a.gainPct} /> : "—"}
                        </td>
                        {data.canManage && (
                          <td className="px-4 py-2">
                            <span className="flex justify-end gap-1">
                              {a.active && (
                                <TradeDialog
                                  type="BUY"
                                  assets={options}
                                  assetId={a.id}
                                  today={today}
                                />
                              )}
                              {a.active && has && (
                                <TradeDialog
                                  type="SELL"
                                  assets={options}
                                  assetId={a.id}
                                  today={today}
                                />
                              )}
                              <AssetDialog
                                asset={{
                                  id: a.id,
                                  name: a.name,
                                  kind: a.kind,
                                  unit: a.unit,
                                  currency: a.currency ?? "",
                                  marketCode: a.marketCode ?? "",
                                  active: a.active,
                                  sortOrder: String(a.sortOrder),
                                }}
                                tradeCount={a.trades.length}
                              />
                              <DeleteAssetIconButton
                                assetId={a.id}
                                name={a.name}
                                tradeCount={a.trades.length}
                              />
                            </span>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {data.lots.length > 0 && (
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
              <CardTitle>Alış alış kâr / zarar</CardTitle>
              <CardDescription>
                Kasada duran her alışın kendi fiyatına göre bugünkü kâr /
                zararı. Satışlar en eski alıştan düşülmüştür.
              </CardDescription>
            </CardHeader>
            <div className="overflow-x-auto border-t">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="border-b text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Alış tarihi</th>
                    <th className="px-2 py-2 font-medium">Varlık</th>
                    <th className="px-2 py-2 text-right font-medium">
                      Kalan miktar
                    </th>
                    <th className="px-2 py-2 text-right font-medium">
                      Alış fiyatı
                    </th>
                    <th className="px-2 py-2 text-right font-medium">
                      Güncel fiyat
                    </th>
                    <th className="px-4 py-2 text-right font-medium">
                      Kâr / zarar
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.lots.map((l) => (
                    <tr key={l.tradeId} className="border-b last:border-0">
                      <td className="px-4 py-2">
                        {formatDateOnly(l.date)}
                        {l.trade?.place && (
                          <span className="block text-xs text-muted-foreground">
                            {l.trade.place}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2">{l.asset.name}</td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {qty(l.quantity, l.asset.unit)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {formatMoney(l.unitPrice)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {l.currentPrice ? formatMoney(l.currentPrice) : "—"}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <Gain
                          value={l.gain}
                          pct={
                            l.gain && l.cost.gt(0)
                              ? l.gain.div(l.cost).times(100).toDecimalPlaces(2)
                              : null
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {data.trades.length > 0 && (
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
              <CardTitle>Hareketler</CardTitle>
              <CardDescription>
                Alışlar ve satışlar; satışlarda aldığınız fiyata göre
                gerçekleşen kâr / zarar.
              </CardDescription>
            </CardHeader>
            <ul className="divide-y border-t text-sm">
              {data.trades.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">
                        {formatDateOnly(t.date)}
                      </span>
                      <Badge
                        variant="outline"
                        className={
                          t.type === "BUY"
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                            : "border-sky-300 bg-sky-50 text-sky-800"
                        }
                      >
                        {t.type === "BUY" ? "Alış" : "Satış"}
                      </Badge>
                      <span>{t.asset.name}</span>
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {[
                        `${formatNumber(t.unitPrice, 4)} TL / ${t.asset.unit}`,
                        t.place,
                        t.description,
                        t.createdBy.name,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="ml-auto text-right">
                    <span className="block font-medium tabular-nums">
                      {t.type === "BUY" ? "+" : "−"}
                      {qty(t.quantity, t.asset.unit)}
                    </span>
                    <span className="block text-xs tabular-nums text-muted-foreground">
                      {formatMoney(
                        new Decimal(t.quantity.toString()).times(
                          t.unitPrice.toString(),
                        ),
                      )}
                    </span>
                    {t.sale && (
                      <span
                        className={cn(
                          "block text-xs tabular-nums",
                          gainClass(t.sale.gain),
                        )}
                      >
                        {t.sale.gain.isNegative() ? "Zarar " : "Kâr "}
                        {sign(t.sale.gain)}
                        {formatMoney(t.sale.gain)}
                      </span>
                    )}
                  </span>
                  {data.canManage && <DeleteTradeButton tradeId={t.id} />}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
