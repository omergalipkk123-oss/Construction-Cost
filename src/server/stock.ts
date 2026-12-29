import "server-only";
import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
import { projectWhere } from "@/lib/auth/access";
import { hasCapability } from "@/lib/auth/roles";
import { averageCost, balancesByItem, checkAvailable, countDifference, quantityAt, runningQuantities, stockStatus, type StockMove } from "@/lib/stock/stock";
import { ActionError, requireGlobalCapability } from "./access";
import { writeAudit } from "./audit";
import { db } from "./db";
import type { Prisma } from "@/generated/prisma/client";

// Stok: malzeme kartları, depo / şantiye yerleri ve hareketler. Stok hareketleri harcama kaydı
// oluşturmaz (malzemenin parası harcama olarak ayrıca girilir); burada miktar ve değer izlenir.

type Tx = Prisma.TransactionClient;
const dec = (v: { toString(): string } | null | undefined) => new Decimal(v?.toString() ?? 0);
const live = { deletedAt: null } as const;

const toMove = (m: { id: string; itemId: string; locationId: string; date: Date; type: StockMove["type"]; quantity: unknown; unitPrice: unknown; createdAt: Date }): StockMove => ({
  id: m.id,
  itemId: m.itemId,
  locationId: m.locationId,
  date: m.date,
  type: m.type,
  quantity: dec(m.quantity as Decimal),
  unitPrice: m.unitPrice == null ? null : dec(m.unitPrice as Decimal),
  createdAt: m.createdAt,
});

/** Hiç yer yoksa "Ana depo" açılır. */
async function ensureLocations() {
  if ((await db.stockLocation.count()) === 0) await db.stockLocation.create({ data: { name: "Ana depo", sortOrder: 0 } }).catch(() => undefined);
}

async function projectsFor(scope: Parameters<typeof projectWhere>[0]) {
  return db.project.findMany({ where: { ...projectWhere(scope), status: { not: "ARCHIVED" } }, orderBy: { name: "asc" }, select: { id: true, name: true } });
}

export async function listStock() {
  const { user, scope } = await requireGlobalCapability("stock.view");
  await ensureLocations();
  const [items, locations, moves, recent, projects] = await Promise.all([
    db.stockItem.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] }),
    db.stockLocation.findMany({ orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { name: "asc" }], include: { project: { select: { id: true, name: true } } } }),
    db.stockMovement.findMany({ where: live, select: { id: true, itemId: true, locationId: true, date: true, type: true, quantity: true, unitPrice: true, createdAt: true } }),
    db.stockMovement.findMany({
      where: live,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 30,
      include: { item: { select: { id: true, name: true, unit: true } }, location: { select: { name: true } }, project: { select: { name: true } }, createdBy: { select: { name: true } } },
    }),
    projectsFor(scope),
  ]);
  const all = moves.map(toMove);
  const balances = balancesByItem(all);
  const rows = items.map((item) => {
    const own = all.filter((m) => m.itemId === item.id);
    const byLocation = balances.get(item.id) ?? new Map<string, Decimal>();
    const total = [...byLocation.values()].reduce((s, q) => s.plus(q), new Decimal(0));
    const avg = averageCost(own);
    const min = item.minQuantity == null ? null : dec(item.minQuantity);
    return {
      ...item,
      minQuantity: min,
      total,
      byLocation: Object.fromEntries([...byLocation.entries()].map(([k, v]) => [k, v.toString()])),
      averageCost: avg,
      value: avg ? total.times(avg).toDecimalPlaces(2) : null,
      status: stockStatus(total, min),
      lastDate: own.reduce<Date | null>((a, m) => (!a || m.date > a ? m.date : a), null),
    };
  });
  return {
    canManage: hasCapability(user.role, "stock.manage"),
    items: rows,
    locations,
    projects,
    recent,
    totalValue: rows.filter((r) => r.active).reduce((s, r) => s.plus(r.value ?? 0), new Decimal(0)),
    lowCount: rows.filter((r) => r.active && r.status !== "OK").length,
  };
}

