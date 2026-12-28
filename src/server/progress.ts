import "server-only";
import Decimal from "decimal.js";
import { hasCapability } from "@/lib/auth/roles";
import { DEFAULT_STAGES, overallProgress, plannedOverall, progressHistory, stageState, weightWarning } from "@/lib/progress/progress";
import { ActionError, getAccess, requireProjectAccess, requireProjectCapability } from "./access";
import { writeAudit } from "./audit";
import { db } from "./db";

// Şantiye ilerlemesi: iş aşamaları, ağırlıkları ve tamamlanma yüzdeleri; her güncelleme geçmişe yazılır.

const dec = (v: { toString(): string } | null | undefined) => new Decimal(v?.toString() ?? 0);
const todayUtc = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
};

export async function getProgress(projectId: string) {
  const { role } = await requireProjectAccess(projectId);
  const today = todayUtc();
  const [stages, updates] = await Promise.all([
    db.progressStage.findMany({ where: { projectId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.progressUpdate.findMany({
      where: { projectId },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: { stage: { select: { name: true } }, createdBy: { select: { name: true } } },
    }),
  ]);
  const rows = stages.map((s) => {
    const x = { weight: dec(s.weight), percent: dec(s.percent), plannedStart: s.plannedStart, plannedEnd: s.plannedEnd };
    const last = updates.find((u) => u.stageId === s.id) ?? null;
    return { ...s, weight: x.weight, percent: x.percent, state: stageState(x, today), lastUpdate: last ? { date: last.date, by: last.createdBy.name } : null };
  });
  return {
    canEdit: hasCapability(role, "siteProgress.edit"),
    stages: rows,
    overall: overallProgress(rows),
    planned: plannedOverall(rows, today),
    warning: weightWarning(rows),
    history: progressHistory(
      rows.map((s) => ({ id: s.id, weight: s.weight })),
      updates.map((u) => ({ stageId: u.stageId, date: u.date, percent: dec(u.percent), createdAt: u.createdAt })),
    ),
    updates: updates.slice(0, 50),
    lastDate: updates[0]?.date ?? null,
  };
}

/** Proje paneli ve portföy kartları için genel ilerleme (aşaması olmayan proje listede yok). */
export async function progressSummaries(projectIds: string[]) {
  await getAccess();
  const stages = await db.progressStage.findMany({ where: { projectId: { in: projectIds } }, select: { projectId: true, weight: true, percent: true, updatedAt: true } });
  const result = new Map<string, { overall: Decimal; stages: number }>();
  for (const id of projectIds) {
    const own = stages.filter((s) => s.projectId === id);
    if (own.length) result.set(id, { overall: overallProgress(own.map((s) => ({ weight: dec(s.weight), percent: dec(s.percent) }))), stages: own.length });
  }
  return result;
}

/** Önerilen aşamaları ekler (projede hiç aşama yoksa). */
export async function addDefaultStages(projectId: string) {
  const { user } = await requireProjectCapability(projectId, "siteProgress.edit");
  await db.$transaction(async (tx) => {
    if (await tx.progressStage.count({ where: { projectId } })) throw new ActionError("Projede zaten aşamalar var.");
    await tx.progressStage.createMany({ data: DEFAULT_STAGES.map((s, i) => ({ projectId, name: s.name, weight: s.weight, sortOrder: (i + 1) * 10 })) });
    await writeAudit(tx, { userId: user.id, projectId, action: "create", entity: "ProgressStage", entityId: projectId, changes: { defaults: DEFAULT_STAGES.length } });
  });
}

export type StageData = { name: string; weight: Decimal; plannedStart: Date | null; plannedEnd: Date | null; note: string | null; sortOrder: number | null };

export async function saveStage(projectId: string, stageId: string | null, data: StageData) {
  const { user } = await requireProjectCapability(projectId, "siteProgress.edit");
  if (data.plannedStart && data.plannedEnd && data.plannedEnd < data.plannedStart) throw new ActionError("Planlanan bitiş başlangıçtan önce olamaz.");
  await db.$transaction(async (tx) => {
    const { sortOrder, ...rest } = data;
    if (stageId) {
      await tx.progressStage.update({ where: { id: stageId, projectId }, data: { ...rest, ...(sortOrder != null ? { sortOrder } : {}) } });
    } else {
      const last = await tx.progressStage.findFirst({ where: { projectId }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
      stageId = (await tx.progressStage.create({ data: { projectId, ...rest, sortOrder: sortOrder ?? (last?.sortOrder ?? 0) + 10 } })).id;
    }
    await writeAudit(tx, { userId: user.id, projectId, action: "update", entity: "ProgressStage", entityId: stageId, changes: { name: data.name, weight: data.weight.toString() } });
  });
}

export async function deleteStage(projectId: string, stageId: string) {
  const { user } = await requireProjectCapability(projectId, "siteProgress.edit");
  await db.$transaction(async (tx) => {
    const s = await tx.progressStage.delete({ where: { id: stageId, projectId } });
    await writeAudit(tx, { userId: user.id, projectId, action: "delete", entity: "ProgressStage", entityId: stageId, changes: { name: s.name } });
  });
}

/** Bir tarihte aşamaların ulaştığı yüzdeleri kaydeder (yalnız değişenler geçmişe yazılır). */
export async function updateProgress(projectId: string, date: Date, items: { stageId: string; percent: Decimal }[], note: string | null) {
  const { user } = await requireProjectCapability(projectId, "siteProgress.edit");
  if (date > new Date()) throw new ActionError("İleri tarihli ilerleme girilemez.");
  return db.$transaction(async (tx) => {
    const stages = await tx.progressStage.findMany({ where: { projectId, id: { in: items.map((i) => i.stageId) } } });
    let changed = 0;
    for (const item of items) {
      const stage = stages.find((s) => s.id === item.stageId);
      if (!stage) throw new ActionError("Aşama bu projede yok.");
      if (item.percent.lt(0) || item.percent.gt(100)) throw new ActionError("Yüzde 0 ile 100 arasında olmalı.");
      if (dec(stage.percent).eq(item.percent)) continue;
      await tx.progressStage.update({ where: { id: stage.id }, data: { percent: item.percent } });
      await tx.progressUpdate.create({ data: { projectId, stageId: stage.id, date, percent: item.percent, note, createdById: user.id } });
      changed++;
    }
    if (changed) await writeAudit(tx, { userId: user.id, projectId, action: "progress", entity: "ProgressStage", entityId: projectId, changes: { date: date.toISOString().slice(0, 10), changed } });
    return changed;
  });
}

/** Geçmişten bir kaydı siler; aşamanın yüzdesi kalan son kayda (yoksa 0'a) döner. */
export async function deleteProgressUpdate(projectId: string, updateId: string) {
  const { user } = await requireProjectCapability(projectId, "siteProgress.edit");
  await db.$transaction(async (tx) => {
    const u = await tx.progressUpdate.delete({ where: { id: updateId, projectId } });
    const last = await tx.progressUpdate.findFirst({ where: { stageId: u.stageId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] });
    await tx.progressStage.update({ where: { id: u.stageId }, data: { percent: last?.percent ?? 0 } });
    await writeAudit(tx, { userId: user.id, projectId, action: "delete", entity: "ProgressUpdate", entityId: updateId, changes: { percent: u.percent.toString() } });
  });
}
