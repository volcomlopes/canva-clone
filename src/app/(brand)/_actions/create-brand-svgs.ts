"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/drizzle";
import { brandSvgs } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";
import { auth } from "@/auth";

interface SvgInput {
  url: string;
  fileName: string;
  fileSize: number;
}

interface CreateBrandSvgsInput {
  svgs: SvgInput[];
}

export async function createBrandSvgs(input: CreateBrandSvgsInput) {
  const session = await auth();
  const { brandId, canAct } = await getEffectiveBrand();

  // Aceita brand_admin na propria marca OU super_admin atuando numa marca
  if (!canAct || !brandId) {
    return { error: "Acesso negado" };
  }

  if (!input.svgs || input.svgs.length === 0) {
    return { error: "Nenhum arquivo enviado" };
  }

  try {
    const inserted = await db
      .insert(brandSvgs)
      .values(
        input.svgs.map((svg) => ({
          brandId,
          url: svg.url,
          fileName: svg.fileName,
          fileSize: String(svg.fileSize),
          uploadedBy: session?.user?.id,
        }))
      )
      .returning();

    revalidatePath("/brand/svgs");

    return {
      success: true,
      count: inserted.length,
    };
  } catch (error) {
    return { error: "Erro ao salvar vetores. Tente novamente." };
  }
}