"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  CashAssetKind,
  CashAssetTradeType,
  Currency,
} from "@/generated/prisma/enums";
import {
  optionalInt,
  optionalText,
  requiredDate,
  requiredDecimal,
  requiredText,
} from "@/lib/validation/fields";
import { toActionResult } from "@/server/action-error";
import {
  addCashAssetTrade,
  addSuggestedCashAssets,
  deleteCashAsset,
  deleteCashAssetTrade,
  refreshCurrencyRates,
  saveCashAsset,
  setCashAssetPrice,
} from "@/server/cash-assets";

const id = z.string().min(1).max(100);
const refresh = () => revalidatePath("/company/cash-assets", "layout");
const MAX = 1_000_000_000_000;

export async function addSuggestedCashAssetsAction() {
  try {
    const count = await addSuggestedCashAssets();
    refresh();
    return { ok: true as const, count };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function saveCashAssetAction(
  assetId: string | null,
  input: unknown,
) {
  try {
    const data = z
      .object({
        name: requiredText("Ad", 120),
        kind: z.enum(CashAssetKind),
        unit: requiredText("Birim", 20),
        currency: z
          .string()
          .optional()
          .transform((v) => (v ? z.enum(Currency).parse(v) : null)),
        marketCode: optionalText(40),
        active: z.boolean(),
        sortOrder: optionalInt("Sıra", 0, 100_000),
      })
      .parse(input);
    const savedId = await saveCashAsset(
      assetId ? id.parse(assetId) : null,
      data,
    );
    refresh();
    return { ok: true as const, id: savedId };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteCashAssetAction(assetId: string) {
  try {
    await deleteCashAsset(id.parse(assetId));
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function setCashAssetPriceAction(assetId: string, input: unknown) {
  try {
    const { price } = z
      .object({
        price: requiredDecimal("Güncel fiyat", { positive: true, max: MAX }),
      })
      .parse(input);
    await setCashAssetPrice(id.parse(assetId), price);
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function refreshCurrencyRatesAction() {
  try {
    const message = await refreshCurrencyRates();
    refresh();
    return { ok: true as const, message };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function addCashAssetTradeAction(input: unknown) {
  try {
    const data = z
      .object({
        assetId: id,
        type: z.enum(CashAssetTradeType),
        date: requiredDate("Tarih"),
        quantity: requiredDecimal("Miktar", { positive: true, max: MAX }),
        unitPrice: requiredDecimal("Birim fiyat", { positive: true, max: MAX }),
        place: optionalText(120),
        description: optionalText(500),
      })
      .parse(input);
    await addCashAssetTrade(data);
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteCashAssetTradeAction(tradeId: string) {
  try {
    await deleteCashAssetTrade(id.parse(tradeId));
    refresh();
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}
