// Tabla alanından tahmini maliyet (saf modül): inşaat alanı, yapım maliyeti, kalem dağılımı,
// satılabilir net alan ve isteğe bağlı satış / kâr tahmini. Para decimal.js ile.
import Decimal from "decimal.js";

const zero = () => new Decimal(0);

/**
 * Yapım maliyetinin gruplara varsayılan dağılımı (%; toplam 100). Konut için kaba bir başlangıç;
 * ekranda değiştirilebilir veya tamamlanmış bir projenin gerçek dağılımı kullanılabilir.
 */
export const DEFAULT_GROUP_SHARES: readonly { code: string; name: string; percent: number }[] = [
  { code: "03", name: "Şantiye kurulumu ve genel giderler", percent: 6 },
  { code: "04", name: "Hafriyat ve zemin", percent: 4 },
  { code: "05", name: "Temel ve betonarme (kaba inşaat)", percent: 32 },
  { code: "06", name: "Duvarlar ve çatı", percent: 7 },
  { code: "07", name: "Cephe", percent: 7 },
  { code: "08", name: "İnce işler", percent: 22 },
  { code: "09", name: "Mekanik tesisat", percent: 9 },
  { code: "10", name: "Elektrik ve zayıf akım", percent: 7 },
  { code: "11", name: "Asansör", percent: 3 },
  { code: "12", name: "Ortak alanlar, peyzaj ve çevre düzeni", percent: 3 },
];

/** Yapım (inşaat) maliyetine giren gruplar: arsa, ruhsat, finansman, pazarlama, vergi ve risk hariç. */
export const ESTIMATE_GROUP_CODES = DEFAULT_GROUP_SHARES.map((g) => g.code);

export type EstimateInput = {
  /** Tabla (taban oturumu) alanı, m² */
  footprint: Decimal;
  /** Zemin dahil zemin üstü kat adedi */
  floors: number;
  /** Bodrum kat adedi */
  basements: number;
  /** Bir bodrum katın alanı (boşsa tabla alanı) */
  basementArea: Decimal | null;
  /** İnşaat alanı başına yapım maliyeti (TL/m²) */
  unitCost: Decimal;
  /** Bodrum m² maliyetinin normal kata oranı (1 = aynı) */
  basementFactor: Decimal;
  /** Ruhsat, proje, harç gibi götürü ek giderler (TL) */
  extraCosts: Decimal;
  /** Beklenmeyen giderler payı (yapım maliyetinin %'si) */
  contingencyPercent: Decimal;
  /** Satılabilir net alanın zemin üstü inşaat alanına oranı (%) */
  netRatioPercent: Decimal;
  /** Ortalama daire net alanı (boşsa daire sayısı tahmini yapılmaz) */
  avgUnitNet: Decimal | null;
  /** Net m² satış fiyatı (boşsa satış ve kâr tahmini yapılmaz) */
  salePricePerNet: Decimal | null;
  /** Kat karşılığında arsa sahibine kalan pay (%) */
  landownerSharePercent: Decimal;
  shares: readonly { code: string; name: string; percent: Decimal }[];
};

export type EstimateResult = {
  aboveArea: Decimal;
  basementTotal: Decimal;
  constructionArea: Decimal;
  constructionCost: Decimal;
  contingency: Decimal;
  extraCosts: Decimal;
  total: Decimal;
  perConstructionM2: Decimal | null;
  netArea: Decimal;
  contractorNetArea: Decimal;
  costPerContractorNet: Decimal | null;
  unitsEstimate: number | null;
  revenue: Decimal | null;
  profit: Decimal | null;
  margin: Decimal | null;
  breakdown: { code: string; name: string; percent: Decimal; amount: Decimal }[];
  shareTotal: Decimal;
  warnings: string[];
};

const money = (v: Decimal) => v.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

