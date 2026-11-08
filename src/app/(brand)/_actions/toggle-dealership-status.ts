"use server";

import { revalidatePath } from "next/cache";
import { eq, and } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { dealerships } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";

interface ToggleDealershipStatusInput {
  id: string;
  active: boolean;
}

export async function toggleDealershipStatus(input: ToggleDealershipStatusInput) {
  const { brandId, canAct } = await getEffectiveBrand();

  if (!canAct || !brandId) {
    return { error: "Acesso negado" };
  }

  try {
    await db
      .update(dealerships)
      .set({ active: input.active })
      .where(
        and(
          eq(dealerships.id, input.id),
          eq(dealerships.brandId, brandId)
        )
      );

    revalidatePath("/brand/dealerships");
    revalidatePath(`/brand/dealerships/${input.id}`);

    return { success: true };
  } catch (error) {
    return { error: "Erro ao alterar status da unidade." };
  }
}