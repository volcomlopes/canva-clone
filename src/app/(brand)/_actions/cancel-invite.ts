"use server";

import { revalidatePath } from "next/cache";
import { eq, and } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { invites } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";

export async function cancelInvite(inviteId: string) {
  const { brandId, canAct } = await getEffectiveBrand();

  if (!canAct || !brandId) {
    return { error: "Acesso negado" };
  }

  try {
    await db
      .delete(invites)
      .where(
        and(
          eq(invites.id, inviteId),
          eq(invites.brandId, brandId)
        )
      );

    revalidatePath("/brand/users");

    return { success: true };
  } catch (error) {
    return { error: "Erro ao cancelar convite." };
  }
}