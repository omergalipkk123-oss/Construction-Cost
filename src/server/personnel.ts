import "server-only";
import Decimal from "decimal.js";
import type {
  EmployeePaymentType,
  PaymentMethod,
  WageType,
} from "@/generated/prisma/enums";
import { projectRole, projectWhere } from "@/lib/auth/access";
import { hasCapability } from "@/lib/auth/roles";
import { compareCodes } from "@/lib/cost-tree/tree";
import {
  balance,
  earnings,
  monthKey,
  monthRange,
  PAYMENT_TYPE_LABELS,
} from "@/lib/personnel/payroll";
import { ActionError, getAccess, requireGlobalCapability } from "./access";
import { writeAudit } from "./audit";
import { db } from "./db";

// Personel ve puantaj (şirket geneli personel; puantaj ve ödemeler projeye yazılabilir).
// Puantaj hakedişi gösterir; maliyet, ödeme "projeye işçilik maliyeti yaz" ile girildiğinde oluşur.

const dec = (v: { toString(): string } | null | undefined) =>
  new Decimal(v?.toString() ?? 0);
const live = { deletedAt: null } as const;

function todayUtc() {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
}

async function projectOptions() {
  const { scope } = await getAccess();
  const projects = await db.project.findMany({
    where: { ...projectWhere(scope), status: { not: "ARCHIVED" } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return projects.filter((p) => projectRole(scope, p.id));
}

async function costItemOptions(projectIds: string[]) {
  const items = projectIds.length
    ? await db.costItem.findMany({
        where: { projectId: { in: projectIds }, active: true },
        select: { id: true, projectId: true, code: true, name: true },
      })
    : [];
  const out: Record<string, { id: string; code: string; name: string }[]> = {};
  for (const i of items.sort((a, b) => compareCodes(a.code, b.code)))
    (out[i.projectId] ??= []).push({ id: i.id, code: i.code, name: i.name });
  return out;
}

const toAtt = (a: {
  date: Date;
  days: { toString(): string };
  overtimeHours: { toString(): string };
}) => ({
  date: a.date,
  days: dec(a.days),
  overtimeHours: dec(a.overtimeHours),
});
const toEmp = (e: {
  wageType: WageType;
  wage: { toString(): string };
  overtimeRate: { toString(): string } | null;
}) => ({
  wageType: e.wageType,
  wage: dec(e.wage),
  overtimeRate: e.overtimeRate ? dec(e.overtimeRate) : null,
});

export async function listPersonnel(month: string, date: string | null) {
  const { user } = await requireGlobalCapability("personnel.view");
  const { start, end, daysInMonth } = monthRange(month);
  const day =
    date && /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? new Date(`${date}T00:00:00Z`)
      : todayUtc();
  const [employees, projects] = await Promise.all([
    db.employee.findMany({
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: {
        project: { select: { id: true, name: true } },
        attendances: {
          select: {
            date: true,
            days: true,
            overtimeHours: true,
            projectId: true,
            note: true,
          },
        },
        payments: { where: live, select: { amount: true, date: true } },
      },
    }),
    projectOptions(),
  ]);
  const rows = employees.map((e) => {
    const emp = toEmp(e);
    const all = earnings(emp, e.attendances.map(toAtt));
    const inMonth = e.attendances.filter(
      (a) => a.date >= start && a.date < end,
    );
    const monthE = earnings(emp, inMonth.map(toAtt));
    const paid = e.payments.reduce(
      (s, p) => s.plus(dec(p.amount)),
      new Decimal(0),
    );
    const paidMonth = e.payments
      .filter((p) => p.date >= start && p.date < end)
      .reduce((s, p) => s.plus(dec(p.amount)), new Decimal(0));
    const grid: Record<number, string> = {};
    for (const a of inMonth) grid[a.date.getUTCDate()] = a.days.toString();
    const todayRec = e.attendances.find(
      (a) => a.date.getTime() === day.getTime(),
    );
    return {
      id: e.id,
      name: e.name,
      phone: e.phone,
      identityNo: e.identityNo,
      trade: e.trade,
      wageType: e.wageType,
      wage: dec(e.wage),
      overtimeRate: e.overtimeRate ? dec(e.overtimeRate) : null,
      project: e.project,
      startDate: e.startDate,
      active: e.active,
      notes: e.notes,
      month: monthE,
      paidMonth,
      earned: all.earned,
      paid,
      balance: balance(all.earned, paid),
      grid,
      day: todayRec
        ? {
            days: todayRec.days.toString(),
            overtimeHours: todayRec.overtimeHours.toString(),
            note: todayRec.note,
            projectId: todayRec.projectId,
          }
        : null,
      hasRecords: e.attendances.length > 0 || e.payments.length > 0,
    };
  });
  const active = rows.filter((r) => r.active);
  const sum = (xs: Decimal[]) => xs.reduce((s, x) => s.plus(x), new Decimal(0));
  return {
    month: monthKey(start),
    daysInMonth,
    day,
    employees: rows,
    projects,
    costItems: hasCapability(user.role, "personnel.manage")
      ? await costItemOptions(projects.map((p) => p.id))
      : {},
    totals: {
      active: active.length,
      monthDays: sum(rows.map((r) => r.month.days)),
      monthEarned: sum(rows.map((r) => r.month.earned)),
      monthPaid: sum(rows.map((r) => r.paidMonth)),
      owed: sum(rows.filter((r) => r.balance.gt(0)).map((r) => r.balance)),
      advance: sum(
        rows
          .filter((r) => r.balance.isNegative())
          .map((r) => r.balance.negated()),
      ),
    },
    canManage: hasCapability(user.role, "personnel.manage"),
    canAttend: hasCapability(user.role, "attendance.edit"),
  };
}

export async function getEmployee(employeeId: string) {
  const { user } = await requireGlobalCapability("personnel.view");
  const e = await db.employee.findUnique({
    where: { id: employeeId },
    include: {
      project: { select: { id: true, name: true } },
      attendances: {
        orderBy: { date: "desc" },
        include: {
          project: { select: { name: true } },
          createdBy: { select: { name: true } },
        },
      },
      payments: {
        where: live,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        include: {
          project: { select: { name: true } },
          createdBy: { select: { name: true } },
          expense: {
            select: {
              id: true,
              costItem: { select: { code: true, name: true } },
            },
          },
        },
      },
    },
  });
  if (!e) return null;
  const emp = toEmp(e);
  const months = new Map<string, typeof e.attendances>();
  for (const a of e.attendances) {
    const k = monthKey(a.date);
    months.set(k, [...(months.get(k) ?? []), a]);
  }
  const paidByMonth = new Map<string, Decimal>();
  for (const p of e.payments)
    paidByMonth.set(
      monthKey(p.date),
      (paidByMonth.get(monthKey(p.date)) ?? new Decimal(0)).plus(dec(p.amount)),
    );
  const keys = [...new Set([...months.keys(), ...paidByMonth.keys()])]
    .sort()
    .reverse();
  const monthly = keys.map((k) => ({
    month: k,
    ...earnings(emp, (months.get(k) ?? []).map(toAtt)),
    paid: paidByMonth.get(k) ?? new Decimal(0),
  }));
  const all = earnings(emp, e.attendances.map(toAtt));
  const paid = e.payments.reduce(
    (s, p) => s.plus(dec(p.amount)),
    new Decimal(0),
  );
  const projects = await projectOptions();
  return {
    employee: e,
    monthly,
    earned: all.earned,
    days: all.days,
    paid,
    balance: balance(all.earned, paid),
    projects,
    costItems: hasCapability(user.role, "personnel.manage")
      ? await costItemOptions(projects.map((p) => p.id))
      : {},
    canManage: hasCapability(user.role, "personnel.manage"),
  };
}

export type EmployeeInput = {
  name: string;
  phone: string | null;
  identityNo: string | null;
  trade: string | null;
  wageType: WageType;
  wage: Decimal;
  overtimeRate: Decimal | null;
  projectId: string | null;
  startDate: Date | null;
  active: boolean;
  notes: string | null;
};

async function assertProject(projectId: string | null) {
  if (!projectId) return;
  const { scope } = await getAccess();
  if (!projectRole(scope, projectId))
    throw new ActionError("Proje bulunamadı.");
}

export async function saveEmployee(
  employeeId: string | null,
  input: EmployeeInput,
) {
  const { user } = await requireGlobalCapability("personnel.manage");
  await assertProject(input.projectId);
  return db.$transaction(async (tx) => {
    const saved = employeeId
      ? await tx.employee.update({ where: { id: employeeId }, data: input })
      : await tx.employee.create({ data: input });
    await writeAudit(tx, {
      userId: user.id,
      action: employeeId ? "update" : "create",
      entity: "Employee",
      entityId: saved.id,
      changes: {
        name: input.name,
        wageType: input.wageType,
        wage: input.wage.toString(),
        active: input.active,
      },
    });
    return saved.id;
  });
}

export async function deleteEmployee(employeeId: string) {
  const { user } = await requireGlobalCapability("personnel.manage");
  await db.$transaction(async (tx) => {
    const [att, pay] = await Promise.all([
      tx.attendance.count({ where: { employeeId } }),
      tx.employeePayment.count({ where: { employeeId, ...live } }),
    ]);
    if (att || pay)
      throw new ActionError(
        "Puantajı veya ödemesi olan personel silinemez; düzenleyip “çalışmıyor” yapın.",
      );
    // Silinmiş ödemelerin kalıntıları (ve silinmiş maliyet kayıtlarındaki bağları) temizlenir.
    await tx.expense.updateMany({
      where: { employeePayment: { employeeId } },
      data: { employeePaymentId: null },
    });
    await tx.employeePayment.deleteMany({ where: { employeeId } });
    const e = await tx.employee.delete({ where: { id: employeeId } });
    await writeAudit(tx, {
      userId: user.id,
      action: "delete",
      entity: "Employee",
      entityId: employeeId,
      changes: { name: e.name },
    });
  });
}

export type AttendanceEntry = {
  employeeId: string;
  days: Decimal | null;
  overtimeHours: Decimal;
  note: string | null;
};

/** Bir günün puantajı: her satır tam / yarım / gelmedi; boş bırakılan satırın kaydı silinir. */
export async function saveAttendance(
  date: Date,
  projectId: string | null,
  entries: AttendanceEntry[],
) {
  const { user } = await requireGlobalCapability("attendance.edit");
  if (date.getTime() > todayUtc().getTime())
    throw new ActionError("İleri tarihli puantaj girilemez.");
  await assertProject(projectId);
  const employees = await db.employee.findMany({
    where: { id: { in: entries.map((e) => e.employeeId) } },
    select: { id: true, projectId: true },
  });
  const defaults = new Map(employees.map((e) => [e.id, e.projectId]));
  let count = 0;
  await db.$transaction(async (tx) => {
    for (const e of entries) {
      if (!defaults.has(e.employeeId)) continue;
      if (e.days === null) {
        count += (
          await tx.attendance.deleteMany({
            where: { employeeId: e.employeeId, date },
          })
        ).count;
        continue;
      }
      const data = {
        days: e.days,
        overtimeHours: e.overtimeHours,
        note: e.note,
        projectId: projectId ?? defaults.get(e.employeeId) ?? null,
      };
      await tx.attendance.upsert({
        where: { employeeId_date: { employeeId: e.employeeId, date } },
        create: {
          ...data,
          employeeId: e.employeeId,
          date,
          createdById: user.id,
        },
        update: data,
      });
      count++;
    }
    await writeAudit(tx, {
      userId: user.id,
      projectId: projectId ?? undefined,
      action: "update",
      entity: "Attendance",
      changes: { date: date.toISOString().slice(0, 10), count },
    });
  });
  return count;
}

export type PaymentInput = {
  employeeId: string;
  date: Date;
  type: EmployeePaymentType;
  amount: Decimal;
  method: PaymentMethod;
  projectId: string | null;
  costItemId: string | null;
  description: string | null;
};

export async function addEmployeePayment(input: PaymentInput) {
  const { user } = await requireGlobalCapability("personnel.manage");
  if (input.date.getTime() > todayUtc().getTime())
    throw new ActionError("İleri tarihli ödeme girilemez.");
  await assertProject(input.projectId);
  if (input.costItemId && !input.projectId)
    throw new ActionError("Maliyet yazmak için proje seçin.");
  const employee = await db.employee.findUnique({
    where: { id: input.employeeId },
    select: { name: true },
  });
  if (!employee) throw new ActionError("Personel bulunamadı.");
  if (input.costItemId) {
    const item = await db.costItem.findFirst({
      where: {
        id: input.costItemId,
        projectId: input.projectId!,
        active: true,
      },
      select: { id: true },
    });
    if (!item) throw new ActionError("Maliyet kalemi bu projede yok.");
  }
  await db.$transaction(async (tx) => {
    const payment = await tx.employeePayment.create({
      data: {
        employeeId: input.employeeId,
        date: input.date,
        type: input.type,
        amount: input.amount,
        method: input.method,
        projectId: input.projectId,
        description: input.description,
        createdById: user.id,
      },
    });
    if (input.costItemId && input.projectId) {
      await tx.expense.create({
        data: {
          projectId: input.projectId,
          kind: "EXPENSE",
          date: input.date,
          costItemId: input.costItemId,
          description: `İşçilik: ${employee.name} – ${PAYMENT_TYPE_LABELS[input.type]}${input.description ? ` · ${input.description}` : ""}`,
          currency: "TRY",
          exchangeRate: 1,
          vatRate: 0,
          netAmount: input.amount,
          vatAmount: 0,
          totalAmount: input.amount,
          netAmountTry: input.amount,
          vatAmountTry: 0,
          totalAmountTry: input.amount,
          documentType: "NONE",
          paymentStatus: "PAID",
          paymentMethod: input.method,
          paidAt: input.date,
          employeePaymentId: payment.id,
          approvalStatus: "APPROVED",
          approvedById: user.id,
          approvedAt: new Date(),
          createdById: user.id,
        },
      });
    }
    await writeAudit(tx, {
      userId: user.id,
      projectId: input.projectId ?? undefined,
      action: "create",
      entity: "EmployeePayment",
      entityId: payment.id,
      changes: {
        employee: employee.name,
        type: input.type,
        amount: input.amount.toString(),
        cost: Boolean(input.costItemId),
      },
    });
  });
}

export async function deleteEmployeePayment(paymentId: string) {
  const { user } = await requireGlobalCapability("personnel.manage");
  await db.$transaction(async (tx) => {
    const p = await tx.employeePayment.findFirst({
      where: { id: paymentId, ...live },
      include: { expense: { select: { id: true } } },
    });
    if (!p) throw new ActionError("Ödeme bulunamadı.");
    const now = new Date();
    await tx.employeePayment.update({
      where: { id: p.id },
      data: { deletedAt: now },
    });
    if (p.expense)
      await tx.expense.update({
        where: { id: p.expense.id },
        data: { deletedAt: now },
      });
    await writeAudit(tx, {
      userId: user.id,
      projectId: p.projectId ?? undefined,
      action: "delete",
      entity: "EmployeePayment",
      entityId: p.id,
      changes: { amount: p.amount.toString(), cost: Boolean(p.expense) },
    });
  });
}
