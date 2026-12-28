import "server-only";
import Decimal from "decimal.js";
import { projectIdsWithCapability } from "@/lib/auth/access";
import { topCode } from "@/lib/budget/budget";
import { ESTIMATE_GROUP_CODES, sharesFromActuals } from "@/lib/estimate/estimate";
import { COST_KINDS } from "@/lib/expenses/kinds";
import { requireGlobalCapability } from "./access";
import { db } from "./db";

// Maliyet tahmini için referans projeler: gerçekleşen yapım maliyeti, inşaat alanı ve kalem dağılımı.

const dec = (v: { toString(): string } | null | undefined) => new Decimal(v?.toString() ?? 0);

export async function estimateReferences() {
  const { scope } = await requireGlobalCapability("estimate.use");
  const where = projectIdsWithCapability(scope, "expense.viewAll");
  const projects = await db.project.findMany({
    where: { ...(where.projectId ? { id: where.projectId } : {}), status: { not: "ARCHIVED" } },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      status: true,
      blocks: { select: { constructionArea: true, floorCount: true, basementCount: true } },
      units: { select: { netArea: true } },
    },
  });
  if (projects.length === 0) return [];
  const ids = projects.map((p) => p.id);
  const [sums, items, range] = await Promise.all([
    db.expense.groupBy({
      by: ["projectId", "costItemId"],
      where: { projectId: { in: ids }, deletedAt: null, approvalStatus: "APPROVED", kind: { in: [...COST_KINDS] } },
      _sum: { netAmountTry: true },
    }),
    db.costItem.findMany({ where: { projectId: { in: ids } }, select: { id: true, code: true, name: true, projectId: true } }),
    db.expense.groupBy({
      by: ["projectId"],
      where: { projectId: { in: ids }, deletedAt: null, approvalStatus: "APPROVED", kind: { in: [...COST_KINDS] } },
      _min: { date: true },
      _max: { date: true },
    }),
  ]);
  const itemById = new Map(items.map((i) => [i.id, i]));
  return projects
    .map((p) => {
      const byGroup = new Map<string, Decimal>();
      let all = new Decimal(0);
      for (const s of sums.filter((x) => x.projectId === p.id)) {
        const item = s.costItemId ? itemById.get(s.costItemId) : undefined;
        const group = item ? topCode(item.code) : "—";
        const amount = dec(s._sum.netAmountTry);
        if (group !== "01") all = all.plus(amount);
        byGroup.set(group, (byGroup.get(group) ?? new Decimal(0)).plus(amount));
      }
      const construction = ESTIMATE_GROUP_CODES.reduce((s, c) => s.plus(byGroup.get(c) ?? 0), new Decimal(0));
      const names = new Map(items.filter((i) => i.projectId === p.id && !i.code.includes(".")).map((i) => [i.code, i.name]));
      const area = p.blocks.reduce((s, b) => s.plus(dec(b.constructionArea)), new Decimal(0));
      const netArea = p.units.reduce((s, u) => s.plus(dec(u.netArea)), new Decimal(0));
      const r = range.find((x) => x.projectId === p.id);
      // Harcamaların ortası: m² maliyetinin "hangi tarihin fiyatı" olduğu
      const mid = r?._min.date && r._max.date ? new Date((r._min.date.getTime() + r._max.date.getTime()) / 2) : null;
      return {
        id: p.id,
        name: p.name,
        status: p.status,
        constructionArea: area,
        netArea,
        floors: p.blocks.reduce((m, b) => Math.max(m, b.floorCount ?? 0), 0),
        basements: p.blocks.reduce((m, b) => Math.max(m, b.basementCount ?? 0), 0),
        construction,
        allExceptLand: all,
        unitCost: area.gt(0) && construction.gt(0) ? construction.div(area).toDecimalPlaces(2) : null,
        unitCostAll: area.gt(0) && all.gt(0) ? all.div(area).toDecimalPlaces(2) : null,
        perNet: netArea.gt(0) && all.gt(0) ? all.div(netArea).toDecimalPlaces(2) : null,
        shares: sharesFromActuals(byGroup, names),
        midDate: mid,
        firstDate: r?._min.date ?? null,
        lastDate: r?._max.date ?? null,
      };
    })
    .filter((p) => p.allExceptLand.gt(0));
}
