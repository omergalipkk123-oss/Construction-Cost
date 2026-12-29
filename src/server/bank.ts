import "server-only";
import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
import type { BankTransactionType, Currency } from "@/generated/prisma/enums";
import { hasCapability } from "@/lib/auth/roles";
import { projectWhere } from "@/lib/auth/access";
import { accountBalance, monthlySummary, reconcileDifference, runningBalances, signedAmount, transferAmounts } from "@/lib/bank/bank";
import { toTry } from "@/lib/budget/pricing";
import { ActionError, requireGlobalCapability } from "./access";
import { writeAudit } from "./audit";
import { db } from "./db";
import { latestRates } from "./library";

// Şirket banka hesapları: her hesabın açılış bakiyesi + hareketleri = güncel bakiye.

const dec = (v: { toString(): string } | null | undefined) => new Decimal(v?.toString() ?? 0);
const live = { deletedAt: null } as const;

function monthStart(d = new Date()) {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), 1));
}

export async function listBankAccounts() {
  const { user } = await requireGlobalCapability("bank.view");
  const [accounts, rates] = await Promise.all([
    db.bankAccount.findMany({
      orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
      include: { transactions: { where: live, select: { id: true, date: true, amount: true } } },
    }),
    latestRates(),
  ]);
  const since = monthStart();
  const rows = accounts.map(({ transactions, ...a }) => {
    const txs = transactions.map((t) => ({ ...t, amount: dec(t.amount) }));
    const balance = accountBalance(dec(a.openingBalance), txs);
    const month = txs.filter((t) => t.date >= since);
    const lastDate = txs.reduce<Date | null>((m, t) => (!m || t.date > m ? t.date : m), null);
    return {
      ...a,
      openingBalance: dec(a.openingBalance),
      balance,
      balanceTry: toTry(balance, a.currency, rates),
      monthIn: month.filter((t) => t.amount.isPositive()).reduce((s, t) => s.plus(t.amount), new Decimal(0)),
      monthOut: month.filter((t) => t.amount.isNegative()).reduce((s, t) => s.minus(t.amount), new Decimal(0)),
      count: txs.length,
      lastDate,
    };
  });
  const active = rows.filter((r) => r.active);
  const byCurrency = new Map<Currency, Decimal>();
  for (const r of active) byCurrency.set(r.currency, (byCurrency.get(r.currency) ?? new Decimal(0)).plus(r.balance));
  return {
    canManage: hasCapability(user.role, "bank.manage"),
    accounts: rows,
    totalTry: active.reduce((s, r) => s.plus(r.balanceTry ?? 0), new Decimal(0)),
    missingRate: active.some((r) => r.balanceTry === null),
    byCurrency: [...byCurrency.entries()].map(([currency, total]) => ({ currency, total })),
    rates: Object.fromEntries([...rates.entries()].map(([k, v]) => [k, v.toString()])),
  };
}

