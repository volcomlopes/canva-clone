"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { brands } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";

interface UpdateBrandSettingsInput {
  showTemplateControls?: boolean;
}

export async function updateBrandSettings(input: UpdateBrandSettingsInput) {
  const { brandId, canAct } = await getEffectiveBrand();

  if (!canAct || !brandId) {
    return { error: "Acesso negado" };
  }

  try {
    await db
      .update(brands)
      .set({
        showTemplateControls: input.showTemplateControls,
        updatedAt: new Date(),
      })
      .where(eq(brands.id, brandId));

    revalidatePath("/brand/settings");

    return { success: true };
  } catch (error) {
    return { error: "Erro ao salvar configuracoes" };
  }
}