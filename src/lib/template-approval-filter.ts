import { or, isNull, eq, type SQL } from "drizzle-orm";

import { projects } from "@/db/schema";

interface ApprovalUser {
  role: string | null;
}

const isBrandManager = (role: string | null | undefined) =>
  role === "brand_admin" || role === "super_admin";

/**
 * Condicao SQL de aprovacao para templates OFICIAIS, a ser aplicada
 * na query de "project".
 *
 * - brand_admin / super_admin: retorna undefined (sem filtro, veem tudo,
 *   inclusive "pending" e "rejected").
 * - vendedor (user / dealership_admin): o template aparece so se
 *     approvalStatus IS NULL (publicado sem aprovacao) OR approvalStatus = 'approved'
 *
 * Soma aos filtros de publico e validade (todos no mesmo and()).
 */
export function getSellerApprovalFilter(
  user: ApprovalUser | undefined
): SQL | undefined {
  if (!user) return undefined;
  if (isBrandManager(user.role)) return undefined;

  return or(
    isNull(projects.approvalStatus),
    eq(projects.approvalStatus, "approved")
  );
}

/**
 * Mesma regra em JS, para checar UM registro ja carregado (GET /:id).
 * true = este usuario pode ver o template neste estado de aprovacao.
 */
export function canSeeApprovalStatus(
  role: string | null | undefined,
  approvalStatus: string | null | undefined
): boolean {
  if (isBrandManager(role)) return true;
  return approvalStatus == null || approvalStatus === "approved";
}