export async function getBankAccount(accountId: string) {
  const { user, scope } = await requireGlobalCapability("bank.view");
  const account = await db.bankAccount.findUnique({
    where: { id: accountId },
    include: {
      transactions: {
        where: live,
        include: { project: { select: { id: true, name: true } }, createdBy: { select: { name: true } } },
      },
    },
  });
  if (!account) return null;
  const opening = dec(account.openingBalance);
  const txs = account.transactions.map((t) => ({ ...t, amount: dec(t.amount) }));
  // Virmanın karşı hesabı
  const groups = txs.map((t) => t.transferGroupId).filter((g): g is string => Boolean(g));
  const partners = groups.length
    ? await db.bankTransaction.findMany({ where: { transferGroupId: { in: groups }, accountId: { not: accountId }, ...live }, select: { transferGroupId: true, account: { select: { id: true, name: true } } } })
    : [];
  const partnerOf = new Map(partners.map((p) => [p.transferGroupId!, p.account]));
  const withBalance = runningBalances(opening, txs).map((t) => ({ ...t, partner: t.transferGroupId ? (partnerOf.get(t.transferGroupId) ?? null) : null }));
  const [others, projects] = await Promise.all([
    db.bankAccount.findMany({ where: { active: true, id: { not: accountId } }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, currency: true } }),
    db.project.findMany({ where: { ...projectWhere(scope), status: { not: "ARCHIVED" } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return {
    canManage: hasCapability(user.role, "bank.manage"),
    account: { ...account, openingBalance: opening, transactions: undefined },
    balance: accountBalance(opening, txs),
    transactions: withBalance.reverse(),
    months: monthlySummary(opening, txs).reverse(),
    others,
    projects,
  };
}

export type BankAccountData = {
  name: string;
  bank: string | null;
  branch: string | null;
  iban: string | null;
  currency: Currency;
  openingBalance: Decimal;
  openingDate: Date;
  notes: string | null;
  sortOrder: number | null;
  active: boolean;
};

export async function saveBankAccount(accountId: string | null, data: BankAccountData) {
  const { user } = await requireGlobalCapability("bank.manage");
  return db.$transaction(async (tx) => {
    const { sortOrder, ...rest } = data;
    let id = accountId;
    if (id) {
      const current = await tx.bankAccount.findUnique({ where: { id }, include: { _count: { select: { transactions: { where: live } } } } });
      if (!current) throw new ActionError("Hesap bulunamadı.");
      if (current.currency !== data.currency && current._count.transactions > 0) throw new ActionError("Hareketi olan hesabın para birimi değiştirilemez.");
      await tx.bankAccount.update({ where: { id }, data: { ...rest, ...(sortOrder != null ? { sortOrder } : {}) } });
    } else {
      id = (await tx.bankAccount.create({ data: { ...rest, sortOrder: sortOrder ?? 0, createdById: user.id } })).id;
    }
    await writeAudit(tx, { userId: user.id, action: accountId ? "update" : "create", entity: "BankAccount", entityId: id, changes: { name: data.name, currency: data.currency, openingBalance: data.openingBalance.toString() } });
    return id;
  });
}

/** Hareketi olmayan hesap silinir; hareketi olan hesap silinemez (pasife alınır). */
export async function deleteBankAccount(accountId: string) {
  const { user } = await requireGlobalCapability("bank.manage");
  await db.$transaction(async (tx) => {
    // Silinmiş (iptal) hareketler engel değildir; kalıntıları hesapla birlikte kaldırılır.
    const count = await tx.bankTransaction.count({ where: { accountId, deletedAt: null } });
    if (count > 0) throw new ActionError("Hesapta hareket var; önce hareketleri silin veya “Pasif” yapın.");
    await tx.bankTransaction.deleteMany({ where: { accountId } });
    const a = await tx.bankAccount.delete({ where: { id: accountId } });
    await writeAudit(tx, { userId: user.id, action: "delete", entity: "BankAccount", entityId: accountId, changes: { name: a.name } });
  });
}

async function checkProject(projectId: string | null) {
  if (!projectId) return null;
  const { scope } = await requireGlobalCapability("bank.view");
  const p = await db.project.findFirst({ where: { id: projectId, ...projectWhere(scope) }, select: { id: true } });
  if (!p) throw new ActionError("Proje bulunamadı.");
  return p.id;
}

export type BankMovementData = {
  date: Date;
  direction: "IN" | "OUT";
  amount: Decimal;
  description: string | null;
  counterparty: string | null;
  projectId: string | null;
};

export async function addBankTransaction(accountId: string, data: BankMovementData) {
  const { user } = await requireGlobalCapability("bank.manage");
  if (data.amount.lte(0)) throw new ActionError("Tutar sıfırdan büyük olmalı.");
  const projectId = await checkProject(data.projectId);
  await db.$transaction(async (tx) => {
    const account = await tx.bankAccount.findUnique({ where: { id: accountId } });
    if (!account) throw new ActionError("Hesap bulunamadı.");
    if (data.date < account.openingDate) throw new ActionError("Hareket tarihi hesabın açılış tarihinden önce olamaz.");
    const t = await tx.bankTransaction.create({
      data: { accountId, date: data.date, type: data.direction as BankTransactionType, amount: signedAmount(data.direction, data.amount), description: data.description, counterparty: data.counterparty, projectId, createdById: user.id },
    });
    await writeAudit(tx, { userId: user.id, projectId, action: "create", entity: "BankTransaction", entityId: t.id, changes: { account: account.name, amount: t.amount.toString() } });
  });
}

export async function addBankTransfer(data: { fromId: string; toId: string; date: Date; amountOut: Decimal; amountIn: Decimal | null; description: string | null }) {
  const { user } = await requireGlobalCapability("bank.manage");
  if (data.fromId === data.toId) throw new ActionError("Virman için iki farklı hesap seçin.");
  await db.$transaction(async (tx) => {
    const [from, to] = await Promise.all([tx.bankAccount.findUnique({ where: { id: data.fromId } }), tx.bankAccount.findUnique({ where: { id: data.toId } })]);
    if (!from || !to) throw new ActionError("Hesap bulunamadı.");
    if (data.date < from.openingDate || data.date < to.openingDate) throw new ActionError("Virman tarihi hesapların açılış tarihinden önce olamaz.");
    const amounts = transferAmounts(from, to, data.amountOut, data.amountIn);
    if (amounts.error) throw new ActionError(amounts.error);
    const transferGroupId = randomUUID();
    const description = data.description ?? `Virman: ${from.name} → ${to.name}`;
    await tx.bankTransaction.createMany({
      data: [
        { accountId: from.id, date: data.date, type: "TRANSFER", amount: amounts.out, description, counterparty: to.name, transferGroupId, createdById: user.id },
        { accountId: to.id, date: data.date, type: "TRANSFER", amount: amounts.in, description, counterparty: from.name, transferGroupId, createdById: user.id },
      ],
    });
    await writeAudit(tx, { userId: user.id, action: "transfer", entity: "BankTransaction", entityId: transferGroupId, changes: { from: from.name, to: to.name, out: amounts.out.toString(), in: amounts.in.toString() } });
  });
}

/** Bankadaki gerçek bakiyeyi girer; aradaki fark (o güne kadarki bakiyeye göre) düzeltme hareketi olur. */
export async function reconcileBankAccount(accountId: string, data: { date: Date; actual: Decimal; note: string | null }) {
  const { user } = await requireGlobalCapability("bank.manage");
  return db.$transaction(async (tx) => {
    const account = await tx.bankAccount.findUnique({ where: { id: accountId }, include: { transactions: { where: live, select: { id: true, date: true, amount: true } } } });
    if (!account) throw new ActionError("Hesap bulunamadı.");
    if (data.date < account.openingDate) throw new ActionError("Tarih hesabın açılış tarihinden önce olamaz.");
    const computed = accountBalance(
      dec(account.openingBalance),
      account.transactions.map((t) => ({ ...t, amount: dec(t.amount) })),
      data.date,
    );
    const diff = reconcileDifference(data.actual, computed);
    if (diff.isZero()) throw new ActionError("Programdaki bakiye bankadakiyle zaten aynı; düzeltme gerekmiyor.");
    const t = await tx.bankTransaction.create({
      data: { accountId, date: data.date, type: "ADJUSTMENT", amount: diff, description: data.note ?? "Bakiye eşitleme (bankadaki bakiyeye göre düzeltme)", createdById: user.id },
    });
    await writeAudit(tx, { userId: user.id, action: "reconcile", entity: "BankTransaction", entityId: t.id, changes: { account: account.name, actual: data.actual.toString(), computed: computed.toString(), diff: diff.toString() } });
    return diff;
  });
}

/** Hareketi siler (virmansa iki tarafı birlikte). */
export async function deleteBankTransaction(transactionId: string) {
  const { user } = await requireGlobalCapability("bank.manage");
  await db.$transaction(async (tx) => {
    const t = await tx.bankTransaction.findUnique({ where: { id: transactionId } });
    if (!t || t.deletedAt) throw new ActionError("Hareket bulunamadı.");
    const where = t.transferGroupId ? { transferGroupId: t.transferGroupId } : { id: t.id };
    await tx.bankTransaction.updateMany({ where: { ...where, ...live }, data: { deletedAt: new Date() } });
    await writeAudit(tx, { userId: user.id, projectId: t.projectId, action: "delete", entity: "BankTransaction", entityId: t.id, changes: { amount: t.amount.toString(), transfer: Boolean(t.transferGroupId) } });
  });
}
