"use client";

import { useMemo, useState } from "react";
import { RotateCcwIcon } from "lucide-react";
import { FormField } from "@/components/form-field";
import { Figure } from "@/components/purchasing/shared";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { DEFAULT_GROUP_SHARES, estimateCost, inflateUnitCost } from "@/lib/estimate/estimate";
import { Decimal, formatDateOnly, formatMoney, formatNumber, parseDecimalInput } from "@/lib/format";
import { cn } from "@/lib/utils";

export type EstimateReference = {
  id: string;
  name: string;
  constructionArea: string;
  netArea: string;
  floors: number;
  basements: number;
  construction: string;
  allExceptLand: string;
  unitCost: string | null;
  unitCostAll: string | null;
  perNet: string | null;
  shares: { code: string; name: string; percent: string }[] | null;
  midDate: string | null;
  firstDate: string | null;
  lastDate: string | null;
  months: number;
};

const num = (s: string, fallback = 0) => {
  const r = parseDecimalInput(s);
  return r.ok && r.value ? r.value : new Decimal(fallback);
};
const optionalNum = (s: string) => {
  const r = parseDecimalInput(s);
  return r.ok && r.value && r.value.gt(0) ? r.value : null;
};
const toInput = (v: Decimal | string) => new Decimal(v.toString()).toString().replace(".", ",");
const defaultShares = () => DEFAULT_GROUP_SHARES.map((g) => ({ code: g.code, name: g.name, percent: String(g.percent) }));

type Basis = "construction" | "all";

