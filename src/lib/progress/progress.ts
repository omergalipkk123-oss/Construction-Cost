// Şantiye ilerlemesi (saf modül): iş aşamalarının ağırlıklı tamamlanma yüzdesi, plana göre beklenen
// yüzde ve tarihe göre ilerleme geçmişi. Tutar yok; yüzdeler decimal.js ile.
import Decimal from "decimal.js";

const zero = () => new Decimal(0);
const DAY = 86_400_000;

/** Yeni projeye önerilen aşamalar ve ağırlıkları (toplam 100). Proje sayfasında değiştirilebilir. */
export const DEFAULT_STAGES: readonly { name: string; weight: number }[] = [
  { name: "Ruhsat ve şantiye hazırlığı", weight: 3 },
  { name: "Hafriyat ve iksa", weight: 5 },
  { name: "Temel ve bodrum perdeleri", weight: 10 },
  { name: "Kaba inşaat (karkas)", weight: 30 },
  { name: "Duvar örme", weight: 7 },
  { name: "Çatı", weight: 4 },
  { name: "Tesisat (sıhhi, elektrik, mekanik)", weight: 12 },
  { name: "Sıva ve şap", weight: 7 },
  { name: "İnce işler (seramik, boya, parke, kapı, dolap)", weight: 14 },
  { name: "Cephe ve mantolama", weight: 5 },
  { name: "Asansör", weight: 2 },
  { name: "Çevre düzenleme ve peyzaj", weight: 1 },
];

export type StageLike = { weight: Decimal; percent: Decimal };

/** Ağırlıklı genel ilerleme (%): Σ ağırlık × yüzde ÷ Σ ağırlık; aşama yoksa 0. */
export function overallProgress(stages: readonly StageLike[]): Decimal {
  const total = stages.reduce((s, x) => s.plus(x.weight), zero());
  if (total.lte(0)) return zero();
  return stages
    .reduce((s, x) => s.plus(x.weight.times(Decimal.min(Decimal.max(x.percent, 0), 100))), zero())
    .div(total)
    .toDecimalPlaces(1, Decimal.ROUND_HALF_UP);
}

const dayMs = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** Aşamanın plana göre bugün olması gereken yüzdesi (planlanan başlangıç–bitiş arasında doğrusal). */
export function plannedStagePercent(stage: { plannedStart: Date | null; plannedEnd: Date | null }, today: Date): Decimal | null {
  if (!stage.plannedStart || !stage.plannedEnd) return null;
  const start = dayMs(stage.plannedStart);
  const end = dayMs(stage.plannedEnd);
  const t = dayMs(today);
  if (t < start) return zero();
  if (t >= end || end <= start) return new Decimal(100);
  return new Decimal(t - start).div(end - start).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP);
}

/**
 * Plan karşılaştırması: yalnız planlanan tarihi girilmiş aşamalarda, bugün olması gereken yüzde ile
 * gerçekleşen yüzde (aynı aşamaların ağırlıklı ortalaması). Hiç plan yoksa null. `coverage`: bu
 * aşamaların toplam ağırlık içindeki payı (%).
 */
export function plannedOverall(
  stages: readonly (StageLike & { plannedStart: Date | null; plannedEnd: Date | null })[],
  today: Date,
): { planned: Decimal; actual: Decimal; coverage: Decimal } | null {
  const rows = stages.map((s) => ({ s, p: plannedStagePercent(s, today) })).filter((x): x is { s: (typeof stages)[number]; p: Decimal } => x.p !== null);
  if (!rows.length) return null;
  const total = stages.reduce((a, x) => a.plus(x.weight), zero());
  const covered = rows.reduce((a, x) => a.plus(x.s.weight), zero());
  return {
    planned: overallProgress(rows.map((x) => ({ weight: x.s.weight, percent: x.p }))),
    actual: overallProgress(rows.map((x) => x.s)),
    coverage: total.gt(0) ? covered.div(total).times(100).toDecimalPlaces(0) : zero(),
  };
}

export type StageState = "DONE" | "LATE" | "BEHIND" | "IN_PROGRESS" | "NOT_STARTED";

/** Aşamanın durumu: bitti, gecikti (plan bitişi geçti), plandan geride (10 puandan fazla), sürüyor, başlamadı. */
export function stageState(stage: { percent: Decimal; plannedStart: Date | null; plannedEnd: Date | null }, today: Date): StageState {
  if (stage.percent.gte(100)) return "DONE";
  if (stage.plannedEnd && dayMs(today) > dayMs(stage.plannedEnd)) return "LATE";
  const planned = plannedStagePercent(stage, today);
  if (planned && planned.minus(stage.percent).gt(10)) return "BEHIND";
  return stage.percent.gt(0) ? "IN_PROGRESS" : "NOT_STARTED";
}

/**
 * İlerleme geçmişi: güncellemeler tarih sırasıyla uygulanır, her güncelleme gününün sonundaki genel yüzde.
 * Güncellemesi olmayan aşama 0 sayılır (geçmiş yalnız girilen kayıtlardan çıkar).
 */
export function progressHistory(
  stages: readonly { id: string; weight: Decimal }[],
  updates: readonly { stageId: string; date: Date; percent: Decimal; createdAt?: Date }[],
): { date: Date; overall: Decimal }[] {
  const current = new Map(stages.map((s) => [s.id, zero()]));
  const sorted = [...updates]
    .filter((u) => current.has(u.stageId))
    .sort((a, b) => dayMs(a.date) - dayMs(b.date) || (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
  const out: { date: Date; overall: Decimal }[] = [];
  for (const u of sorted) {
    current.set(u.stageId, u.percent);
    const overall = overallProgress(stages.map((s) => ({ weight: s.weight, percent: current.get(s.id)! })));
    const last = out[out.length - 1];
    if (last && dayMs(last.date) === dayMs(u.date)) last.overall = overall;
    else out.push({ date: new Date(dayMs(u.date)), overall });
  }
  return out;
}

/** Ağırlık toplamı 100 değilse uyarı metni. */
export function weightWarning(stages: readonly { weight: Decimal }[]): string | null {
  if (stages.length === 0) return null;
  const total = stages.reduce((s, x) => s.plus(x.weight), zero());
  return total.eq(100) ? null : `Aşama ağırlıklarının toplamı ${total.toString()} (100 olması önerilir; genel yüzde yine de ağırlıklara göre oranlanır).`;
}

export const daysBetween = (a: Date, b: Date) => Math.round((dayMs(b) - dayMs(a)) / DAY);
