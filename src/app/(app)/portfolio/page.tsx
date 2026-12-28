import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ProjectCard, SpendFigure } from "@/components/project-card";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { projectRole } from "@/lib/auth/access";
import { hasCapability } from "@/lib/auth/roles";
import { totalConstructionArea } from "@/lib/calc/zoning";
import { DUE_BUCKET_LABELS } from "@/lib/expenses/payables";
import { Decimal, formatDateOnly, formatMoney, formatNumber } from "@/lib/format";
import { PROJECT_STATUS_ORDER } from "@/lib/labels";
import { getAccess } from "@/server/access";
import { listProjects } from "@/server/projects";
import { AlertList } from "@/components/purchasing/shared";
import { budgetTotals } from "@/server/budget";
import { controlSummaries } from "@/server/control";
import { progressSummaries } from "@/server/progress";
import { salesSummaries } from "@/server/sales";
import { connectionAlertOverview } from "@/server/connections";
import { listPayables, spendSummaries } from "@/server/reports";

export const metadata: Metadata = { title: "Portföy" };

export default async function PortfolioPage() {
  const { user, scope } = await getAccess();
  const canSeeSpend = hasCapability(user.role, "expense.viewAll");
  const [projects, spend, payables, connectionAlerts] = await Promise.all([
    listProjects({ statuses: PROJECT_STATUS_ORDER.filter((status) => status !== "ARCHIVED") }),
    canSeeSpend ? spendSummaries() : null,
    canSeeSpend ? listPayables() : null,
    connectionAlertOverview(),
  ]);
  const budgetProjects = projects.filter((p) => hasCapability(projectRole(scope, p.id), "budget.view")).map((p) => p.id);
  const salesProjects = projects.filter((p) => hasCapability(projectRole(scope, p.id), "sales.view")).map((p) => p.id);
  const [budgets, controls, sales, progress] = await Promise.all([
    budgetTotals(budgetProjects),
    controlSummaries(budgetProjects),
    salesSummaries(salesProjects),
    progressSummaries(projects.map((p) => p.id)),
  ]);
  const salesTotals = [...sales.values()].reduce(
    (acc, v) => ({ collected: acc.collected.plus(v.collectedTry), remaining: acc.remaining.plus(v.remainingTry), overdue: acc.overdue.plus(v.overdueTry), overdueCount: acc.overdueCount + v.overdueCount }),
    { collected: new Decimal(0), remaining: new Decimal(0), overdue: new Decimal(0), overdueCount: 0 },
  );
  const budgetTotal = [...budgets.values()].reduce((s, v) => s.plus(v), new Decimal(0));
  const canCreate = hasCapability(user.role, "project.create");
  const blockCount = projects.reduce((sum, project) => sum + project._count.blocks, 0);
  const area = totalConstructionArea(projects.flatMap((project) => project.blocks));

  const visible = projects.filter((p) => hasCapability(projectRole(scope, p.id), "expense.viewAll"));
  const totals = visible.reduce(
    (acc, p) => {
      const s = spend?.summaries.get(p.id);
      return {
        net: acc.net.plus(s?.net ?? 0),
        pending: acc.pending + (s?.pending ?? 0),
        unpaid: acc.unpaid.plus(s?.unpaid ?? 0),
      };
    },
    { net: new Decimal(0), pending: 0, unpaid: new Decimal(0) },
  );
  const soon = (payables ?? []).filter((r) => r.bucket === "overdue" || r.bucket === "thisWeek");
  const soonTotal = soon.reduce((s, r) => s.plus(r.totalTry), new Decimal(0));

  return (
    <>
      <PageHeader
        title="Portföy"
        description="Tüm projelerin özeti ve bu hafta yapılacaklar."
        actions={
          canCreate && (
            <Button asChild>
              <Link href="/projects/new">
                <PlusIcon />
                Yeni proje
              </Link>
            </Button>
          )
        }
      />

      <Card className="mb-6 py-4">
        <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <p className="text-xs text-muted-foreground">Aktif proje</p>
            <p className="text-lg font-semibold tabular-nums">{projects.length}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Blok · inşaat alanı</p>
            <p className="text-lg font-semibold tabular-nums">
              {blockCount} · {formatNumber(area, 0)} m²
            </p>
          </div>
          {budgetProjects.length > 0 ? (
            <SpendFigure label="Toplam bütçe (KDV hariç)" value={budgetTotal} note={`${[...budgets.values()].filter((v) => v.gt(0)).length} projede bütçe var`} />
          ) : (
            <div />
          )}
          {canSeeSpend ? (
            <>
              <SpendFigure label="Toplam harcanan (KDV hariç)" value={totals.net} note="Onaylı kayıtlar" />
              <SpendFigure label="Ödenmemiş (KDV dahil)" value={totals.unpaid} />
              <div>
                <p className="text-xs text-muted-foreground">Onay bekleyen</p>
                <p className="text-lg font-semibold tabular-nums">{totals.pending}</p>
              </div>
            </>
          ) : salesProjects.length > 0 ? (
            <>
              <SpendFigure label="Tahsil edilen" value={salesTotals.collected} />
              <SpendFigure label="Kalan alacak" value={salesTotals.remaining} note={salesTotals.overdueCount ? `${salesTotals.overdueCount} taksit gecikmiş` : "Gecikme yok"} />
            </>
          ) : (
            <div />
          )}
        </CardContent>
      </Card>

      {canSeeSpend && soon.length > 0 && (
        <Card className="mb-6 gap-2">
          <CardHeader>
            <CardTitle>Bu hafta ödenecekler</CardTitle>
            <CardAction>
              <Button asChild variant="ghost" size="sm">
                <Link href="/company/payables">Vade listesi</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <p className="mb-2 text-sm">
              {soon.length} kayıt · <strong className="tabular-nums">{formatMoney(soonTotal)}</strong>
            </p>
            <ul className="grid grid-cols-1 gap-1.5 text-sm">
              {soon.slice(0, 6).map((row) => (
                <li key={row.key} className="flex flex-wrap justify-between gap-2">
                  <Link href={row.href} className="min-w-0 truncate hover:underline">
                    <span className={row.bucket === "overdue" ? "text-destructive" : ""}>
                      {row.dueDate ? formatDateOnly(row.dueDate) : "—"}
                    </span>{" "}
                    · {row.supplier ?? "Tedarikçi yok"} · {row.project}
                  </Link>
                  <span className="tabular-nums">{formatMoney(row.totalTry)}</span>
                </li>
              ))}
            </ul>
            {soon.some((r) => r.bucket === "overdue") && (
              <p className="mt-2 text-xs text-destructive">Kırmızı tarihler: {DUE_BUCKET_LABELS.overdue.toLocaleLowerCase("tr-TR")}.</p>
            )}
          </CardContent>
        </Card>
      )}

      {connectionAlerts && connectionAlerts.length > 0 && (
        <Card className="mb-6 gap-2">
          <CardHeader>
            <CardTitle>Bağlantı uyarıları</CardTitle>
            <CardAction>
              <Button asChild variant="ghost" size="sm">
                <Link href="/company/connections">Bağlantılar</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ul className="grid grid-cols-1 gap-3 text-sm">
              {connectionAlerts.slice(0, 6).map((c) => (
                <li key={c.id}>
                  <Link href={`/company/connections/${c.id}`} className="font-medium hover:underline">
                    {c.no} · {c.supplier}
                  </Link>
                  <AlertList alerts={c.alerts} className="mt-1" />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {projects.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-center text-sm text-muted-foreground">
            {canCreate
              ? "Henüz proje yok. “Yeni proje” ile ilk projenizi oluşturun."
              : "Size henüz bir proje atanmadı. Yöneticinizden proje yetkisi isteyin."}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              spend={
                hasCapability(projectRole(scope, project.id), "expense.viewAll")
                  ? (spend?.summaries.get(project.id) ?? null)
                  : undefined
              }
              budget={budgets.has(project.id) ? budgets.get(project.id) : undefined}
              control={controls.get(project.id) ?? null}
              sales={sales.get(project.id)}
              progress={progress.get(project.id)}
            />
          ))}
        </div>
      )}
    </>
  );
}
