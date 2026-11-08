"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { brandKits } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";

type LogoType =
  | "logoPrimary"
  | "logoMonoWhite"
  | "logoMonoBlack"
  | "logoHorizontal"
  | "logoVertical"
  | "favicon";

interface UpdateBrandLogoInput {
  logoType: LogoType;
  url: string | null;
}

const VALID_LOGO_TYPES: LogoType[] = [
  "logoPrimary",
  "logoMonoWhite",
  "logoMonoBlack",
  "logoHorizontal",
  "logoVertical",
  "favicon",
];

export async function updateBrandLogo(input: UpdateBrandLogoInput) {
  const { brandId, canAct } = await getEffectiveBrand();

  if (!canAct || !brandId) {
    return { error: "Acesso negado" };
  }

  if (!VALID_LOGO_TYPES.includes(input.logoType)) {
    return { error: "Tipo de logo invalido" };
  }

  try {
    const [existing] = await db
      .select()
      .from(brandKits)
      .where(eq(brandKits.brandId, brandId))
      .limit(1);

    if (existing) {
      await db
        .update(brandKits)
        .set({
          [input.logoType]: input.url,
          updatedAt: new Date(),
        })
        .where(eq(brandKits.brandId, brandId));
    } else {
      await db.insert(brandKits).values({
        brandId,
        [input.logoType]: input.url,
      });
    }

    revalidatePath("/brand/kit");

    return { success: true };
  } catch (error) {
    return { error: "Erro ao salvar logo" };
  }
}