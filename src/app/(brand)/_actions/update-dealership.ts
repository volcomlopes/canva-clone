"use server";

import { revalidatePath } from "next/cache";
import { eq, and } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { dealerships } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";

interface UpdateDealershipInput {
  id: string;
  name: string;
  cnpj?: string;
  city?: string;
  state?: string;
  address?: string;
  phone?: string;
}

export async function updateDealership(input: UpdateDealershipInput) {
  const { brandId, canAct } = await getEffectiveBrand();

  if (!canAct || !brandId) {
    return { error: "Acesso negado" };
  }

  if (!input.name.trim()) {
    return { error: "Nome e obrigatorio" };
  }
  if (input.cnpj && input.cnpj.replace(/\D/g, "").length !== 14) {
    return { error: "CNPJ deve ter 14 digitos" };
  }

  try {
    await db
      .update(dealerships)
      .set({
        name: input.name.trim(),
        cnpj: input.cnpj?.trim() || null,
        city: input.city?.trim() || null,
        state: input.state?.trim() || null,
        address: input.address?.trim() || null,
        phone: input.phone?.trim() || null,
      })
      .where(
        and(
          eq(dealerships.id, input.id),
          eq(dealerships.brandId, brandId)
        )
      );

    revalidatePath("/brand/dealerships");
    revalidatePath(`/brand/dealerships/${input.id}`);

    return { success: true };
  } catch (error: any) {
    if (error?.message?.includes("unique")) {
      return { error: "Ja existe outra unidade com esse CNPJ." };
    }
    return { error: "Erro ao atualizar unidade." };
  }
}