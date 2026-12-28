import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";
import { NoAccess } from "@/components/purchasing/shared";
import { monthsBetween } from "@/lib/estimate/estimate";
import { ActionError } from "@/server/access";
import { estimateReferences } from "@/server/estimate";
import { EstimateCalculator, type EstimateReference } from "./estimate-calculator";

export const metadata: Metadata = { title: "Maliyet tahmini" };

export default async function EstimatePage() {
  let refs: Awaited<ReturnType<typeof estimateReferences>>;
  try {
    refs = await estimateReferences();
  } catch (error) {
    if (error instanceof ActionError) return <NoAccess text={error.message} />;
    throw error;
  }
  const now = new Date();
  const references: EstimateReference[] = refs.map((r) => ({
    id: r.id,
    name: r.name,
    constructionArea: r.constructionArea.toString(),
    netArea: r.netArea.toString(),
    floors: r.floors,
    basements: r.basements,
    construction: r.construction.toString(),
    allExceptLand: r.allExceptLand.toString(),
    unitCost: r.unitCost?.toString() ?? null,
    unitCostAll: r.unitCostAll?.toString() ?? null,
    perNet: r.perNet?.toString() ?? null,
    shares: r.shares?.map((s) => ({ ...s, percent: s.percent.toString() })) ?? null,
    midDate: r.midDate?.toISOString() ?? null,
    firstDate: r.firstDate?.toISOString() ?? null,
    lastDate: r.lastDate?.toISOString() ?? null,
    months: r.midDate ? monthsBetween(r.midDate, now) : 0,
  }));
  return (
    <>
      <PageHeader
        title="Maliyet tahmini"
        description="Tabla alanı ve kat sayısından inşaat alanını, m² maliyetinden tahmini toplam maliyeti ve kalem dağılımını hesaplar. Arsa almadan veya kat karşılığı anlaşmadan önce hızlı ön fizibilite için."
        actions={<PrintButton />}
      />
      <EstimateCalculator references={references} />
    </>
  );
}
