"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Currency } from "@/generated/prisma/enums";
import { optionalDecimalValue, optionalInt, optionalText, requiredDate, requiredDecimal, requiredText } from "@/lib/validation/fields";
import { toActionResult } from "@/server/action-error";
import { addBankTransaction, addBankTransfer, deleteBankAccount, deleteBankTransaction, reconcileBankAccount, saveBankAccount } from "@/server/bank";

const id = z.string().min(1).max(100);
const optionalId = z
  .string()
  .max(100)
  .optional()
  .transform((v) => (v && v.trim() ? v : null));
const refresh = () => revalidatePath("/company/bank-accounts", "layout");
const MAX = 1_000_000_000_000;

export async function saveBankAccountAction(accountId: string | null, input: unknown) {
  try {
    const data = z
      .object({
        name: requiredText("Hesap adı", 120),
        bank: optionalText(120),
        branch: optionalText(120),
        iban: optionalText(40).transform((v) => (v ? v.replace(/\s+/g, " ").toUpperCase() : null)),
        currency: z.enum(Currency),
        openingBalance: requiredDecimal("Açılış bakiyesi", { min: -MAX, max: MAX }),
        openingDate: requiredDate("Açılış tarihi"),
        notes: optionalText(1000),
        sortOrder: optionalInt("Sıra", 0, 100_000),
        active: z.boolean(),
      })
      .parse(input);
    const savedId = await saveBankAccount(accountId ? id.parse(accountId) : null, data);
    refresh();
    return { ok: true as const, id: savedId };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteBankAccountAction(accountId: string) {
  try {
    await deleteBankAccount(id.parse(accountId));
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function addBankTransactionAction(accountId: string, input: unknown) {
  try {
    const data = z
      .object({
        date: requiredDate("Tarih"),
        direction: z.enum(["IN", "OUT"]),
        amount: requiredDecimal("Tutar", { positive: true, max: MAX }),
        description: optionalText(300),
        counterparty: optionalText(160),
        projectId: optionalId,
      })
      .parse(input);
    await addBankTransaction(id.parse(accountId), data);
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function addBankTransferAction(input: unknown) {
  try {
    const data = z
      .object({
        fromId: id,
        toId: id,
        date: requiredDate("Tarih"),
        amountOut: requiredDecimal("Çıkan tutar", { positive: true, max: MAX }),
        amountIn: optionalDecimalValue("Giren tutar", MAX),
        description: optionalText(300),
      })
      .parse(input);
    await addBankTransfer(data);
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function reconcileBankAccountAction(accountId: string, input: unknown) {
  try {
    const data = z
      .object({ date: requiredDate("Tarih"), actual: requiredDecimal("Bankadaki bakiye", { min: -MAX, max: MAX }), note: optionalText(300) })
      .parse(input);
    const diff = await reconcileBankAccount(id.parse(accountId), data);
    refresh();
    return { ok: true as const, diff: diff.toString() };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteBankTransactionAction(transactionId: string) {
  try {
    await deleteBankTransaction(id.parse(transactionId));
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}
