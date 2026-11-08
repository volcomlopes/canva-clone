"use server";

import { revalidatePath } from "next/cache";
import { eq, and } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { invites, users, dealerships } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";

interface CreateInviteInput {
  email: string;
  role: "brand_admin" | "dealership_admin" | "user";
  dealershipId?: string;
}

const generateToken = (): string => {
  return crypto.randomUUID().replace(/-/g, "");
};

export async function createInvite(input: CreateInviteInput) {
  const { brandId, canAct } = await getEffectiveBrand();

  if (!canAct || !brandId) {
    return { error: "Acesso negado" };
  }

  const email = input.email.trim().toLowerCase();

  if (!email) {
    return { error: "Email e obrigatorio" };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Email invalido" };
  }

  const [existingUser] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existingUser && existingUser.brandId === brandId) {
    return { error: "Esse email ja e usuario da sua marca" };
  }

  const [existingInvite] = await db
    .select()
    .from(invites)
    .where(
      and(
        eq(invites.email, email),
        eq(invites.brandId, brandId),
        eq(invites.accepted, false)
      )
    )
    .limit(1);

  if (existingInvite) {
    return { error: "Ja existe um convite pendente pra esse email" };
  }

  if (input.dealershipId) {
    const [dealership] = await db
      .select()
      .from(dealerships)
      .where(
        and(
          eq(dealerships.id, input.dealershipId),
          eq(dealerships.brandId, brandId)
        )
      )
      .limit(1);

    if (!dealership) {
      return { error: "Unidade invalida" };
    }
  }

  try {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    const [newInvite] = await db
      .insert(invites)
      .values({
        email,
        role: input.role,
        brandId,
        dealershipId: input.dealershipId || null,
        token: generateToken(),
        accepted: false,
        expiresAt,
      })
      .returning();

    revalidatePath("/brand/users");

    return {
      success: true,
      token: newInvite.token,
      inviteId: newInvite.id,
    };
  } catch (error) {
    return { error: "Erro ao criar convite. Tente novamente." };
  }
}