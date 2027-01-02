"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  ChequeDirection,
  ChequeKind,
  ChequeState,
  Currency,
} from "@/generated/prisma/enums";
import {
  optionalDate,
  optionalText,
  requiredDate,
  requiredDecimal,
  requiredText,
} from "@/lib/validation/fields";
import { toActionResult } from "@/server/action-error";
import { deleteCheque, saveCheque, setChequeState } from "@/server/cheques";

const id = z.string().min(1).max(100);
const optionalId = z
  .string()
  .max(100)
  .optional()
  .transform((v) => (v && v.trim() ? v : null));
const refresh = () => {
  revalidatePath("/company/cheques", "layout");
  revalidatePath("/company/bank-accounts", "layout");
};

export async function saveChequeAction(
  chequeId: string | null,
  input: unknown,
) {
  try {
    const data = z
      .object({
        direction: z.enum(ChequeDirection),
        kind: z.enum(ChequeKind),
        number: optionalText(60),
        bank: optionalText(120),
        branch: optionalText(120),
        drawer: optionalText(200),
        counterparty: requiredText("Kimden / kime", 200),
        amount: requiredDecimal("Tutar", {
          positive: true,
          max: 1_000_000_000_000,
        }),
        currency: z.enum(Currency),
        issueDate: optionalDate(),
        dueDate: requiredDate("Vade"),
        projectId: optionalId,
        note: optionalText(1000),
      })
      .parse(input);
    const savedId = await saveCheque(
      chequeId ? id.parse(chequeId) : null,
      data,
    );
    refresh();
    return { ok: true as const, id: savedId };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function setChequeStateAction(chequeId: string, input: unknown) {
  try {
    const data = z
      .object({
        status: z.enum(ChequeState),
        date: requiredDate("Tarih"),
        endorsedTo: optionalText(200),
        bankAccountId: optionalId,
      })
      .parse(input);
    await setChequeState(id.parse(chequeId), data);
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteChequeAction(chequeId: string) {
  try {
    await deleteCheque(id.parse(chequeId));
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}