export async function getStockItem(itemId: string) {
  const { user, scope } = await requireGlobalCapability("stock.view");
  await ensureLocations();
  const item = await db.stockItem.findUnique({ where: { id: itemId } });
  if (!item) return null;
  const [moves, locations, projects] = await Promise.all([
    db.stockMovement.findMany({
      where: { itemId, ...live },
      include: { location: { select: { id: true, name: true } }, project: { select: { id: true, name: true } }, createdBy: { select: { name: true } } },
    }),
    db.stockLocation.findMany({ orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { name: "asc" }], include: { project: { select: { id: true, name: true } } } }),
    projectsFor(scope),
  ]);
  const full = moves.map((m) => ({ ...toMove(m), location: m.location, project: m.project, createdBy: m.createdBy, counterparty: m.counterparty, description: m.description, transferGroupId: m.transferGroupId }));
  const balances = balancesByItem(full).get(itemId) ?? new Map<string, Decimal>();
  const total = [...balances.values()].reduce((s, q) => s.plus(q), new Decimal(0));
  const avg = averageCost(full);
  const min = item.minQuantity == null ? null : dec(item.minQuantity);
  // Kullanıldığı projeler (çıkışlar)
  const usage = new Map<string, { name: string; qty: Decimal }>();
  for (const m of full.filter((x) => x.type === "OUT" && x.project)) {
    const u = usage.get(m.project!.id) ?? { name: m.project!.name, qty: new Decimal(0) };
    u.qty = u.qty.minus(m.quantity);
    usage.set(m.project!.id, u);
  }
  return {
    canManage: hasCapability(user.role, "stock.manage"),
    item: { ...item, minQuantity: min },
    total,
    averageCost: avg,
    value: avg ? total.times(avg).toDecimalPlaces(2) : null,
    status: stockStatus(total, min),
    byLocation: locations.filter((l) => balances.has(l.id)).map((l) => ({ id: l.id, name: l.name, quantity: balances.get(l.id)! })),
    movements: runningQuantities(full).reverse(),
    usage: [...usage.values()].sort((a, b) => b.qty.comparedTo(a.qty)),
    locations,
    projects,
  };
}

export type StockItemData = { code: string | null; name: string; category: string | null; unit: string; minQuantity: Decimal | null; notes: string | null; active: boolean };

export async function saveStockItem(itemId: string | null, data: StockItemData) {
  const { user } = await requireGlobalCapability("stock.manage");
  return db.$transaction(async (tx) => {
    if (data.code) {
      const dup = await tx.stockItem.findFirst({ where: { code: data.code, ...(itemId ? { id: { not: itemId } } : {}) }, select: { id: true } });
      if (dup) throw new ActionError("Bu kodla başka bir malzeme var.");
    }
    const id = itemId ? (await tx.stockItem.update({ where: { id: itemId }, data })).id : (await tx.stockItem.create({ data })).id;
    await writeAudit(tx, { userId: user.id, action: itemId ? "update" : "create", entity: "StockItem", entityId: id, changes: { name: data.name, unit: data.unit } });
    return id;
  });
}

export async function deleteStockItem(itemId: string) {
  const { user } = await requireGlobalCapability("stock.manage");
  await db.$transaction(async (tx) => {
    // Silinmiş (iptal) hareketler engel değildir; kalıntıları malzemeyle birlikte kaldırılır.
    if (await tx.stockMovement.count({ where: { itemId, deletedAt: null } })) throw new ActionError("Malzemenin hareketi var; önce hareketleri silin veya “Kullanımda değil” yapın.");
    await tx.stockMovement.deleteMany({ where: { itemId } });
    const it = await tx.stockItem.delete({ where: { id: itemId } });
    await writeAudit(tx, { userId: user.id, action: "delete", entity: "StockItem", entityId: itemId, changes: { name: it.name } });
  });
}

