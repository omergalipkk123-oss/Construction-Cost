import "server-only";
import Decimal from "decimal.js";
import type {
  ChequeDirection,
  ChequeKind,
  ChequeState,
  Currency,
} from "@/generated/prisma/enums";
import { projectIdsWithCapability, projectWhere } from "@/lib/auth/access";
import { hasCapability } from "@/lib/auth/roles";
import {
  chequeSummary,
  dueCalendar,
  isOpen,
  nextStatuses,
  STATUS_LABELS,
} from "@/lib/cheques/cheques";
import { ActionError, requireGlobalCapability } from "./access";
import { writeAudit } from "./audit";
import { db, type Tx } from "./db";
import { latestRates } from "./library";

// Çek / senet portföyü (şirket geneli): alınan ve verilen çek / senetler, vadeleri ve durumları.
// Satış tahsilatında alınan müşteri çekleri de (Tahsilatlar ekranında yönetilir) burada listelenir.

const dec = (v: { toString(): string } | null | undefined) =>
  new Decimal(v?.toString() ?? 0);
const live = { deletedAt: null } as const;
const KIND_LABEL = { CHEQUE: "Çek", NOTE: "Senet" } as const;

function todayUtc() {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
}

export async function listCheques() {
  const { user, scope } = await requireGlobalCapability("cheque.view");
  const today = todayUtc();
  const [cheques, rates, projects, accounts, saleCheques] = await Promise.all([
    db.cheque.findMany({
      where: live,
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      include: {
        project: { select: { id: true, name: true } },
        bankTransaction: { select: { account: { select: { name: true } } } },
      },
    }),
    latestRates(),
    db.project.findMany({
      where: { ...projectWhere(scope), status: { not: "ARCHIVED" } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.bankAccount.findMany({
      where: { active: true },
      select: { id: true, name: true, currency: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    db.collection.findMany({
      where: {
        method: { in: ["CHEQUE", "PROMISSORY_NOTE"] },
        chequeStatus: { in: ["PENDING", "BOUNCED"] },
        contract: {
          status: "ACTIVE",
          ...projectIdsWithCapability(scope, "sales.view"),
        },
      },
      include: {
        contract: {
          select: {
            id: true,
            projectId: true,
            currency: true,
            project: { select: { name: true } },
            customer: { select: { name: true } },
            unit: {
              select: { doorNo: true, block: { select: { name: true } } },
            },
          },
        },
      },
    }),
  ]);
  const toTry = (amount: Decimal, currency: Currency) =>
    currency === "TRY"
      ? amount
      : rates.get(currency)
        ? amount.times(rates.get(currency)!).toDecimalPlaces(2)
        : null;
  const rows = cheques.map((c) => ({
    ...c,
    amountTry: toTry(dec(c.amount), c.currency),
    nextStatuses: nextStatuses(c.direction, c.status),
    open: isOpen(c.direction, c.status),
  }));
  const fromSales = saleCheques.map((x) => ({
    id: x.id,
    kind: x.method === "CHEQUE" ? ("CHEQUE" as const) : ("NOTE" as const),
    number: x.documentNo,
    bank: x.bank,
    counterparty: x.contract.customer.name,
    project: { id: x.contract.projectId, name: x.contract.project.name },
    unit: `${x.contract.unit.block.name} No ${x.contract.unit.doorNo}`,
    contractId: x.contract.id,
    dueDate: x.chequeDueDate ?? x.date,
    amount: dec(x.amount),
    currency: x.contract.currency,
    amountTry: dec(x.amountTry),
    status:
      x.chequeStatus === "BOUNCED"
        ? ("BOUNCED" as const)
        : ("PORTFOLIO" as const),
  }));
  const forSummary = [
    ...rows.map((r) => ({
      direction: r.direction,
      status: r.status,
      dueDate: r.dueDate,
      amountTry: r.amountTry,
    })),
    ...fromSales.map((r) => ({
      direction: "RECEIVED" as const,
      status: r.status,
      dueDate: r.dueDate,
      amountTry: r.amountTry,
    })),
  ];
  return {
    cheques: rows,
    fromSales: fromSales.sort(
      (a, b) => a.dueDate.getTime() - b.dueDate.getTime(),
    ),
    summary: chequeSummary(forSummary, today),
    calendar: dueCalendar(forSummary, today),
    projects,
    accounts,
    today,
    canManage: hasCapability(user.role, "cheque.manage"),
  };
}

export type ChequeInput = {
  direction: ChequeDirection;
  kind: ChequeKind;
  number: string | null;
  bank: string | null;
  branch: string | null;
  drawer: string | null;
  counterparty: string;
  amount: Decimal;
  currency: Currency;
  issueDate: Date | null;
  dueDate: Date;
  projectId: string | null;
  note: string | null;
};

async function checkProject(projectId: string | null) {
  if (!projectId) return;
  const { scope } = await requireGlobalCapability("cheque.manage");
  if (
    !(await db.project.findFirst({
      where: { id: projectId, ...projectWhere(scope) },
      select: { id: true },
    }))
  )
    throw new ActionError("Proje bulunamadı.");
}

export async function saveCheque(chequeId: string | null, input: ChequeInput) {
  const { user } = await requireGlobalCapability("cheque.manage");
  await checkProject(input.projectId);
  return db.$transaction(async (tx) => {
    if (chequeId) {
      const old = await tx.cheque.findFirst({
        where: { id: chequeId, ...live },
      });
      if (!old) throw new ActionError("Çek / senet bulunamadı.");
      if (
        old.bankTransactionId &&
        (!dec(old.amount).eq(input.amount) || old.currency !== input.currency)
      ) {
        throw new ActionError(
          "Banka hesabına işlenmiş kaydın tutarı değiştirilemez; önce durumunu geri alın.",
        );
      }
      if (old.direction !== input.direction)
        throw new ActionError(
          "Alınan / verilen değiştirilemez; kaydı silip yeniden girin.",
        );
    }
    const saved = chequeId
      ? await tx.cheque.update({ where: { id: chequeId }, data: input })
      : await tx.cheque.create({ data: { ...input, createdById: user.id } });
    await writeAudit(tx, {
      userId: user.id,
      projectId: input.projectId ?? undefined,
      action: chequeId ? "update" : "create",
      entity: "Cheque",
      entityId: saved.id,
      changes: {
        direction: input.direction,
        kind: input.kind,
        number: input.number,
        counterparty: input.counterparty,
        amount: input.amount.toString(),
        dueDate: input.dueDate.toISOString().slice(0, 10),
      },
    });
    return saved.id;
  });
}

async function removeBankTransaction(
  tx: Tx,
  chequeId: string,
  bankTransactionId: string | null,
) {
  if (!bankTransactionId) return;
  await tx.cheque.update({
    where: { id: chequeId },
    data: { bankTransactionId: null },
  });
  await tx.bankTransaction.update({
    where: { id: bankTransactionId },
    data: { deletedAt: new Date() },
  });
}

export type StatusInput = {
  status: ChequeState;
  date: Date;
  endorsedTo: string | null;
  bankAccountId: string | null;
};

export async function setChequeState(chequeId: string, input: StatusInput) {
  const { user } = await requireGlobalCapability("cheque.manage");
  if (input.date.getTime() > Date.now())
    throw new ActionError("İleri tarih seçilemez.");
  await db.$transaction(async (tx) => {
    const c = await tx.cheque.findFirst({ where: { id: chequeId, ...live } });
    if (!c) throw new ActionError("Çek / senet bulunamadı.");
    if (!nextStatuses(c.direction, c.status).includes(input.status)) {
      throw new ActionError(
        `“${STATUS_LABELS[c.direction][c.status]}” durumundan “${STATUS_LABELS[c.direction][input.status]}” durumuna geçilemez.`,
      );
    }
    if (input.status === "ENDORSED" && !input.endorsedTo)
      throw new ActionError("Kime ciro edildiğini yazın.");
    // Tahsil / ödeme geri alınıyorsa banka hareketi de silinir.
    if (c.status === "CLEARED")
      await removeBankTransaction(tx, c.id, c.bankTransactionId);
    let bankTransactionId: string | null = null;
    if (input.status === "CLEARED" && input.bankAccountId) {
      const account = await tx.bankAccount.findUnique({
        where: { id: input.bankAccountId },
        select: { name: true, currency: true },
      });
      if (!account) throw new ActionError("Banka hesabı bulunamadı.");
      if (account.currency !== c.currency)
        throw new ActionError(
          `Hesabın para birimi (${account.currency}) çekinkiyle (${c.currency}) aynı olmalı.`,
        );
      const received = c.direction === "RECEIVED";
      const t = await tx.bankTransaction.create({
        data: {
          accountId: input.bankAccountId,
          date: input.date,
          type: received ? "IN" : "OUT",
          amount: received ? dec(c.amount) : dec(c.amount).negated(),
          description: `${KIND_LABEL[c.kind]}${c.number ? ` No ${c.number}` : ""} ${received ? "tahsilatı" : "ödemesi"}`,
          counterparty: c.counterparty,
          projectId: c.projectId,
          createdById: user.id,
        },
      });
      bankTransactionId = t.id;
    }
    await tx.cheque.update({
      where: { id: c.id },
      data: {
        status: input.status,
        statusDate: input.date,
        endorsedTo: input.status === "ENDORSED" ? input.endorsedTo : null,
        ...(bankTransactionId ? { bankTransactionId } : {}),
      },
    });
    await writeAudit(tx, {
      userId: user.id,
      projectId: c.projectId ?? undefined,
      action: "update",
      entity: "Cheque",
      entityId: c.id,
      changes: {
        status: { old: c.status, new: input.status },
        date: input.date.toISOString().slice(0, 10),
        endorsedTo: input.endorsedTo,
        bank: Boolean(bankTransactionId),
      },
    });
  });
}

export async function deleteCheque(chequeId: string) {
  const { user } = await requireGlobalCapability("cheque.manage");
  await db.$transaction(async (tx) => {
    const c = await tx.cheque.findFirst({ where: { id: chequeId, ...live } });
    if (!c) throw new ActionError("Çek / senet bulunamadı.");
    await removeBankTransaction(tx, c.id, c.bankTransactionId);
    await tx.cheque.update({
      where: { id: c.id },
      data: { deletedAt: new Date() },
    });
    await writeAudit(tx, {
      userId: user.id,
      projectId: c.projectId ?? undefined,
      action: "delete",
      entity: "Cheque",
      entityId: c.id,
      changes: { number: c.number, amount: c.amount.toString() },
    });
  });
}
