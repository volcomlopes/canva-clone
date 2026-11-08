"use server";

import { cookies } from "next/headers";
import { eq } from "drizzle-orm";

import { auth } from "@/auth";
import { db } from "@/db/drizzle";
import { brands } from "@/db/schema";

const COOKIE_NAME = "acting_brand_id";

// Super admin passa a atuar como uma marca
export async function setActingBrand(brandId: string) {
  const session = await auth();

  if (!session?.user || session.user.role !== "super_admin") {
    return { error: "Apenas super admin pode atuar como marca" };
  }

  // Valida que a marca existe
  const [brand] = await db
    .select({ id: brands.id, name: brands.name })
    .from(brands)
    .where(eq(brands.id, brandId))
    .limit(1);

  if (!brand) {
    return { error: "Marca nao encontrada" };
  }

  cookies().set(COOKIE_NAME, brandId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });

  return { success: true, brandName: brand.name };
}

// Super admin sai do modo "atuar como"
export async function clearActingBrand() {
  const session = await auth();

  if (!session?.user || session.user.role !== "super_admin") {
    return { error: "Acesso negado" };
  }

  cookies().delete(COOKIE_NAME);

  return { success: true };
}