"use server";

import { revalidatePath } from "next/cache";

import { auth } from "@/auth";
import { db } from "@/db/drizzle";
import { brandAssets } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";

interface AssetInput {
  url: string;
  fileName: string;
  fileSize: number;
  category: string;
}

interface CreateAssetsInput {
  assets: AssetInput[];
}

export async function createAssets(input: CreateAssetsInput) {
  const session = await auth();
  const { brandId, canAct } = await getEffectiveBrand();

  if (!canAct || !brandId) {
    return { error: "Acesso negado" };
  }

  if (!input.assets || input.assets.length === 0) {
    return { error: "Nenhum arquivo enviado" };
  }

  try {
    const inserted = await db
      .insert(brandAssets)
      .values(
        input.assets.map((asset) => ({
          brandId,
          url: asset.url,
          category: asset.category,
          fileName: asset.fileName,
          fileSize: String(asset.fileSize),
          uploadedBy: session?.user?.id,
        }))
      )
      .returning();

    revalidatePath("/brand/assets");

    return {
      success: true,
      count: inserted.length,
    };
  } catch (error) {
    return { error: "Erro ao salvar assets. Tente novamente." };
  }
}