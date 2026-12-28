import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Figure } from "@/components/purchasing/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { dateToDateInput, decimalToInput, formatDateOnly, formatNumber } from "@/lib/format";
import type { StageState } from "@/lib/progress/progress";
import { cn } from "@/lib/utils";
import { getProgress } from "@/server/progress";
import { AddDefaultStagesButton, DeleteStageButton, DeleteUpdateButton, StageDialog, UpdateProgressDialog } from "./progress-panels";

export const metadata: Metadata = { title: "Şantiye ilerlemesi" };

const STATE_LABELS: Record<StageState, string> = {
  DONE: "Bitti",
  LATE: "Gecikti",
  BEHIND: "Plandan geride",
  IN_PROGRESS: "Sürüyor",
  NOT_STARTED: "Başlamadı",
};
const STATE_STYLES: Record<StageState, string> = {
  DONE: "border-emerald-300 bg-emerald-50 text-emerald-800",
  LATE: "border-red-300 bg-red-50 text-red-700",
  BEHIND: "border-amber-300 bg-amber-50 text-amber-800",
  IN_PROGRESS: "border-sky-300 bg-sky-50 text-sky-800",
  NOT_STARTED: "",
};

const pct = (v: { toString(): string }) => `%${formatNumber(v.toString(), 1)}`;

function Bar({ value, planned, className }: { value: number; planned?: number | null; className?: string }) {
  return (
    <div className={cn("relative h-2.5 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div className={cn("h-full rounded-full", value >= 100 ? "bg-emerald-600" : "bg-primary")} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      {planned != null && <div className="absolute top-0 h-full w-0.5 bg-amber-600" style={{ left: `${Math.min(100, Math.max(0, planned))}%` }} title={`Plana göre ${formatNumber(planned, 1)}%`} />}
    </div>
  );
}

/** Basit ilerleme grafiği (0–100 %, tarih ekseni). */
function HistoryChart({ points }: { points: { date: Date; overall: number }[] }) {
  if (points.length < 2) return null;
  const W = 640;
  const H = 180;
  const pad = { l: 44, r: 12, t: 10, b: 26 };
  const t0 = points[0].date.getTime();
  const t1 = points[points.length - 1].date.getTime();
  const x = (t: number) => pad.l + ((t - t0) / Math.max(1, t1 - t0)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / 100) * (H - pad.t - pad.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.date.getTime()).toFixed(1)},${y(p.overall).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Genel ilerlemenin zaman içindeki değişimi">
      {[0, 25, 50, 75, 100].map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="stroke-border" strokeDasharray={v ? "3 3" : undefined} />
          <text x={pad.l - 6} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground text-[13px]">
            %{v}
          </text>
        </g>
      ))}
      <path d={path} fill="none" className="stroke-primary" strokeWidth={2.5} />
      {points.map((p) => (
        <circle key={p.date.getTime()} cx={x(p.date.getTime())} cy={y(p.overall)} r={3.5} className="fill-primary">
          <title>{`${formatDateOnly(p.date)}: %${formatNumber(p.overall, 1)}`}</title>
        </circle>
      ))}
      <text x={pad.l} y={H - 6} className="fill-muted-foreground text-[13px]">
        {formatDateOnly(points[0].date)}
      </text>
      <text x={W - pad.r} y={H - 6} textAnchor="end" className="fill-muted-foreground text-[13px]">
        {formatDateOnly(points[points.length - 1].date)}
      </text>
    </svg>
  );
}

