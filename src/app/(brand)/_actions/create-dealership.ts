"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/drizzle";
import { dealerships } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";

interface CreateDealershipInput {
  name: string;
  cnpj?: string;
  city?: string;
  state?: string;
  address?: string;
  phone?: string;
}

export async function createDealership(input: CreateDealershipInput) {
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
    const [newDealership] = await db
      .insert(dealerships)
      .values({
        brandId,
        name: input.name.trim(),
        cnpj: input.cnpj?.trim() || null,
        city: input.city?.trim() || null,
        state: input.state?.trim() || null,
        address: input.address?.trim() || null,
        phone: input.phone?.trim() || null,
        active: true,
      })
      .returning();

    revalidatePath("/brand/dealerships");

    return { success: true, dealershipId: newDealership.id };
  } catch (error: any) {
    if (error?.message?.includes("unique")) {
      return { error: "Ja existe uma unidade com esse CNPJ." };
    }
    return { error: "Erro ao criar unidade. Tente novamente." };
  }
}