export function EstimateCalculator({ references }: { references: EstimateReference[] }) {
  const [footprint, setFootprint] = useState("");
  const [floors, setFloors] = useState("5");
  const [basements, setBasements] = useState("1");
  const [basementArea, setBasementArea] = useState("");
  const [source, setSource] = useState<string>("manual");
  const [basis, setBasis] = useState<Basis>("all");
  const [manualUnit, setManualUnit] = useState("");
  const [monthly, setMonthly] = useState("2");
  const [basementFactor, setBasementFactor] = useState("1");
  const [extra, setExtra] = useState("");
  const [contingency, setContingency] = useState("5");
  const [netRatio, setNetRatio] = useState("75");
  const [avgUnit, setAvgUnit] = useState("");
  const [landShare, setLandShare] = useState("0");
  const [salePrice, setSalePrice] = useState("");
  const [shareSource, setShareSource] = useState("default");
  const [shares, setShares] = useState(defaultShares);

  const ref = references.find((r) => r.id === source) ?? null;

  /** Referans projeden m² maliyeti: inşaat alanı varsa doğrudan; yoksa net m² maliyeti × net oranı (yaklaşık). */
  const refUnit = useMemo(() => {
    if (!ref) return null;
    const direct = basis === "construction" ? ref.unitCost : ref.unitCostAll;
    if (direct) return { base: new Decimal(direct), approx: false };
    const area = new Decimal(ref.netArea);
    const cost = new Decimal(basis === "construction" ? ref.construction : ref.allExceptLand);
    if (area.lte(0) || cost.lte(0)) return null;
    return { base: cost.div(area).times(num(netRatio, 75)).div(100).toDecimalPlaces(2), approx: true };
  }, [ref, basis, netRatio]);

  const unitCost = ref && refUnit ? inflateUnitCost(refUnit.base, num(monthly), ref.months) : num(manualUnit);

  const result = useMemo(
    () =>
      estimateCost({
        footprint: num(footprint),
        floors: Number(num(floors).floor()),
        basements: Number(num(basements).floor()),
        basementArea: optionalNum(basementArea),
        unitCost,
        basementFactor: num(basementFactor, 1),
        extraCosts: num(extra),
        contingencyPercent: num(contingency),
        netRatioPercent: num(netRatio, 75),
        avgUnitNet: optionalNum(avgUnit),
        salePricePerNet: optionalNum(salePrice),
        landownerSharePercent: num(landShare),
        shares: shares.map((s) => ({ code: s.code, name: s.name, percent: num(s.percent) })),
      }),
    [footprint, floors, basements, basementArea, unitCost, basementFactor, extra, contingency, netRatio, avgUnit, salePrice, landShare, shares],
  );

  const pickShares = (value: string) => {
    setShareSource(value);
    const r = references.find((x) => x.id === value);
    setShares(r?.shares ? r.shares.map((s) => ({ ...s, percent: toInput(s.percent) })) : defaultShares());
  };
  const ready = num(footprint).gt(0) && unitCost.gt(0);
  const maxAmount = Math.max(1, ...result.breakdown.map((b) => Number(b.amount)));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="grid content-start gap-4 print:hidden">
        <Card>
          <CardHeader>
            <CardTitle>1. Bina</CardTitle>
            <CardDescription>Tabla alanı, binanın zemine oturduğu alandır; her normal katın alanı kabul edilir.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <FormField id="es-footprint" label="Tabla alanı (m²)" required className="sm:col-span-2">
              <Input id="es-footprint" inputMode="decimal" autoFocus value={footprint} onChange={(e) => setFootprint(e.target.value)} placeholder="ör. 250" />
            </FormField>
            <FormField id="es-floors" label="Zemin üstü kat adedi" hint="Zemin kat dahil (ör. zemin + 4 = 5)">
              <Input id="es-floors" inputMode="numeric" value={floors} onChange={(e) => setFloors(e.target.value)} />
            </FormField>
            <FormField id="es-basements" label="Bodrum kat adedi">
              <Input id="es-basements" inputMode="numeric" value={basements} onChange={(e) => setBasements(e.target.value)} />
            </FormField>
            <FormField id="es-barea" label="Bir bodrum katın alanı (m²)" hint="Boş bırakılırsa tabla alanı" className="sm:col-span-2">
              <Input id="es-barea" inputMode="decimal" value={basementArea} onChange={(e) => setBasementArea(e.target.value)} placeholder={footprint || "tabla alanı"} />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. m² maliyeti</CardTitle>
            <CardDescription>{"İnşaat alanının 1 m²'sinin yapım maliyeti (KDV hariç, arsa hariç). Elle girin ya da tamamlanmış bir projenizin gerçek maliyetinden alın."}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <FormField id="es-source" label="Kaynak" className="sm:col-span-2">
              <NativeSelect id="es-source" value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="manual">Elle gireceğim</option>
                {references.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} projesinin gerçek maliyeti
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            {ref ? (
              <>
                <FormField id="es-basis" label="Hangi giderler" className="sm:col-span-2">
                  <NativeSelect id="es-basis" value={basis} onChange={(e) => setBasis(e.target.value as Basis)}>
                    <option value="all">Arsa hariç tüm harcamalar ({formatMoney(ref.allExceptLand)})</option>
                    <option value="construction">Yalnız yapım kalemleri 03–12 ({formatMoney(ref.construction)})</option>
                  </NativeSelect>
                </FormField>
                <FormField id="es-monthly" label="Aylık maliyet artışı (%)" hint={`Referans harcamaların ortası ${ref.midDate ? formatDateOnly(ref.midDate) : "—"}; bugüne ${ref.months} ay`}>
                  <Input id="es-monthly" inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
                </FormField>
                <div className="grid content-center gap-0.5 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
                  {refUnit ? (
                    <>
                      <span className="text-xs text-muted-foreground">Referans m² maliyeti {refUnit.approx ? "(yaklaşık)" : ""}</span>
                      <span className="tabular-nums">{formatMoney(refUnit.base)}</span>
                      <span className="text-xs text-muted-foreground">Bugüne güncel</span>
                      <span className="font-semibold tabular-nums">{formatMoney(unitCost)}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Bu projeden m² maliyeti çıkarılamadı (inşaat alanı ve bölüm alanları yok).</span>
                  )}
                </div>
                {refUnit?.approx && (
                  <p className="text-xs text-amber-800 sm:col-span-2">
                    {ref.name} projesine inşaat alanı girilmemiş. m² maliyeti, net daire alanı ({formatNumber(ref.netArea, 0)} m²) başına maliyetin %{formatNumber(num(netRatio, 75), 0)} net oranıyla
                    inşaat alanına çevrilmesiyle yaklaşık bulundu. Projenin bloklarına inşaat alanını girerseniz kesinleşir.
                  </p>
                )}
              </>
            ) : (
              <FormField id="es-unit" label="m² maliyeti (TL)" required className="sm:col-span-2">
                <Input id="es-unit" inputMode="decimal" value={manualUnit} onChange={(e) => setManualUnit(e.target.value)} placeholder="ör. 20.000" />
              </FormField>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>3. Ek giderler</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <FormField id="es-extra" label="Ruhsat, proje, harç (TL)" hint="Götürü toplam">
              <Input id="es-extra" inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="0" />
            </FormField>
            <FormField id="es-cont" label="Beklenmeyen giderler (%)" hint="Yapım maliyetine eklenir">
              <Input id="es-cont" inputMode="decimal" value={contingency} onChange={(e) => setContingency(e.target.value)} />
            </FormField>
            <FormField id="es-bfactor" label="Bodrum maliyet katsayısı" hint="1 = normal katla aynı">
              <Input id="es-bfactor" inputMode="decimal" value={basementFactor} onChange={(e) => setBasementFactor(e.target.value)} />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>4. Satılabilir alan ve satış (isteğe bağlı)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <FormField id="es-net" label="Net alan oranı (%)" hint="Daire net alanlarının zemin üstü inşaat alanına oranı">
              <Input id="es-net" inputMode="decimal" value={netRatio} onChange={(e) => setNetRatio(e.target.value)} />
            </FormField>
            <FormField id="es-avg" label="Ortalama daire net m²" hint="Daire sayısını tahmin eder">
              <Input id="es-avg" inputMode="decimal" value={avgUnit} onChange={(e) => setAvgUnit(e.target.value)} placeholder="ör. 94" />
            </FormField>
            <FormField id="es-land" label="Arsa sahibi payı (%)" hint="Kat karşılığında arsa sahibine kalan">
              <Input id="es-land" inputMode="decimal" value={landShare} onChange={(e) => setLandShare(e.target.value)} />
            </FormField>
            <FormField id="es-sale" label="Net m² satış fiyatı (TL)" hint="Girilirse kâr tahmini çıkar">
              <Input id="es-sale" inputMode="decimal" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} />
            </FormField>
          </CardContent>
        </Card>
      </div>

      <div className="grid content-start gap-4">
        <Card className={cn("py-4", !ready && "opacity-70")}>
          <CardContent className="grid gap-4">
            <div>
              <p className="text-xs text-muted-foreground">Tahmini toplam maliyet (KDV ve arsa hariç)</p>
              <p className="text-4xl font-semibold tabular-nums">{ready ? formatMoney(result.total) : "—"}</p>
              {!ready && <p className="text-sm text-muted-foreground">Tabla alanını ve m² maliyetini girin.</p>}
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Figure label="İnşaat alanı" value={`${formatNumber(result.constructionArea, 0)} m²`} note={`Zemin üstü ${formatNumber(result.aboveArea, 0)} + bodrum ${formatNumber(result.basementTotal, 0)}`} />
              <Figure label="m² maliyeti (kullanılan)" value={unitCost.gt(0) ? formatMoney(unitCost) : "—"} />
              <Figure label="Toplamın inşaat m²'sine düşen" value={result.perConstructionM2 && ready ? formatMoney(result.perConstructionM2) : "—"} />
              <Figure label="Yapım maliyeti" value={formatMoney(result.constructionCost)} />
              <Figure label="Beklenmeyen giderler" value={formatMoney(result.contingency)} />
              <Figure label="Ek giderler" value={formatMoney(result.extraCosts)} />
            </div>
            <div className="grid grid-cols-2 gap-4 border-t pt-4 sm:grid-cols-3">
              <Figure label="Tahmini net satılabilir alan" value={`${formatNumber(result.netArea, 0)} m²`} note={result.unitsEstimate != null ? `≈ ${result.unitsEstimate} daire` : undefined} />
              <Figure label="Müteahhide kalan net alan" value={`${formatNumber(result.contractorNetArea, 0)} m²`} />
              <Figure label="Müteahhit net m² maliyeti" value={result.costPerContractorNet && ready ? formatMoney(result.costPerContractorNet) : "—"} note="Toplam maliyet ÷ müteahhide kalan net m²" />
              {result.revenue && (
                <>
                  <Figure label="Tahmini satış" value={formatMoney(result.revenue)} />
                  <Figure label="Tahmini kâr" value={formatMoney(result.profit)} tone={result.profit?.isNegative() ? "danger" : undefined} />
                  <Figure label="Kâr marjı" value={result.margin ? `%${formatNumber(result.margin, 1)}` : "—"} tone={result.margin?.isNegative() ? "danger" : undefined} />
                </>
              )}
            </div>
            {result.warnings.length > 0 && ready && (
              <ul className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {result.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="gap-0 pb-0">
          <CardHeader className="pb-3">
            <CardTitle>Kalem dağılımı</CardTitle>
            <CardDescription>Yapım maliyetinin işlere dağılımı. Oranları değiştirebilirsiniz.</CardDescription>
            <CardAction className="print:hidden">
              <Button size="sm" variant="ghost" onClick={() => pickShares(shareSource)} title="Oranları seçili kaynağa geri döndür">
                <RotateCcwIcon />
              </Button>
            </CardAction>
          </CardHeader>
          <div className="px-4 pb-3 print:hidden">
            <NativeSelect aria-label="Dağılım kaynağı" value={shareSource} onChange={(e) => pickShares(e.target.value)}>
              <option value="default">Varsayılan oranlar (konut)</option>
              {references
                .filter((r) => r.shares)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} projesinin gerçek dağılımı
                  </option>
                ))}
            </NativeSelect>
          </div>
          <ul className="divide-y border-t text-sm">
            {shares.map((s, i) => {
              const b = result.breakdown[i];
              return (
                <li key={s.code} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 px-4 py-2">
                  <span className="min-w-0">
                    <span className="block truncate">
                      <span className="text-muted-foreground">{s.code}</span> {s.name}
                    </span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-primary/70" style={{ width: `${(Number(b?.amount ?? 0) / maxAmount) * 100}%` }} />
                    </span>
                  </span>
                  <span className="flex items-center gap-1">
                    <Input aria-label={`${s.name} oranı`} inputMode="decimal" className="h-8 w-16 text-right print:hidden" value={s.percent} onChange={(e) => setShares((x) => x.map((y, j) => (j === i ? { ...y, percent: e.target.value } : y)))} />
                    <span className="hidden tabular-nums print:inline">{s.percent}</span>
                    <span className="text-muted-foreground">%</span>
                  </span>
                  <span className="w-32 text-right font-medium tabular-nums">{ready && b ? formatMoney(b.amount) : "—"}</span>
                </li>
              );
            })}
            <li className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 bg-muted/30 px-4 py-2 font-medium">
              <span>Yapım maliyeti</span>
              <span className={cn("tabular-nums", !result.shareTotal.eq(100) && "text-amber-700")}>%{formatNumber(result.shareTotal, 1)}</span>
              <span className="w-32 text-right tabular-nums">{ready ? formatMoney(result.constructionCost) : "—"}</span>
            </li>
          </ul>
        </Card>
        <p className="text-xs text-muted-foreground">
          Bu bir ön tahmindir: zemin etüdü, proje ve metraj yapılınca proje açılıp ayrıntılı bütçe girilmelidir. KDV, arsa bedeli, finansman ve satış giderleri dahil değildir.
        </p>
      </div>
    </div>
  );
}