export default async function ProgressPage({ params }: PageProps<"/projects/[projectId]/progress">) {
  const { projectId } = await params;
  const data = await getProgress(projectId);
  const today = dateToDateInput(new Date());
  const overall = Number(data.overall);
  const plan = data.planned;
  const planGap = plan ? Number(plan.planned) - Number(plan.actual) : 0;
  // Turuncu işaret genel çubukta yalnız tüm aşamaların planı varsa anlamlıdır
  const planned = plan && Number(plan.coverage) >= 100 ? Number(plan.planned) : null;
  const done = data.stages.filter((s) => s.state === "DONE").length;
  const late = data.stages.filter((s) => s.state === "LATE" || s.state === "BEHIND").length;

  return (
    <>
      <PageHeader
        title="Şantiye ilerlemesi"
        description="İnşaatın hangi aşamada olduğu: her iş aşamasının tamamlanma yüzdesi ve binanın genel ilerlemesi."
        actions={
          data.canEdit &&
          data.stages.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <UpdateProgressDialog projectId={projectId} today={today} stages={data.stages.map((s) => ({ id: s.id, name: s.name, percent: decimalToInput(s.percent) }))} />
              <StageDialog projectId={projectId} />
            </div>
          )
        }
      />

      {data.stages.length === 0 ? (
        <Card className="max-w-2xl">
          <CardContent className="grid gap-3 text-sm">
            <p className="font-medium">Bu projede henüz iş aşaması yok.</p>
            <p className="text-muted-foreground">
              “Önerilen aşamaları ekle” ile hafriyattan peyzaja 12 aşama ağırlıklarıyla eklenir (kaba inşaat %30, ince işler %14 …). Sonra adını, ağırlığını değiştirebilir, aşama ekleyip silebilirsiniz.
              Ardından “İlerlemeyi güncelle” ile her aşamanın yüzde kaçının bittiğini girersiniz; genel ilerleme kendiliğinden hesaplanır.
            </p>
            {data.canEdit ? (
              <div className="flex flex-wrap gap-2">
                <AddDefaultStagesButton projectId={projectId} />
                <StageDialog projectId={projectId} />
              </div>
            ) : (
              <p className="text-muted-foreground">Aşamaları yönetici, teknik ofis veya şantiye şefi ekleyebilir.</p>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          <Card className="py-4">
            <CardContent className="grid gap-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">Genel ilerleme</p>
                  <p className="text-4xl font-semibold tabular-nums">{pct(data.overall)}</p>
                </div>
                <p className="text-sm text-muted-foreground">
                  {data.lastDate ? `Son güncelleme ${formatDateOnly(data.lastDate)}` : "Henüz ilerleme girilmedi"}
                </p>
              </div>
              <Bar value={overall} planned={planned} className="h-4" />
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Figure
                  label="Plana göre olması gereken"
                  value={plan ? pct(plan.planned) : "—"}
                  note={
                    plan
                      ? `${Number(plan.coverage) < 100 ? `Plan tarihi girilen aşamalarda (ağırlık %${formatNumber(plan.coverage, 0)}): gerçekleşen ${pct(plan.actual)} · ` : ""}${planGap > 0 ? `${formatNumber(planGap, 1)} puan geride` : "plana uygun veya önde"}`
                      : "Aşamalara planlanan tarih girilirse hesaplanır"
                  }
                  tone={planGap > 5 ? "warn" : undefined}
                />
                <Figure label="Biten aşama" value={`${done} / ${data.stages.length}`} />
                <Figure label="Geciken / geride" value={String(late)} tone={late ? "warn" : undefined} />
                <Figure label="Kalan iş" value={pct(Math.max(0, 100 - overall))} />
              </div>
              {data.warning && <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">{data.warning}</p>}
            </CardContent>
          </Card>

          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
              <CardTitle>Aşamalar</CardTitle>
              <CardDescription>Çubuk tamamlanan kısmı, turuncu çizgi plana göre bugün olması gerekeni gösterir.</CardDescription>
            </CardHeader>
            <ul className="divide-y border-t">
              {data.stages.map((s) => {
                return (
                  <li key={s.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] sm:items-center">
                    <div className="min-w-0">
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">
                        Ağırlık %{formatNumber(s.weight, 1)}
                        {s.plannedStart || s.plannedEnd ? ` · plan ${s.plannedStart ? formatDateOnly(s.plannedStart) : "?"} – ${s.plannedEnd ? formatDateOnly(s.plannedEnd) : "?"}` : ""}
                        {s.lastUpdate ? ` · ${formatDateOnly(s.lastUpdate.date)} ${s.lastUpdate.by}` : ""}
                      </p>
                      {s.note && <p className="text-xs text-muted-foreground">{s.note}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                      <Bar value={Number(s.percent)} />
                      <span className="w-14 text-right font-medium tabular-nums">{pct(s.percent)}</span>
                    </div>
                    <div className="flex items-center justify-end gap-1">
                      {s.state !== "NOT_STARTED" && (
                        <Badge variant="outline" className={STATE_STYLES[s.state]}>
                          {STATE_LABELS[s.state]}
                        </Badge>
                      )}
                      {data.canEdit && (
                        <>
                          <StageDialog
                            projectId={projectId}
                            stageId={s.id}
                            initial={{
                              name: s.name,
                              weight: decimalToInput(s.weight),
                              plannedStart: s.plannedStart ? dateToDateInput(s.plannedStart) : "",
                              plannedEnd: s.plannedEnd ? dateToDateInput(s.plannedEnd) : "",
                              note: s.note ?? "",
                              sortOrder: String(s.sortOrder),
                            }}
                          />
                          <DeleteStageButton projectId={projectId} stageId={s.id} name={s.name} />
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          {data.history.length >= 2 && (
            <Card>
              <CardHeader>
                <CardTitle>İlerleme grafiği</CardTitle>
                <CardDescription>Girilen güncellemelere göre genel ilerlemenin zaman içindeki değişimi.</CardDescription>
              </CardHeader>
              <CardContent>
                <HistoryChart points={data.history.map((p) => ({ date: p.date, overall: Number(p.overall) }))} />
              </CardContent>
            </Card>
          )}

          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
              <CardTitle>Güncelleme geçmişi</CardTitle>
              <CardDescription>Son 50 kayıt.</CardDescription>
              {data.canEdit && (
                <CardAction>
                  <UpdateProgressDialog projectId={projectId} today={today} stages={data.stages.map((s) => ({ id: s.id, name: s.name, percent: decimalToInput(s.percent) }))} />
                </CardAction>
              )}
            </CardHeader>
            {data.updates.length === 0 ? (
              <CardContent className="pb-6 text-sm text-muted-foreground">Henüz kayıt yok. Şantiyede iş ilerledikçe “İlerlemeyi güncelle” ile girin; telefondan da girilebilir.</CardContent>
            ) : (
              <ul className="divide-y border-t text-sm">
                {data.updates.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                    <span className="min-w-0">
                      <span className="font-medium">
                        {formatDateOnly(u.date)} · {u.stage.name}
                      </span>
                      <span className="block text-xs text-muted-foreground">{[u.createdBy.name, u.note].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="ml-auto flex items-center gap-2">
                      <span className="font-medium tabular-nums">{pct(u.percent)}</span>
                      {data.canEdit && <DeleteUpdateButton projectId={projectId} updateId={u.id} />}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