export async function saveStockLocation(locationId: string | null, data: { name: string; projectId: string | null; active: boolean; sortOrder: number | null }) {
  const { user, scope } = await requireGlobalCapability("stock.manage");
  if (data.projectId && !(await db.project.findFirst({ where: { id: data.projectId, ...projectWhere(scope) }, select: { id: true } }))) throw new ActionError("Proje bulunamadı.");
  return db.$transaction(async (tx) => {
    const dup = await tx.stockLocation.findFirst({ where: { name: data.name, ...(locationId ? { id: { not: locationId } } : {}) }, select: { id: true } });
    if (dup) throw new ActionError("Bu adla bir yer zaten var.");
    const { sortOrder, ...rest } = data;
    const id = locationId
      ? (await tx.stockLocation.update({ where: { id: locationId }, data: { ...rest, ...(sortOrder != null ? { sortOrder } : {}) } })).id
      : (await tx.stockLocation.create({ data: { ...rest, sortOrder: sortOrder ?? 10 } })).id;
    await writeAudit(tx, { userId: user.id, action: locationId ? "update" : "create", entity: "StockLocation", entityId: id, changes: { name: data.name } });
    return id;
  });
}

async function available(tx: Tx, itemId: string, locationId: string, asOf?: Date) {
  const moves = await tx.stockMovement.findMany({ where: { itemId, locationId, ...live }, select: { id: true, itemId: true, locationId: true, date: true, type: true, quantity: true, unitPrice: true, createdAt: true } });
  return quantityAt(moves.map(toMove), itemId, locationId, asOf);
}

async function loadPair(tx: Tx, itemId: string, locationId: string) {
  const [item, location] = await Promise.all([tx.stockItem.findUnique({ where: { id: itemId } }), tx.stockLocation.findUnique({ where: { id: locationId } })]);
  if (!item) throw new ActionError("Malzeme bulunamadı.");
  if (!location) throw new ActionError("Depo / şantiye bulunamadı.");
  return { item, location };
}

export type StockMovementData = {
  type: "IN" | "OUT";
  itemId: string;
  locationId: string;
  date: Date;
  quantity: Decimal;
  unitPrice: Decimal | null;
  counterparty: string | null;
  projectId: string | null;
  description: string | null;
};

/** Giriş veya çıkış. Çıkışta o yerdeki stok yeterli olmalı (o tarih itibarıyla ve bugün). */
export async function addStockMovement(data: StockMovementData) {
  const { user, scope } = await requireGlobalCapability("stock.manage");
  if (data.date > new Date()) throw new ActionError("İleri tarihli hareket girilemez.");
  if (data.projectId && !(await db.project.findFirst({ where: { id: data.projectId, ...projectWhere(scope) }, select: { id: true } }))) throw new ActionError("Proje bulunamadı.");
  await db.$transaction(async (tx) => {
    const { item, location } = await loadPair(tx, data.itemId, data.locationId);
    if (data.type === "OUT") {
      for (const asOf of [data.date, undefined]) {
        const msg = checkAvailable(await available(tx, item.id, location.id, asOf), data.quantity, item.unit, location.name);
        if (msg) throw new ActionError(msg);
      }
    }
    const m = await tx.stockMovement.create({
      data: {
        itemId: item.id,
        locationId: location.id,
        date: data.date,
        type: data.type,
        quantity: data.type === "IN" ? data.quantity : data.quantity.neg(),
        unitPrice: data.type === "IN" ? data.unitPrice : null,
        counterparty: data.counterparty,
        // Çıkışta proje seçilmediyse şantiyenin projesi
        projectId: data.type === "OUT" ? (data.projectId ?? location.projectId) : data.projectId,
        description: data.description,
        createdById: user.id,
      },
    });
    await writeAudit(tx, { userId: user.id, projectId: m.projectId, action: "create", entity: "StockMovement", entityId: m.id, changes: { item: item.name, location: location.name, quantity: m.quantity.toString() } });
  });
}