export function estimateCost(input: EstimateInput): EstimateResult {
  const warnings: string[] = [];
  const floors = Math.max(0, Math.floor(input.floors));
  const basements = Math.max(0, Math.floor(input.basements));
  const aboveArea = input.footprint.times(floors);
  const basementTotal = (input.basementArea ?? input.footprint).times(basements);
  const constructionArea = aboveArea.plus(basementTotal);
  const constructionCost = money(aboveArea.times(input.unitCost).plus(basementTotal.times(input.unitCost).times(input.basementFactor)));
  const contingency = money(constructionCost.times(input.contingencyPercent).div(100));
  const total = constructionCost.plus(contingency).plus(input.extraCosts);

  const shareTotal = input.shares.reduce((s, g) => s.plus(g.percent), zero());
  if (input.shares.length && !shareTotal.eq(100)) warnings.push(`Kalem oranlarının toplamı %${shareTotal.toString()}; dağılım bu toplama göre oranlandı.`);
  const breakdown = input.shares.map((g) => ({
    code: g.code,
    name: g.name,
    percent: shareTotal.gt(0) ? g.percent.div(shareTotal).times(100).toDecimalPlaces(1) : zero(),
    amount: shareTotal.gt(0) ? money(constructionCost.times(g.percent).div(shareTotal)) : zero(),
  }));
  // yuvarlama farkını en büyük kaleme ver: dağılım toplamı yapım maliyetine eşit kalsın
  if (breakdown.length && shareTotal.gt(0)) {
    const diff = constructionCost.minus(breakdown.reduce((s, b) => s.plus(b.amount), zero()));
    const largest = breakdown.reduce((a, b) => (b.amount.gt(a.amount) ? b : a));
    largest.amount = largest.amount.plus(diff);
  }

  const netArea = aboveArea.times(input.netRatioPercent).div(100).toDecimalPlaces(2);
  const contractorNetArea = netArea.times(new Decimal(100).minus(input.landownerSharePercent)).div(100).toDecimalPlaces(2);
  const unitsEstimate = input.avgUnitNet && input.avgUnitNet.gt(0) ? netArea.div(input.avgUnitNet).floor().toNumber() : null;
  const revenue = input.salePricePerNet && input.salePricePerNet.gt(0) ? money(contractorNetArea.times(input.salePricePerNet)) : null;
  const profit = revenue ? revenue.minus(total) : null;
  if (floors === 0) warnings.push("Zemin üstü kat adedi 0.");
  if (input.unitCost.lte(0)) warnings.push("m² birim maliyeti girilmedi.");

  return {
    aboveArea,
    basementTotal,
    constructionArea,
    constructionCost,
    contingency,
    extraCosts: input.extraCosts,
    total,
    perConstructionM2: constructionArea.gt(0) ? money(total.div(constructionArea)) : null,
    netArea,
    contractorNetArea,
    costPerContractorNet: contractorNetArea.gt(0) ? money(total.div(contractorNetArea)) : null,
    unitsEstimate,
    revenue,
    profit,
    margin: revenue && revenue.gt(0) && profit ? profit.div(revenue).times(100).toDecimalPlaces(1) : null,
    breakdown,
    shareTotal,
    warnings,
  };
}

/** Eski bir m² maliyetini bugüne taşır: maliyet × (1 + aylık artış)^ay. */
export function inflateUnitCost(base: Decimal, monthlyPercent: Decimal, months: number): Decimal {
  if (months <= 0 || monthlyPercent.isZero()) return base;
  return money(base.times(new Decimal(1).plus(monthlyPercent.div(100)).pow(months)));
}

/** Gerçekleşen harcamaların gruplara dağılımı (%), yapım gruplarıyla sınırlı; toplam 0 ise null. */
export function sharesFromActuals(byGroup: ReadonlyMap<string, Decimal>, names: ReadonlyMap<string, string>): { code: string; name: string; percent: Decimal }[] | null {
  const total = ESTIMATE_GROUP_CODES.reduce((s, c) => s.plus(byGroup.get(c) ?? 0), zero());
  if (total.lte(0)) return null;
  return ESTIMATE_GROUP_CODES.map((code) => ({
    code,
    name: names.get(code) ?? DEFAULT_GROUP_SHARES.find((g) => g.code === code)!.name,
    percent: (byGroup.get(code) ?? zero()).div(total).times(100).toDecimalPlaces(1),
  }));
}

/** İki tarih arasındaki tam ay sayısı (b − a). */
export function monthsBetween(a: Date, b: Date): number {
  return Math.max(0, (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()));
}
