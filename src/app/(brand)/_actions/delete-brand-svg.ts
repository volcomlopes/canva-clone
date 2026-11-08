"use server";

import { revalidatePath } from "next/cache";
import { eq, and } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { brandSvgs } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";

interface DeleteBrandSvgInput {
  id: string;
}

export async function deleteBrandSvg(input: DeleteBrandSvgInput) {
  const { brandId, canAct } = await getEffectiveBrand();

  if (!canAct || !brandId) {
    return { error: "Acesso negado" };
  }

  if (!input.id) {
    return { error: "Vetor nao informado" };
  }

  try {
    await db
      .delete(brandSvgs)
      .where(
        and(
          eq(brandSvgs.id, input.id),
          eq(brandSvgs.brandId, brandId)
        )
      );

    revalidatePath("/brand/svgs");

    return { success: true };
  } catch (error) {
    return { error: "Erro ao excluir vetor. Tente novamente." };
  }
}