export async function addStockTransfer(data: { itemId: string; fromId: string; toId: string; date: Date; quantity: Decimal; description: string | null }) {
  const { user } = await requireGlobalCapability("stock.manage");
  if (data.fromId === data.toId) throw new ActionError("Çıkan ve giren yer farklı olmalı.");
  if (data.date > new Date()) throw new ActionError("İleri tarihli hareket girilemez.");
  await db.$transaction(async (tx) => {
    const { item, location: from } = await loadPair(tx, data.itemId, data.fromId);
    const to = await tx.stockLocation.findUnique({ where: { id: data.toId } });
    if (!to) throw new ActionError("Depo / şantiye bulunamadı.");
    for (const asOf of [data.date, undefined]) {
      const msg = checkAvailable(await available(tx, item.id, from.id, asOf), data.quantity, item.unit, from.name);
      if (msg) throw new ActionError(msg);
    }
    const transferGroupId = randomUUID();
    const description = data.description ?? `Transfer: ${from.name} → ${to.name}`;
    await tx.stockMovement.createMany({
      data: [
        { itemId: item.id, locationId: from.id, date: data.date, type: "TRANSFER", quantity: data.quantity.neg(), description, counterparty: to.name, transferGroupId, createdById: user.id },
        { itemId: item.id, locationId: to.id, date: data.date, type: "TRANSFER", quantity: data.quantity, description, counterparty: from.name, transferGroupId, projectId: to.projectId, createdById: user.id },
      ],
    });
    await writeAudit(tx, { userId: user.id, action: "transfer", entity: "StockMovement", entityId: transferGroupId, changes: { item: item.name, from: from.name, to: to.name, quantity: data.quantity.toString() } });
  });
}

/** Sayım: sayılan miktarı girer, kayıttaki miktarla fark tek hareket olarak yazılır. */
export async function addStockCount(data: { itemId: string; locationId: string; date: Date; counted: Decimal; description: string | null }) {
  const { user } = await requireGlobalCapability("stock.manage");
  if (data.counted.isNegative()) throw new ActionError("Sayılan miktar negatif olamaz.");
  return db.$transaction(async (tx) => {
    const { item, location } = await loadPair(tx, data.itemId, data.locationId);
    const recorded = await available(tx, item.id, location.id, data.date);
    const diff = countDifference(data.counted, recorded);
    if (diff.isZero()) throw new ActionError(`Kayıttaki miktar zaten ${recorded.toString()} ${item.unit}; fark yok.`);
    const m = await tx.stockMovement.create({
      data: { itemId: item.id, locationId: location.id, date: data.date, type: "COUNT", quantity: diff, description: data.description ?? `Sayım: ${data.counted.toString()} ${item.unit} sayıldı (kayıtta ${recorded.toString()})`, createdById: user.id },
    });
    await writeAudit(tx, { userId: user.id, action: "count", entity: "StockMovement", entityId: m.id, changes: { item: item.name, location: location.name, recorded: recorded.toString(), counted: data.counted.toString() } });
    return diff;
  });
}

/** Hareketi siler (transferse iki tarafı birlikte); kalan stok eksiye düşecekse silinmez. */
export async function deleteStockMovement(movementId: string) {
  const { user } = await requireGlobalCapability("stock.manage");
  await db.$transaction(async (tx) => {
    const m = await tx.stockMovement.findUnique({ where: { id: movementId }, include: { item: { select: { name: true, unit: true } }, location: { select: { name: true } } } });
    if (!m || m.deletedAt) throw new ActionError("Hareket bulunamadı.");
    const group = m.transferGroupId ? await tx.stockMovement.findMany({ where: { transferGroupId: m.transferGroupId, ...live }, include: { location: { select: { name: true } } } }) : [m];
    for (const g of group) {
      const after = (await available(tx, g.itemId, g.locationId)).minus(dec(g.quantity));
      if (after.isNegative()) throw new ActionError(`Bu hareket silinirse ${g.location.name} yerinde stok eksiye düşer (${after.toString()} ${m.item.unit}). Önce sonraki çıkışları düzeltin.`);
    }
    await tx.stockMovement.updateMany({ where: { id: { in: group.map((g) => g.id) } }, data: { deletedAt: new Date() } });
    await writeAudit(tx, { userId: user.id, projectId: m.projectId, action: "delete", entity: "StockMovement", entityId: m.id, changes: { item: m.item.name, quantity: m.quantity.toString(), transfer: Boolean(m.transferGroupId) } });
  });
}
