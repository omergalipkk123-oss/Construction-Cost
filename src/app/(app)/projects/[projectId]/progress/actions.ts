"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { optionalDate, optionalInt, optionalText, requiredDate, requiredDecimal, requiredText } from "@/lib/validation/fields";
import { toActionResult } from "@/server/action-error";
import { addDefaultStages, deleteProgressUpdate, deleteStage, saveStage, updateProgress } from "@/server/progress";

const id = z.string().min(1).max(100);
const refresh = (projectId: string) => {
  revalidatePath(`/projects/${projectId}`, "layout");
  revalidatePath("/portfolio");
};

export async function addDefaultStagesAction(projectId: string) {
  try {
    await addDefaultStages(id.parse(projectId));
    refresh(projectId);
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function saveStageAction(projectId: string, stageId: string | null, input: unknown) {
  try {
    const data = z
      .object({
        name: requiredText("Aşama adı", 120),
        weight: requiredDecimal("Ağırlık", { min: 0, max: 100 }),
        plannedStart: optionalDate(),
        plannedEnd: optionalDate(),
        note: optionalText(500),
        sortOrder: optionalInt("Sıra", 0, 100_000),
      })
      .parse(input);
    await saveStage(id.parse(projectId), stageId ? id.parse(stageId) : null, data);
    refresh(projectId);
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteStageAction(projectId: string, stageId: string) {
  try {
    await deleteStage(id.parse(projectId), id.parse(stageId));
    refresh(projectId);
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function updateProgressAction(projectId: string, input: unknown) {
  try {
    const data = z
      .object({
        date: requiredDate("Tarih"),
        note: optionalText(500),
        items: z.array(z.object({ stageId: id, percent: requiredDecimal("Yüzde", { min: 0, max: 100 }) })).min(1).max(200),
      })
      .parse(input);
    const changed = await updateProgress(id.parse(projectId), data.date, data.items, data.note);
    refresh(projectId);
    return { ok: true as const, changed };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteProgressUpdateAction(projectId: string, updateId: string) {
  try {
    await deleteProgressUpdate(id.parse(projectId), id.parse(updateId));
    refresh(projectId);
    return { ok: true as const };
  } catch (error) {
    return toActionResult(error);
  }
}
