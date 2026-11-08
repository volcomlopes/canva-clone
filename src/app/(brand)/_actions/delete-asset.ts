"use server";

import { revalidatePath } from "next/cache";
import { eq, and } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { brandAssets } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";

export async function deleteAsset(assetId: string) {
  const { brandId, canAct } = await getEffectiveBrand();

  if (!canAct || !brandId) {
    return { error: "Acesso negado" };
  }

  if (!assetId) {
    return { error: "Asset invalido" };
  }

  try {
    const [deleted] = await db
      .delete(brandAssets)
      .where(
        and(
          eq(brandAssets.id, assetId),
          eq(brandAssets.brandId, brandId)
        )
      )
      .returning();

    if (!deleted) {
      return { error: "Asset nao encontrado" };
    }

    revalidatePath("/brand/assets");

    return { success: true };
  } catch (error) {
    return { error: "Erro ao deletar asset" };
  }
}