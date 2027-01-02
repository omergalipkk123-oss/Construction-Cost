"use server";

import Decimal from "decimal.js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  EmployeePaymentType,
  PaymentMethod,
  WageType,
} from "@/generated/prisma/enums";
import {
  optionalDate,
  optionalDecimalValue,
  optionalText,
  requiredDate,
  requiredDecimal,
  requiredText,
} from "@/lib/validation/fields";
import { toActionResult } from "@/server/action-error";
import {
  addEmployeePayment,
  deleteEmployee,
  deleteEmployeePayment,
  saveAttendance,
  saveEmployee,
} from "@/server/personnel";

const id = z.string().min(1).max(100);
const optionalId = z
  .string()
  .max(100)
  .optional()
  .transform((v) => (v && v.trim() ? v : null));
const refresh = () => {
  revalidatePath("/company/personnel", "layout");
};
const MAX = 1_000_000_000;

export async function saveEmployeeAction(
  employeeId: string | null,
  input: unknown,
) {
  try {
    const data = z
      .object({
        name: requiredText("Ad soyad", 120),
        phone: optionalText(40),
        identityNo: optionalText(20),
        trade: optionalText(80),
        wageType: z.enum(WageType),
        wage: requiredDecimal("Ücret", { positive: true, max: MAX }),
        overtimeRate: optionalDecimalValue("Saatlik mesai ücreti", MAX),
        projectId: optionalId,
        startDate: optionalDate(),
        active: z.boolean(),
        notes: optionalText(1000),
      })
      .parse(input);
    const savedId = await saveEmployee(
      employeeId ? id.parse(employeeId) : null,
      data,
    );
    refresh();
    return { ok: true as const, id: savedId };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteEmployeeAction(employeeId: string) {
  try {
    await deleteEmployee(id.parse(employeeId));
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

const dayValue = z
  .string()
  .optional()
  .transform((v) =>
    v === "1"
      ? new Decimal(1)
      : v === "0.5"
        ? new Decimal(0.5)
        : v === "0"
          ? new Decimal(0)
          : null,
  );

export async function saveAttendanceAction(input: unknown) {
  try {
    const data = z
      .object({
        date: requiredDate("Tarih"),
        projectId: optionalId,
        entries: z
          .array(
            z.object({
              employeeId: id,
              days: dayValue,
              overtimeHours: optionalDecimalValue("Mesai", 24).transform(
                (v) => v ?? new Decimal(0),
              ),
              note: optionalText(200),
            }),
          )
          .max(500),
      })
      .parse(input);
    const count = await saveAttendance(data.date, data.projectId, data.entries);
    refresh();
    return { ok: true as const, count };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function addEmployeePaymentAction(input: unknown) {
  try {
    const data = z
      .object({
        employeeId: id,
        date: requiredDate("Tarih"),
        type: z.enum(EmployeePaymentType),
        amount: requiredDecimal("Tutar", { positive: true, max: MAX }),
        method: z.enum(PaymentMethod),
        projectId: optionalId,
        costItemId: optionalId,
        description: optionalText(500),
      })
      .parse(input);
    await addEmployeePayment(data);
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteEmployeePaymentAction(paymentId: string) {
  try {
    await deleteEmployeePayment(id.parse(paymentId));
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}
