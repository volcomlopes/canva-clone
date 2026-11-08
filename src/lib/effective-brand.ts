import { cookies } from "next/headers";

import { auth } from "@/auth";

const COOKIE_NAME = "acting_brand_id";

/**
 * Retorna a marca "efetiva" do usuario atual.
 *
 * brandId    -> a marca que o usuario enxerga (LEITURA).
 *               vendedor/dealership_admin: a propria marca
 *               brand_admin: a propria marca
 *               super_admin atuando: a marca do cookie
 *               super_admin sem atuar: null
 *
 * canAct     -> pode GERENCIAR essa marca (criar/editar/deletar)?
 *               brand_admin na propria marca: true
 *               super_admin atuando: true
 *               vendedor/dealership_admin: false (so leem)
 *
 * isImpersonating -> super_admin atuando como marca (cookie setado)
 */
export async function getEffectiveBrand() {
  const session = await auth();

  if (!session?.user) {
    return { brandId: null, canAct: false, isImpersonating: false };
  }

  const role = session.user.role;
  const ownBrandId = session.user.brandId ?? null;

  // super_admin: le/atua na marca do cookie (se estiver atuando)
  if (role === "super_admin") {
    const actingBrandId = cookies().get(COOKIE_NAME)?.value || null;
    return {
      brandId: actingBrandId,
      canAct: Boolean(actingBrandId),
      isImpersonating: Boolean(actingBrandId),
    };
  }

  // brand_admin: le e gerencia a propria marca
  if (role === "brand_admin") {
    return {
      brandId: ownBrandId,
      canAct: Boolean(ownBrandId),
      isImpersonating: false,
    };
  }

  // vendedor (user) e dealership_admin: LEEM a propria marca, nao gerenciam
  return {
    brandId: ownBrandId,
    canAct: false,
    isImpersonating: false,
  };
}