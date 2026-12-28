"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { optionalDecimalValue, optionalInt, optionalText, requiredDate, requiredDecimal, requiredText } from "@/lib/validation/fields";
import { toActionResult } from "@/server/action-error";
import { addStockCount, addStockMovement, addStockTransfer, deleteStockItem, deleteStockMovement, saveStockItem, saveStockLocation } from "@/server/stock";

const id = z.string().min(1).max(100);
const optionalId = z
  .string()
  .max(100)
  .optional()
  .transform((v) => (v && v.trim() ? v : null));
const refresh = () => revalidatePath("/company/stock", "layout");
const MAX = 1_000_000_000;

export async function saveStockItemAction(itemId: string | null, input: unknown) {
  try {
    const data = z
      .object({
        code: optionalText(40),
        name: requiredText("Malzeme adı", 160),
        category: optionalText(80),
        unit: requiredText("Birim", 20),
        minQuantity: optionalDecimalValue("Kritik stok", MAX),
        notes: optionalText(1000),
        active: z.boolean(),
      })
      .parse(input);
    const savedId = await saveStockItem(itemId ? id.parse(itemId) : null, data);
    refresh();
    return { ok: true as const, id: savedId };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteStockItemAction(itemId: string) {
  try {
    await deleteStockItem(id.parse(itemId));
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function saveStockLocationAction(locationId: string | null, input: unknown) {
  try {
    const data = z
      .object({ name: requiredText("Yer adı", 120), projectId: optionalId, active: z.boolean(), sortOrder: optionalInt("Sıra", 0, 100_000) })
      .parse(input);
    await saveStockLocation(locationId ? id.parse(locationId) : null, data);
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function addStockMovementAction(input: unknown) {
  try {
    const data = z
      .object({
        type: z.enum(["IN", "OUT"]),
        itemId: id,
        locationId: id,
        date: requiredDate("Tarih"),
        quantity: requiredDecimal("Miktar", { positive: true, max: MAX }),
        unitPrice: optionalDecimalValue("Birim fiyat", MAX),
        counterparty: optionalText(160),
        projectId: optionalId,
        description: optionalText(300),
      })
      .parse(input);
    await addStockMovement(data);
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function addStockTransferAction(input: unknown) {
  try {
    const data = z
      .object({ itemId: id, fromId: id, toId: id, date: requiredDate("Tarih"), quantity: requiredDecimal("Miktar", { positive: true, max: MAX }), description: optionalText(300) })
      .parse(input);
    await addStockTransfer(data);
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function addStockCountAction(input: unknown) {
  try {
    const data = z
      .object({ itemId: id, locationId: id, date: requiredDate("Tarih"), counted: requiredDecimal("Sayılan miktar", { min: 0, max: MAX }), description: optionalText(300) })
      .parse(input);
    const diff = await addStockCount(data);
    refresh();
    return { ok: true as const, diff: diff.toString() };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteStockMovementAction(movementId: string) {
  try {
    await deleteStockMovement(id.parse(movementId));
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}
